import { describe, expect, test } from "vitest"
import { forwardedClientIp, isAllowedOrigin } from "./http.ts"

describe("isAllowedOrigin", () => {
  const app = "https://pawacook.app"

  test("production accepts only the app origin", () => {
    expect(isAllowedOrigin(app, true, app)).toBe(true)
    expect(isAllowedOrigin("https://evil.example", true, app)).toBe(false)
    expect(isAllowedOrigin("https://pawacook.app.evil.example", true, app)).toBe(false)
    expect(isAllowedOrigin("http://localhost:4321", true, app)).toBe(false)
    expect(isAllowedOrigin("null", true, app)).toBe(false)
    expect(isAllowedOrigin(undefined, true, app)).toBe(false)
  })

  test("development also accepts localhost dev servers, nothing else", () => {
    expect(isAllowedOrigin("http://localhost:5173", false, app)).toBe(true)
    expect(isAllowedOrigin("http://127.0.0.1:4321", false, app)).toBe(true)
    expect(isAllowedOrigin("http://localhost.evil.example", false, app)).toBe(false)
    expect(isAllowedOrigin(undefined, false, app)).toBe(false)
  })
})

describe("forwardedClientIp", () => {
  test("behind the tunnel every visitor is named by Cloudflare, not by the local hop", () => {
    // What production really receives: Caddy's X-Forwarded-For is the tunnel daemon for everyone.
    expect(forwardedClientIp({ cloudflare: "198.51.100.7", forwarded: "::1" }, true)).toBe("198.51.100.7")
    expect(forwardedClientIp({ cloudflare: "203.0.113.9", forwarded: "::1" }, true)).toBe("203.0.113.9")
  })

  test("without Cloudflare only the rightmost forwarded entry counts, which the proxy wrote", () => {
    expect(forwardedClientIp({ forwarded: "6.6.6.6, 198.51.100.7" }, true)).toBe("198.51.100.7")
  })

  test("development ignores both headers and uses the socket", () => {
    expect(forwardedClientIp({ cloudflare: "198.51.100.7", forwarded: "6.6.6.6" }, false)).toBeNull()
    expect(forwardedClientIp({}, true)).toBeNull()
  })
})
