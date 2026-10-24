"""Breaks each billing guard in turn and expects the unit/integration suite to fail.

Run from the target's repository root with the database up. Paths and patterns
are the reference's: re-point them at the ported files, and TEST_COMMAND (plus
test_counts if the runner is not vitest or bun test) at how the target runs its suite. It
first runs the suite unmutated and stops unless that passes with tests run. A mutant is
`caught` only when tests ran and at least one failed; a non-zero exit alone is not a catch
(a CLI usage error or a database that is down also exits non-zero). Every line must print
`caught`. Files are restored in `finally`; confirm `git diff` is unchanged after.

Any failing test counts, so each `caught` line names the tests that failed: a catch by a test
unrelated to the guard (a flaky one, or the environment) shows there. A mutant may end with an
`expect` string; the catch then needs a failing test whose name contains it, and any other
failure prints CAUGHT-BY-OTHER (an error). After the last mutant the suite runs unmutated once
more; if it no longer passes, the environment drifted during the run and the run is
INCONCLUSIVE (exit 3).
"""
import os, re, signal, subprocess, sys


def run_tests(command, timeout, **kwargs):
    """subprocess.run with capture_output, but the test command gets its own process group and the
    whole group is killed on a timeout, Ctrl-C or SIGTERM. Killing only the direct child (pnpm,
    bun run, bash) leaves the test workers running against the database into the next mutant."""
    with subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          start_new_session=True, **kwargs) as process:
        try:
            stdout, stderr = process.communicate(timeout=timeout)
        except BaseException:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait()
            raise
    return subprocess.CompletedProcess(command, process.returncode, stdout, stderr)


def exit_on_signal(signum, _frame):
    # SIGTERM / SIGHUP (a `timeout`, a closed terminal, an agent stopping the run) would otherwise
    # end Python without running `finally`, leaving the mutated file in the working tree.
    sys.exit(128 + signum)


for _signal in (signal.SIGTERM, signal.SIGHUP):
    signal.signal(_signal, exit_on_signal)

B = "apps/api/src/domains/billing"
M = [
    (f"{B}/api.ts",
     "event = await verifier.constructEventAsync(await c.req.text(), signature, webhookSecret)",
     "event = JSON.parse(await c.req.text())",
     "webhook signature not verified"),
    (f"{B}/api.ts",
     'if (hasAccess(row)) return c.json({ error: "conflict"',
     'if (false) return c.json({ error: "conflict"',
     "second checkout allowed"),
    (f"{B}/api.ts",
     "const row = stripe ? await subscriptionBeforeCheckout(stripe, account.id) : await findSubscription(account.id)",
     "const row = await findSubscription(account.id)",
     "checkout trusts the stored row"),
    (f"{B}/service.ts",
     "    entitlement.productKey === APP_METADATA.product_key)",
     "    true)",
     "access by status alone (price not checked)"),
    (f"{B}/service.ts",
     "  object.metadata?.app === APP_METADATA.app",
     "  true",
     "other apps' events processed"),
    (f"{B}/service.ts",
     "export const isOwner = (email: string): boolean => email.toLowerCase() === OWNER_EMAIL",
     "export const isOwner = (email: string): boolean => email.length > 0",
     "the owner grant widened past the owner"),
    (f"{B}/public.ts",
     "  if (!isOwner(account.email)) {",
     "  if (false) {",
     "paywall skipped for everyone via the owner grant"),
    (f"{B}/service.ts",
     "    if (held && grantsAccess(entitlementOf(held), true)) {",
     "    if (false) {",
     "late checkout replaces a live subscription"),
    (f"{B}/service.ts",
     "  if (!client || !row || grantsAccess(row, true) || FINAL_STATUSES.has(row.status)) return row",
     "  return row",
     "denied row never re-read from Stripe"),
    (f"{B}/service.ts",
     "  if (!client || !row || grantsAccess(row, true) || FINAL_STATUSES.has(row.status)) return row",
     "  if (!client || !row || grantsAccess(row, true)) return row",
     "ended subscriptions re-read on every load"),
    (f"{B}/service.ts",
     "  const live = data.find((subscription) => grantsAccess(entitlementOf(subscription), true))",
     "  const live = undefined",
     "customer's live subscriptions not listed before checkout"),
    (f"{B}/service.ts",
     '        .where(eq(subscriptions.stripeSubscriptionId, event.data.object.id))\n      if (!row) return\n      const readAt = new Date()\n      const subscription = await retrieveIfExists(client, row.stripeSubscriptionId)\n      if (subscription) await writeSubscription(row.accountId, subscription, readAt, "refresh")',
     '        .where(eq(subscriptions.stripeSubscriptionId, event.data.object.id))\n      if (!row) return\n      await db.update(subscriptions).set({ status: event.data.object.status }).where(eq(subscriptions.accountId, row.accountId))',
     "event body trusted instead of re-read"),
    (f"{B}/service.ts",
     "  if (now.getTime() - row.updatedAt.getTime() < REREAD_COOLDOWN_MS) return row\n",
     "",
     "lapsed account re-reads Stripe on every request (no cooldown)"),
    (f"{B}/service.ts",
     "          ? and(eq(subscriptions.stripeSubscriptionId, subscription.id), lte(subscriptions.updatedAt, readAt))",
     "          ? eq(subscriptions.stripeSubscriptionId, subscription.id)",
     "an older Stripe read overwrites a newer one"),
    (f"{B}/service.ts",
     "    ...entitlementOf(subscription),\n    updatedAt: readAt,\n",
     "    ...entitlementOf(subscription),\n    updatedAt: new Date(),\n",
     "row stamped with the write time instead of the read's start"),
    (f"{B}/service.ts",
     '      setWhere:\n        mode === "refresh"\n          ? and(eq(subscriptions.stripeSubscriptionId, subscription.id), lte(subscriptions.updatedAt, readAt))\n          : or(ne(subscriptions.stripeSubscriptionId, subscription.id), lte(subscriptions.updatedAt, readAt)),',
     "      setWhere: lte(subscriptions.updatedAt, readAt),",
     "read times compared across subscriptions (a page re-read drops a paid checkout)"),
    (f"{B}/service.ts",
     "          ? and(eq(subscriptions.stripeSubscriptionId, subscription.id), lte(subscriptions.updatedAt, readAt))",
     "          ? or(ne(subscriptions.stripeSubscriptionId, subscription.id), lte(subscriptions.updatedAt, readAt))",
     "a re-read of a replaced subscription puts it back"),
    (f"{B}/service.ts",
     "  await db\n    .update(subscriptions)\n    .set({ updatedAt: readAt })\n",
     "  if (subscriptionId) return\n  await db\n    .update(subscriptions)\n    .set({ updatedAt: readAt })\n",
     "a vanished subscription never starts the cooldown (markChecked a no-op)"),
    (f"{B}/service.ts",
     "        eq(subscriptions.stripeSubscriptionId, subscriptionId),\n",
     "",
     "news about a replaced subscription restamps the new one (markChecked)"),
    (f"{B}/api.ts",
     "if (await isRateLimited(`billing-checkout:${account.id}`, BILLING_LIMITS.checkoutPerAccount)) return c.json(tooManyRequests, 429)",
     "",
     "checkout not rate-limited"),
    (f"{B}/api.ts",
     "if (await isRateLimited(`billing-portal:${account.id}`, BILLING_LIMITS.portalPerAccount)) return c.json(tooManyRequests, 429)",
     "",
     "portal not rate-limited"),
    ("apps/api/src/domains/profile/api.ts",
     "requireAccount, requireSubscription)",
     "requireAccount)",
     "profile routes not behind the paywall"),
    ("apps/api/src/domains/recipes/api.ts",
     "requireAccount, requireSubscription)",
     "requireAccount)",
     "recipe routes not behind the paywall"),
    ("apps/api/src/domains/assistant/api.ts",
     "requireAccount, requireSubscription, requireAssistantAllowance)",
     "requireAccount, requireSubscription)",
     "usage allowance not enforced"),
    ("apps/api/src/platform/env.ts",
     '      "STRIPE_WEBHOOK_SECRET",\n',
     "",
     "production boots without a webhook secret"),
    ("apps/api/src/platform/env.ts",
     '    NODE_ENV: z.enum(["development", "production", "test"]),',
     '    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),',
     "NODE_ENV defaults to development (paywall silently off)"),
]

TEST_COMMAND = ["pnpm", "exec", "vitest", "run", "apps/api"]


def test_counts(output):
    """(tests run, tests failed) from the runner's own summary, or None when it printed none.

    Reads vitest (`Tests  1 failed | 41 passed (42)`) and bun test (` 41 pass` / ` 1 fail`);
    re-point this too if the target runs something else. A command that dies before running a
    test (a CLI usage error, a database that is down, a file that no longer parses) prints no
    summary, and its non-zero exit is not a catch.
    """
    text = re.sub(r"\x1b\[[0-9;]*m", "", output.decode(errors="replace"))
    lines = re.findall(r"^\s*Tests\s+(.+)$", text, re.M)  # vitest
    if lines:
        count = lambda word: sum(int(n) for n in re.findall(rf"(\d+) {word}\b", lines[-1]))
        return count("passed") + count("failed"), count("failed")
    passed = re.findall(r"^\s*(\d+) pass$", text, re.M)  # bun test
    if passed or re.search(r"^\s*\d+ fail$", text, re.M):
        # Count `(fail)` lines, not `N fail`: bun adds a file that failed to load to `N fail`.
        failed = len(re.findall(r"^\(fail\) ", text, re.M))
        return int((passed or ["0"])[-1]) + failed, failed
    return None


def failing_tests(output):
    """Names of the failed tests: vitest's `FAIL  file > test` and bun's `(fail) test [2ms]` lines."""
    text = re.sub(r"\x1b\[[0-9;]*m", "", output.decode(errors="replace"))
    names = re.findall(r"^ FAIL  (.+?)\s*$", text, re.M)  # vitest
    names += re.findall(r"^\(fail\) (.+?)(?: \[[\d.]+m?s\])?\s*$", text, re.M)  # bun test
    return list(dict.fromkeys(names))


def named(failures):
    """The failed tests, for a verdict line."""
    if not failures:
        return "no test names in the output"
    return ", ".join(failures[:5]) + (f" and {len(failures) - 5} more" if len(failures) > 5 else "")


def run_suite(timeout):
    """'passed', 'failed' (tests ran and at least one failed) or 'error' (anything else), with the
    output's tail and the names of the failed tests."""
    try:
        result = run_tests(TEST_COMMAND, timeout)
    except subprocess.TimeoutExpired:
        return "error", f"timed out after {timeout}s", []
    output = result.stdout + result.stderr
    tail = "\n".join(output.decode(errors="replace").strip().splitlines()[-15:])
    counts, failures = test_counts(output), failing_tests(output)
    if counts is None or counts[0] == 0:
        return "error", tail, failures
    if counts[1]:
        # A run that exits 0 is no catch, whatever a test printed that looks like a summary.
        return ("failed" if result.returncode else "error"), tail, failures
    return ("passed" if result.returncode == 0 else "error"), tail, failures


# A suite that fails or runs nothing unmutated would report every mutant caught.
verdict, tail, _ = run_suite(300)
if verdict != "passed":
    sys.exit(f"baseline {verdict} unmutated, so no mutant can be judged; fix the suite or TEST_COMMAND first:\n{tail}")
print("baseline passes")
bad = 0
for path, old, new, label, *expect in M:
    orig = open(path).read()
    if orig.count(old) != 1:
        print("SKIP (pattern):", label); bad += 1; continue
    try:
        open(path, "w").write(orig.replace(old, new))
        verdict, tail, failures = run_suite(300)
    finally:
        open(path, "w").write(orig)
        if open(path).read() != orig:
            sys.exit(f"could not restore {path}: it is left mutated, restore it with git")
    if verdict == "failed" and expect and not any(expect[0] in name for name in failures):
        print(f"CAUGHT-BY-OTHER: {label} (expected a failing test matching {expect[0]!r}; failed: {named(failures)})", flush=True); bad += 1
    elif verdict == "failed":
        print(f"caught:   {label} (by: {named(failures)})", flush=True)
    elif verdict == "passed":
        print("SURVIVED: " + label, flush=True); bad += 1
    else:
        # Tests did not run, or exited non-zero with none failing: proves nothing either way.
        print(f"ERROR:    {label} (no test failed; rewrite the mutant or fix the run)\n{tail}", flush=True); bad += 1
# A suite that no longer passes unmutated means the environment drifted (a database gone, a flaky
# test) during the run, so a `caught` above may be the drift and not the mutant.
verdict, tail, failures = run_suite(300)
if verdict != "passed":
    print(f"INCONCLUSIVE: the unmutated suite no longer passes after the last mutant (run {verdict}; failed: {named(failures)}), so the environment drifted and no line above can be trusted:\n{tail}", flush=True)
    sys.exit(3)
sys.exit(1 if bad else 0)
