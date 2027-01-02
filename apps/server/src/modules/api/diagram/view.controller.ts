import { Controller, Get, Param, Post, Req, Res } from '@nestjs/common'
import type { ServerResponse } from 'node:http'
import { PATHS, keyIn } from '../../domain/diagram/share-key.ts'
import { SECRET, sendDiagram, sendReason } from './page.ts'
import { RenewLinkUseCase } from './renew-link.usecase.ts'
import { ViewDiagramUseCase } from './view-diagram.usecase.ts'
import { whoIs, type Request } from './who.ts'

const why = (reason: string) => (reason === 'not_found' ? 'gone' : 'busy')

@Controller()
export class ViewController {
  private readonly view: ViewDiagramUseCase
  private readonly renew: RenewLinkUseCase
  constructor(view: ViewDiagramUseCase, renew: RenewLinkUseCase) {
    this.view = view
    this.renew = renew
  }

  /** Whether this version can start. It does not ask the database, because starting again would not repair that. */
  @Get('health')
  health() {
    return 'ok'
  }

  @Get(`${PATHS.view}/:key`)
  async show(@Param('key') key: string, @Req() req: Request, @Res() res: ServerResponse) {
    const found = await this.view.open(whoIs(req), key)
    const accepted = req.headers['accept-language']
    if (!found.ok) return sendReason(res, accepted, why(found.reason))
    sendDiagram(res, accepted, found.value.doc.meta.title, keyIn(key)!, false)
  }

  @Get(`${PATHS.view}/:key/picture.svg`)
  async picture(@Param('key') key: string, @Req() req: Request, @Res() res: ServerResponse) {
    const found = await this.view.picture(whoIs(req), key)
    if (!found.ok) return void res.writeHead(found.reason === 'not_found' ? 404 : 503, SECRET).end()
    // The words in it come from strangers. Even opened on its own, it can run nothing.
    res.writeHead(200, { ...SECRET, 'content-type': 'image/svg+xml; charset=utf-8', 'content-security-policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'" }).end(found.value)
  }

  @Get(`${PATHS.edit}/:key`)
  async edit(@Param('key') key: string, @Req() req: Request, @Res() res: ServerResponse) {
    const found = await this.view.open(whoIs(req), key, 'edit')
    const accepted = req.headers['accept-language']
    // Someone put the key of a view link here.
    if (!found.ok && found.reason === 'view_only') return void res.writeHead(303, { ...SECRET, location: `/${PATHS.view}/${keyIn(key)}` }).end()
    if (!found.ok) return sendReason(res, accepted, why(found.reason))
    sendDiagram(res, accepted, found.value.doc.meta.title, keyIn(key)!, true)
  }

  @Post(`${PATHS.edit}/:key/renew`)
  async replace(@Param('key') key: string, @Req() req: Request, @Res() res: ServerResponse) {
    const renewed = await this.renew.run(whoIs(req), key)
    if (!renewed.ok) return sendReason(res, req.headers['accept-language'], renewed.reason === 'slow_down' ? 'busy' : 'gone')
    res.writeHead(303, { ...SECRET, location: `/${PATHS.edit}/${renewed.value}` }).end()
  }
}
