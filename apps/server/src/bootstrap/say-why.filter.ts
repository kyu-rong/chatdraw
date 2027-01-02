import { Catch, HttpException, NotFoundException, type ArgumentsHost } from '@nestjs/common'
import { BaseExceptionFilter } from '@nestjs/core'
import type { ServerResponse } from 'node:http'
import { sendReason } from '../modules/api/diagram/page/page.ts'
import type { Request } from '../modules/api/diagram/limit/who.ts'

/** Someone who opens a page that fails reads why in their language. Programs still get JSON. */
@Catch()
export class SayWhyFilter extends BaseExceptionFilter {
  override catch(error: unknown, host: ArgumentsHost) {
    const [req, res] = [host.switchToHttp().getRequest<Request>(), host.switchToHttp().getResponse<ServerResponse>()]
    const why = error instanceof NotFoundException ? 'gone' : error instanceof HttpException ? undefined : 'broken'
    if (!why || res.headersSent || !req.headers.accept?.includes('text/html')) return super.catch(error, host)
    if (why === 'broken') console.error(error)
    sendReason(res, req.headers['accept-language'], why)
  }
}
