import Stripe from "stripe"
import { afterAll, expect, test } from "vitest"
import { eq, like } from "drizzle-orm"
import { accounts, subscriptions } from "../../db/schema/index.ts"
import { db } from "../../platform/db.ts"
import { newId } from "../../platform/ids.ts"
import { APP_METADATA, currentSubscription, grantsAccess, handleStripeEvent, REREAD_COOLDOWN_MS, type StripeReader } from "./service.ts"

/**
 * Concurrent Stripe reads of one account, with Stripe's answers held back so
 * the interleaving is exact. The typical case: a lapsed (unpaid) subscriber
 * pays a new checkout, and Stripe sends checkout.session.completed at the
 * moment it redirects them back to the app, so the app's GET /api/billing
 * (currentSubscription) re-reads the old subscription while the webhook is
 * still reading the new one. Every Stripe call goes to the fakes below.
 */
const RUN = `billingrace-${Date.now()}`
afterAll(async () => {
  await db.delete(accounts).where(like(accounts.email, `${RUN}-%`))
})

const LONG_AGO = () => new Date(Date.now() - REREAD_COOLDOWN_MS - 10 * 60_000)

const sub = (id: string, customer: string, status: string) => ({
  id,
  customer,
  status,
  metadata: APP_METADATA,
  items: { data: [{ price: { metadata: APP_METADATA } }] },
})

const deferred = () => {
  let resolve!: () => void
  const promise = new Promise<void>((r) => (resolve = r))
  return { promise, resolve }
}

const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms))

/** An account whose stored subscription is the old, unpaid one, last confirmed with Stripe long ago. */
const lapsedAccount = async (label: string) => {
  const id = newId()
  await db.insert(accounts).values({ id, email: `${RUN}-${label}@example.com`, name: label })
  await db.insert(subscriptions).values({
    accountId: id,
    stripeCustomerId: `cus_${id}`,
    stripeSubscriptionId: `sub_old_${id}`,
    status: "unpaid",
    productKey: "pro",
    updatedAt: LONG_AGO(),
  })
  return id
}

const checkoutCompleted = (accountId: string, subscriptionId: string) =>
  ({
    type: "checkout.session.completed",
    data: { object: { metadata: APP_METADATA, client_reference_id: accountId, subscription: subscriptionId } },
  }) as unknown as Stripe.Event

const subscriptionUpdated = (subscriptionId: string) =>
  ({
    type: "customer.subscription.updated",
    data: { object: { id: subscriptionId, metadata: APP_METADATA } },
  }) as unknown as Stripe.Event

const missing = () => Object.assign(new Error("No such subscription"), { code: "resource_missing" })

const rowOf = async (accountId: string) => {
  const [row] = await db.select().from(subscriptions).where(eq(subscriptions.accountId, accountId))
  if (!row) throw new Error("row vanished")
  return row
}

for (const oldInStripe of [true, false]) {
  test(`a page re-read during the checkout webhook does not make the webhook drop the paid subscription (old one ${oldInStripe ? "still in Stripe" : "gone from Stripe"})`, async () => {
    const id = await lapsedAccount(`during-${oldInStripe}`)
    const webhookRead = deferred()
    const client = {
      subscriptions: {
        retrieve: async (sid: string) => {
          // The webhook's first Stripe read (the new subscription) is slow.
          if (sid === `sub_new_${id}`) {
            await webhookRead.promise
            return sub(sid, `cus_${id}`, "active")
          }
          if (!oldInStripe) throw missing()
          return sub(sid, `cus_${id}`, "unpaid")
        },
      },
    } as unknown as StripeReader

    // 1. The webhook starts reading Stripe (its read time is t1).
    const webhook = handleStripeEvent(client, checkoutCompleted(id, `sub_new_${id}`))
    await tick()
    // 2. The redirected browser loads the app: GET /api/billing re-reads the old, denying row at t2 > t1.
    await currentSubscription(client, id)
    // 3. Stripe answers the webhook, which records the new, active subscription.
    webhookRead.resolve()
    await webhook

    const row = await rowOf(id)
    expect(row.stripeSubscriptionId).toBe(`sub_new_${id}`)
    expect(grantsAccess(row, true)).toBe(true)
    // And the paywall stays down on the next page load.
    expect(grantsAccess((await currentSubscription(client, id))!, true)).toBe(true)
  })
}

test("a page re-read of the replaced subscription that lands after the checkout webhook cannot put it back", async () => {
  const id = await lapsedAccount("after")
  const webhookRead = deferred()
  const pageRead = deferred()
  let oldReads = 0
  const client = {
    subscriptions: {
      retrieve: async (sid: string) => {
        if (sid === `sub_new_${id}`) {
          await webhookRead.promise
          return sub(sid, `cus_${id}`, "active")
        }
        // Only the page's read of the old subscription (the first) is slow; the webhook's is not.
        if (++oldReads === 1) await pageRead.promise
        return sub(sid, `cus_${id}`, "unpaid")
      },
    },
  } as unknown as StripeReader

  // The webhook starts reading first; the page re-read starts after it, and its Stripe read is the slow one.
  const webhook = handleStripeEvent(client, checkoutCompleted(id, `sub_new_${id}`))
  await tick()
  const page = currentSubscription(client, id)
  await tick(20)
  webhookRead.resolve()
  await webhook
  pageRead.resolve()
  await page

  const row = await rowOf(id)
  expect(row.stripeSubscriptionId).toBe(`sub_new_${id}`)
  expect(grantsAccess(row, true)).toBe(true)
})

test("a page re-read of a vanished, replaced subscription does not restamp the new one's read time", async () => {
  const id = await lapsedAccount("restamp")
  const pageRead = deferred()
  let oldReads = 0
  const client = {
    subscriptions: {
      retrieve: async (sid: string) => {
        if (sid === `sub_new_${id}`) return sub(sid, `cus_${id}`, "active")
        if (++oldReads === 1) await pageRead.promise
        throw missing()
      },
    },
  } as unknown as StripeReader

  // The page re-read starts (far enough ahead that its stamp is unmistakable) and waits on Stripe.
  const pageNow = new Date(Date.now() + 60 * 60_000)
  const page = currentSubscription(client, id, pageNow)
  await tick()
  // Meanwhile the checkout webhook records the new subscription.
  await handleStripeEvent(client, checkoutCompleted(id, `sub_new_${id}`))
  const recorded = (await rowOf(id)).updatedAt
  // Stripe then tells the page the old subscription is gone: that is news about the old one only.
  pageRead.resolve()
  await page

  const row = await rowOf(id)
  expect(row.stripeSubscriptionId).toBe(`sub_new_${id}`)
  expect(row.updatedAt.getTime()).toBe(recorded.getTime())
  expect(row.updatedAt.getTime()).toBeLessThan(pageNow.getTime())
})

test("the row records when its Stripe read started, so a later read that answers last still lands", async () => {
  const id = await lapsedAccount("readtime")
  await db.update(subscriptions).set({ status: "active" }).where(eq(subscriptions.accountId, id))
  const firstAnswer = deferred()
  const secondAnswer = deferred()
  let reads = 0
  const client = {
    subscriptions: {
      retrieve: async (sid: string) => {
        reads += 1
        // The first delivery reads while the subscription is still active; the second, after it was cancelled.
        if (reads === 1) {
          await firstAnswer.promise
          return sub(sid, `cus_${id}`, "active")
        }
        await secondAnswer.promise
        return sub(sid, `cus_${id}`, "canceled")
      },
    },
  } as unknown as StripeReader

  const first = handleStripeEvent(client, subscriptionUpdated(`sub_old_${id}`))
  await tick()
  const second = handleStripeEvent(client, subscriptionUpdated(`sub_old_${id}`))
  await tick()
  // The earlier read is answered and written first, some time after the later read started.
  await tick(20)
  firstAnswer.resolve()
  await first
  secondAnswer.resolve()
  await second

  expect(await rowOf(id)).toMatchObject({ status: "canceled" })
})

test("a subscription Stripe no longer knows starts the cooldown, so it is not asked again on every request", async () => {
  const id = await lapsedAccount("checked")
  const retrieved: string[] = []
  const client = {
    subscriptions: {
      retrieve: async (sid: string) => {
        retrieved.push(sid)
        throw missing()
      },
    },
  } as unknown as StripeReader

  const now = new Date()
  await currentSubscription(client, id, now)
  expect((await rowOf(id)).updatedAt.getTime()).toBe(now.getTime())
  await currentSubscription(client, id)
  expect(retrieved).toEqual([`sub_old_${id}`])
})
