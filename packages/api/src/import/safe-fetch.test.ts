import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
const { mockLookup, mockDnsLookup } = vi.hoisted(() => ({
  mockLookup: vi.fn(),
  mockDnsLookup: vi.fn(),
}))
vi.mock('node:dns/promises', () => ({ lookup: mockLookup }))
vi.mock('node:dns', () => ({ default: { lookup: mockDnsLookup } }))
// The request goes through undici's fetch with a pinned-lookup Agent; route it to
// the global fetch the tests stub
vi.mock('undici', () => ({
  Agent: class {},
  fetch: (...args: Parameters<typeof fetch>) => globalThis.fetch(...args),
}))

import { isSafeImportUrl, isPrivateIp, fetchPageHtml, publicOnlyLookup } from './safe-fetch.js'

describe('publicOnlyLookup (the lookup the connection itself uses)', () => {
  const run = (options: { all?: boolean }) =>
    new Promise<{ err: Error | null; address: unknown; family?: number }>((resolve) =>
      publicOnlyLookup('x.com', options, (err, address, family) =>
        resolve({ err, address, family }),
      ),
    )
  const answer = (err: Error | null, addrs: { address: string; family: number }[]) =>
    mockDnsLookup.mockImplementation((_h, _o, cb) => cb(err, addrs))

  it('passes public addresses through, one or all', async () => {
    answer(null, [{ address: '93.184.216.34', family: 4 }])
    expect(await run({})).toMatchObject({ err: null, address: '93.184.216.34', family: 4 })
    expect((await run({ all: true })).address).toEqual([{ address: '93.184.216.34', family: 4 }])
  })
  it('refuses a rebinding answer with a private address', async () => {
    answer(null, [{ address: '169.254.169.254', family: 4 }])
    expect((await run({})).err?.message).toMatch(/public https/)
  })
  it('refuses an empty answer and passes DNS errors on', async () => {
    answer(null, [])
    expect((await run({})).err).toBeInstanceOf(Error)
    answer(new Error('ENOTFOUND'), [])
    expect((await run({})).err?.message).toBe('ENOTFOUND')
  })
})

describe('isPrivateIp: IPv6 forms that embed or reach private IPv4', () => {
  it.each(['::7f00:1', '64:ff9b::a9fe:a9fe', '2002:a9fe:a9fe::', 'fec0::1', '::'])('%s', (ip) => {
    expect(isPrivateIp(ip)).toBe(true)
  })
  it('a public IPv6 and a public mapped IPv4 stay allowed', () => {
    expect(isPrivateIp('2606:4700::1111')).toBe(false)
    expect(isPrivateIp('::ffff:8.8.8.8')).toBe(false)
  })
})

// Same cases as packages/mcp/src/tools/importRecipe.test.ts: the guard is ported
describe('isSafeImportUrl', () => {
  it('allows public https', () => {
    expect(isSafeImportUrl('https://cookpad.com/receta')).toBe(true)
  })
  it('rejects http, localhost, private and link-local hosts', () => {
    expect(isSafeImportUrl('http://cookpad.com')).toBe(false)
    expect(isSafeImportUrl('https://localhost/x')).toBe(false)
    expect(isSafeImportUrl('https://app.localhost/x')).toBe(false)
    expect(isSafeImportUrl('https://127.0.0.1/x')).toBe(false)
    expect(isSafeImportUrl('https://10.1.2.3/x')).toBe(false)
    expect(isSafeImportUrl('https://192.168.0.5/x')).toBe(false)
    expect(isSafeImportUrl('https://172.16.0.1/x')).toBe(false)
    expect(isSafeImportUrl('https://169.254.169.254/latest')).toBe(false)
    expect(isSafeImportUrl('https://[::1]/x')).toBe(false)
    expect(isSafeImportUrl('https://[fd00::1]/x')).toBe(false)
    expect(isSafeImportUrl('not a url')).toBe(false)
  })
  it('allows a public IP literal', () => {
    expect(isSafeImportUrl('https://8.8.8.8/x')).toBe(true)
    expect(isSafeImportUrl('https://172.15.0.1/x')).toBe(true) // just outside 172.16-31
  })
})

describe('isPrivateIp', () => {
  it('flags non-public IPv4 ranges', () => {
    for (const ip of [
      '0.0.0.0',
      '10.1.2.3',
      '127.0.0.1',
      '100.64.0.1',
      '169.254.169.254',
      '172.16.0.1',
      '192.168.1.1',
      '192.0.0.8',
      '198.18.0.1',
      '224.0.0.1',
    ])
      expect(isPrivateIp(ip)).toBe(true)
    expect(isPrivateIp('93.184.216.34')).toBe(false)
    expect(isPrivateIp('100.128.0.1')).toBe(false)
    expect(isPrivateIp('100.63.0.1')).toBe(false)
    expect(isPrivateIp('172.32.0.1')).toBe(false)
    expect(isPrivateIp('198.20.0.1')).toBe(false)
    expect(isPrivateIp('192.169.0.1')).toBe(false)
    expect(isPrivateIp('169.253.0.1')).toBe(false)
  })

  it('flags IPv6 loopback, unspecified, ULA, link-local, multicast and v4-mapped privates', () => {
    for (const ip of [
      '::',
      '::1',
      'fd00::1',
      'fe80::1',
      'ff02::1',
      '::ffff:127.0.0.1',
      '[::ffff:7f00:1]',
      '::ffff:a9fe:a9fe',
    ])
      expect(isPrivateIp(ip)).toBe(true)
    expect(isPrivateIp('2606:4700::1111')).toBe(false)
    expect(isPrivateIp('::ffff:5db8:d822')).toBe(false)
    // A malformed v6 starting with :: is refused (fail closed)
    expect(isPrivateIp('::ffff:zz')).toBe(true)
  })
})

// Mutation testing (2026-10-01): every range boundary below could be shifted
// by one without a test failing. Each private range is pinned at both edges,
// next to the public address just outside it.
describe('isPrivateIp range edges', () => {
  it.each([
    ['0.0.0.0', true],
    ['1.0.0.1', false],
    ['9.255.255.255', false],
    ['10.0.0.0', true],
    ['11.0.0.1', false],
    ['126.255.255.255', false],
    ['127.0.0.1', true],
    ['128.0.0.1', false],
    ['100.63.255.255', false],
    ['100.64.0.0', true],
    ['100.127.255.255', true],
    ['100.128.0.0', false],
    ['169.253.0.1', false],
    ['169.254.0.1', true],
    ['169.255.0.1', false],
    ['172.15.255.255', false],
    ['172.16.0.0', true],
    ['172.31.255.255', true],
    ['172.32.0.0', false],
    ['192.167.0.1', false],
    ['192.168.0.1', true],
    ['192.169.0.1', false],
    ['192.0.0.1', true],
    ['192.1.0.1', false],
    ['198.17.0.1', false],
    ['198.18.0.1', true],
    ['198.19.255.255', true],
    ['198.20.0.1', false],
    ['223.255.255.255', false],
    ['224.0.0.1', true],
  ])('%s → private %s', (ip, expected) => {
    expect(isPrivateIp(ip)).toBe(expected)
  })

  it('only reads a whole dotted quad, not one buried in a longer string', () => {
    expect(isPrivateIp('1.10.0.0.1')).toBe(false)
    expect(isPrivateIp('10.0.0.1.5')).toBe(false)
  })
})

const stream = (bytes: Uint8Array, chunk = 1_000_000) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < bytes.length; i += chunk) c.enqueue(bytes.slice(i, i + chunk))
      c.close()
    },
  })
const page = (html: string) => ({
  ok: true,
  status: 200,
  headers: new Headers(),
  body: stream(new TextEncoder().encode(html)),
})

describe('fetchPageHtml', () => {
  beforeEach(() => mockLookup.mockReset().mockResolvedValue([{ address: '8.8.8.8', family: 4 }]))
  afterEach(() => vi.unstubAllGlobals())

  it('returns the page text, following redirects by hand', async () => {
    const redirect = { ok: false, status: 302, headers: new Headers({ location: '/r2' }) }
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(redirect).mockResolvedValueOnce(page('<p>hola</p>')),
    )
    expect(await fetchPageHtml('https://cookpad.com/r')).toBe('<p>hola</p>')
    expect(vi.mocked(fetch).mock.calls[1]?.[0]).toBe('https://cookpad.com/r2')
  })

  it('reads the text when there is no stream', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers(),
        text: () => Promise.resolve('x'),
      }),
    )
    expect(await fetchPageHtml('https://x.com/r')).toBe('x')
  })

  it('refuses unsafe hosts, private resolutions and redirects inside', async () => {
    vi.stubGlobal('fetch', vi.fn())
    await expect(fetchPageHtml('https://192.168.0.1/x')).rejects.toThrow(/public https/)
    mockLookup.mockResolvedValueOnce([{ address: '127.0.0.1', family: 4 }])
    await expect(fetchPageHtml('https://127.0.0.1.nip.io/x')).rejects.toThrow(/public https/)
    mockLookup.mockRejectedValueOnce(new Error('ENOTFOUND'))
    await expect(fetchPageHtml('https://nope.invalid/x')).rejects.toThrow(/public https/)
    expect(fetch).not.toHaveBeenCalled()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 302,
        headers: new Headers({ location: 'https://169.254.169.254/' }),
      }),
    )
    await expect(fetchPageHtml('https://x.com/r')).rejects.toThrow(/public https/)
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 302,
        headers: new Headers({ location: '/again' }),
      }),
    )
    await expect(fetchPageHtml('https://x.com/r')).rejects.toThrow(/Too many redirects/)
  })

  it('throws on a non-ok answer and stops reading past the size cap', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 404, headers: new Headers() }),
    )
    await expect(fetchPageHtml('https://x.com/r')).rejects.toThrow(/404/)
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers(),
        body: stream(new Uint8Array(2_000_001)),
      }),
    )
    await expect(fetchPageHtml('https://x.com/r')).rejects.toThrow(/too large/)
  })

  it('aborts when the page takes too long', async () => {
    vi.useFakeTimers()
    try {
      vi.stubGlobal(
        'fetch',
        vi.fn(
          (_u: string, init: { signal: AbortSignal }) =>
            new Promise((_, reject) =>
              init.signal.addEventListener('abort', () => reject(new Error('aborted'))),
            ),
        ),
      )
      const pending = expect(fetchPageHtml('https://x.com/r')).rejects.toThrow(/aborted/)
      await vi.runAllTimersAsync()
      await pending
    } finally {
      vi.useRealTimers()
    }
  })
})
