import type { IncomingMessage } from 'node:http'

/** A request with what Express adds to it */
export type Request = IncomingMessage & { ip?: string; body?: unknown }

/**
 * Who a request counts for. One home or server gets a whole block of IPv6 addresses, so those count as one.
 * Behind a proxy, every visitor has the address of the proxy. IP_HEADER names the header where it writes the real one.
 * Leave it empty without a proxy, because then anyone could write any address there.
 */
export function whoIs(req: Pick<Request, 'ip' | 'headers'>, header = process.env['IP_HEADER']) {
  const ip = String((header && req.headers[header]) || req.ip || '')
  if (!ip.includes(':') || ip.includes('.')) return ip.replace(/^::ffff:/, '')
  const [start, end = ''] = ip.split('::') as [string, string?]
  const [before, after] = [start, end].map((part) => part.split(':').filter(Boolean)) as [string[], string[]]
  return [...before, ...Array<string>(Math.max(0, 8 - before.length - after.length)).fill('0'), ...after].slice(0, 4).join(':')
}
