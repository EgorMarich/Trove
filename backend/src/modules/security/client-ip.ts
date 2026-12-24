import { isIP } from 'node:net'

export function rateLimitIdentity(forwarded: string | undefined, remote: string | undefined, trustProxy: boolean) {
  // The private production backend is reached through Caddy, which sanitizes
  // X-Forwarded-For. Direct deployments must keep TRUST_PROXY=false.
  const forwardedIp = forwarded?.split(',')[0]?.trim()
  if (trustProxy && forwardedIp && isIP(forwardedIp)) return forwardedIp
  return remote && isIP(remote) ? remote : 'unknown'
}
