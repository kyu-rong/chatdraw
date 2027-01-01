import type { IncomingMessage } from 'node:http'

/** A request with what Express adds to it */
export type Request = IncomingMessage & { ip?: string; body?: unknown }

/**
 * Who a request counts for. One home or server gets a whole block of IPv6 addresses, so those count as one.
 * Behind a proxy, req.ip is only right if TRUSTED_PROXIES says how many there are.
 */
export function whoIs({ ip = '' }: Pick<Request, 'ip'>) {
  if (!ip.includes(':') || ip.includes('.')) return ip.replace(/^::ffff:/, '')
  const [start, end = ''] = ip.split('::') as [string, string?]
  const [before, after] = [start, end].map((part) => part.split(':').filter(Boolean)) as [string[], string[]]
  return [...before, ...Array<string>(Math.max(0, 8 - before.length - after.length)).fill('0'), ...after].slice(0, 4).join(':')
}
