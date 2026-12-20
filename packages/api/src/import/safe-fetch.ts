import { lookup } from 'node:dns/promises'
import dns, { type LookupAddress } from 'node:dns'
import { Agent, fetch as undiciFetch } from 'undici'

// Ported from packages/mcp/src/tools/importRecipe.ts (the MCP server has no API
// dependency): the same SSRF guard, plus a streamed size cap so a huge page is
// cut off before it is fully buffered. Keep both in step (decision D-2026-12-20-3).

const MAX_BYTES = 2_000_000
const TIMEOUT_MS = 10_000

/** True for IPv4 addresses that must never be fetched (non-public ranges). */
function isPrivateV4(ip: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip)
  if (!m) return false
  const [a, b] = [Number(m[1]), Number(m[2])]
  return (
    a === 0 || // "this network" (0.0.0.0 reaches localhost on Linux)
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local / cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    a >= 224 // multicast and reserved
  )
}

/** IPv4 embedded in an IPv4-mapped IPv6 address (::ffff:7f00:1 or ::ffff:127.0.0.1). */
function mappedV4(ip: string): string | null {
  const m = /^(?:0{0,4}:){0,4}:?:ffff:(.+)$/.exec(ip)
  if (!m) return null
  const rest = m[1]!
  if (rest.includes('.')) return rest
  const hex = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(rest)
  if (!hex) return null
  const hi = parseInt(hex[1]!, 16)
  const lo = parseInt(hex[2]!, 16)
  return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`
}

/** True for any IP literal (v4 or v6) outside the public internet. */
export function isPrivateIp(raw: string): boolean {
  const ip = raw.toLowerCase().replace(/^\[|\]$/g, '')
  if (isPrivateV4(ip)) return true
  if (!ip.includes(':')) return false
  const v4 = mappedV4(ip)
  if (v4) return isPrivateV4(v4)
  return (
    ip.startsWith('::') || // unspecified, loopback and IPv4-compatible (::7f00:1)
    ip.startsWith('64:ff9b:') || // NAT64: reaches any IPv4, private ones included
    ip.startsWith('2002:') || // 6to4: same
    ip.startsWith('fec') || // site-local (deprecated, still routed internally)
    ip.startsWith('fed') ||
    ip.startsWith('fee') ||
    ip.startsWith('fef') ||
    ip.startsWith('fc') ||
    ip.startsWith('fd') ||
    ip.startsWith('fe8') ||
    ip.startsWith('fe9') ||
    ip.startsWith('fea') ||
    ip.startsWith('feb') ||
    ip.startsWith('ff')
  )
}

/**
 * SSRF guard on the URL itself: only https, no localhost names, no
 * private/loopback/link-local/CGNAT/multicast IP literals (v4, v6, v4-mapped).
 * Hostnames are additionally resolved before each request (resolvesPublicly).
 */
export function isSafeImportUrl(raw: string): boolean {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return false
  }
  if (u.protocol !== 'https:') return false
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host.endsWith('.localhost')) return false
  return !isPrivateIp(host)
}

/**
 * A name like 127.0.0.1.nip.io passes the literal check but resolves to a
 * private address: every address the host resolves to must be public.
 */
async function resolvesPublicly(raw: string): Promise<boolean> {
  const host = new URL(raw).hostname.replace(/^\[|\]$/g, '')
  try {
    const addrs = await lookup(host, { all: true, verbatim: true })
    return addrs.length > 0 && addrs.every((a) => !isPrivateIp(a.address))
  } catch {
    return false
  }
}

type LookupCb = (err: Error | null, address: string | LookupAddress[], family?: number) => void

/**
 * DNS lookup for the actual connection: refuses if any address is private. The
 * check before the request is not enough on its own, because a name with a
 * zero TTL can answer a public IP first and 169.254.169.254 to the connection
 * (DNS rebinding); this one runs on the very lookup the socket uses.
 */
export function publicOnlyLookup(hostname: string, options: { all?: boolean }, cb: LookupCb): void {
  dns.lookup(hostname, { ...options, all: true, verbatim: true }, (err, addrs) => {
    if (err) return cb(err, [])
    const list = addrs as LookupAddress[]
    if (list.length === 0 || list.some((a) => isPrivateIp(a.address)))
      return cb(new Error('Refusing to fetch: only public https URLs are allowed'), [])
    if (options.all) return cb(null, list)
    const first = list[0]!
    cb(null, first.address, first.family)
  })
}

const pinned = new Agent({ connect: { lookup: publicOnlyLookup as never } })

const MAX_REDIRECTS = 5

/** Fetches with redirects followed by hand, re-validating every hop. */
export async function safeFetch(
  url: string,
  signal: AbortSignal,
): Promise<Awaited<ReturnType<typeof undiciFetch>>> {
  let current = url
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isSafeImportUrl(current) || !(await resolvesPublicly(current))) {
      throw new Error('Refusing to fetch: only public https URLs are allowed')
    }
    const res = await undiciFetch(current, {
      dispatcher: pinned,
      redirect: 'manual',
      signal,
      headers: { 'User-Agent': 'RecetarioBot/1.0', Accept: 'text/html' },
    })
    const location = res.status >= 300 && res.status < 400 ? res.headers?.get('location') : null
    if (!location) return res
    current = new URL(location, current).toString()
  }
  throw new Error('Too many redirects')
}

/** Fetches a recipe page's HTML through the SSRF guard, refusing anything over MAX_BYTES. */
export async function fetchPageHtml(url: string): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await safeFetch(url, controller.signal)
    if (!res.ok) throw new Error(`Fetch failed: ${res.status}`)
    const reader = res.body?.getReader()
    if (!reader) return await res.text()
    const chunks: Uint8Array[] = []
    let size = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_BYTES) {
        controller.abort()
        throw new Error('Page too large')
      }
      chunks.push(value)
    }
    return new TextDecoder().decode(Buffer.concat(chunks))
  } finally {
    clearTimeout(timer)
  }
}
