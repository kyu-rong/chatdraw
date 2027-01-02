import type { ServerResponse } from 'node:http'
import type { Limits } from './limits.ts'
import { sendReason } from '../page/page.ts'
import { whoIs, type Request } from './who.ts'

export const limitRequests =
  ({ requests }: Limits) =>
  (req: Request, res: ServerResponse, next: () => void) => {
    const who = whoIs(req)
    if (requests.wait(who)) return sendReason(res, req.headers['accept-language'], 'busy')
    // One page asks for many icons and fonts, and each costs next to nothing.
    requests.add(who, /^\/(icons|live|api)\//.test(req.url ?? '') ? 0.1 : 1)
    next()
  }
