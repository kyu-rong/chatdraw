import type { ServerResponse } from 'node:http'
import type { Limits } from './limits.ts'
import { sendReason } from './page.ts'
import { whoIs, type Request } from './who.ts'

export const limitRequests =
  ({ requests }: Limits) =>
  (req: Request, res: ServerResponse, next: () => void) => {
    const who = whoIs(req)
    if (requests.wait(who)) return sendReason(res, req.headers['accept-language'], 'busy')
    requests.add(who)
    next()
  }
