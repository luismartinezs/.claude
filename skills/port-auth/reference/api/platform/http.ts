import type { Context, MiddlewareHandler } from "hono"
import { getConnInfo } from "@hono/node-server/conninfo"
import { secureHeaders } from "hono/secure-headers"
import { env, isProduction } from "./env.ts"
import { log } from "./logger.ts"

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

const LOCALHOST = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/

/** The origins allowed to change state. Development also accepts any localhost port (site, SPA dev server). */
export const isAllowedOrigin = (origin: string | undefined, production: boolean, appOrigin: string): boolean => {
  if (origin === undefined) return false
  if (origin === appOrigin) return true
  return !production && LOCALHOST.test(origin)
}

/**
 * Cross-site request forgery guard. The API is same-origin with the site and
 * the SPA and emits no CORS headers, so a browser only lets our own pages read
 * responses. This closes the other half: a state-changing request must name an
 * allowed Origin, which browsers always send on POST/PATCH/DELETE and scripts
 * on other sites cannot forge.
 */
export const requireSameOrigin: MiddlewareHandler = async (c, next) => {
  if (SAFE_METHODS.has(c.req.method)) return next()
  const origin = c.req.header("origin")
  if (!isAllowedOrigin(origin, isProduction, env.APP_ORIGIN)) {
    log.warn("http.origin_rejected", { path: c.req.path, origin: origin ?? null })
    return c.json({ error: "forbidden", message: "Cross-origin request refused" }, 403)
  }
  return next()
}

export const apiSecurityHeaders = secureHeaders({
  strictTransportSecurity: isProduction ? "max-age=63072000; includeSubDomains" : false,
  xFrameOptions: "DENY",
  referrerPolicy: "strict-origin-when-cross-origin",
  crossOriginResourcePolicy: "same-origin",
})

/**
 * Which address a request comes from, given what the ingress put in front of
 * the API. Production traffic arrives Cloudflare Tunnel -> Caddy -> API, and
 * both hops are local: Caddy replaces X-Forwarded-For with its own peer, which
 * is the tunnel daemon (`::1` or `127.0.0.1`) for every visitor. Keying on it
 * turns every per-IP limit into one bucket for the whole app. Cloudflare names
 * the real client in CF-Connecting-IP and overwrites any value a client sends,
 * so it is trustworthy as long as the origin has no public port (the tunnel is
 * the only way in). Without it (an origin served by Caddy directly) the
 * rightmost forwarded entry, which Caddy writes, is the only one a client
 * cannot forge. Returns null when neither applies.
 */
export const forwardedClientIp = (
  headers: { cloudflare?: string; forwarded?: string },
  production: boolean,
): string | null => {
  if (!production) return null
  const cloudflare = headers.cloudflare?.trim()
  if (cloudflare) return cloudflare
  if (headers.forwarded) return headers.forwarded.split(",").at(-1)?.trim() || "unknown"
  return null
}

/** The client's IP for rate limiting: the ingress's word in production, the socket otherwise. */
export const clientIp = (c: Context): string => {
  const forwarded = forwardedClientIp(
    { cloudflare: c.req.header("cf-connecting-ip"), forwarded: c.req.header("x-forwarded-for") },
    isProduction,
  )
  if (forwarded) return forwarded
  try {
    return getConnInfo(c).remote.address ?? "unknown"
  } catch {
    // Requests built in-process (tests) have no socket.
    return "local"
  }
}
