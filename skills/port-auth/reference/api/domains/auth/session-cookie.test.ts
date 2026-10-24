import { expect, test } from "vitest"
import { hostOnlyCookieName } from "./session-cookie.ts"

test("production names every auth cookie __Host-, development keeps the bare name", () => {
  expect(hostOnlyCookieName("google_oauth_state", true)).toBe("__Host-google_oauth_state")
  expect(hostOnlyCookieName("google_oauth_state", false)).toBe("google_oauth_state")
})
