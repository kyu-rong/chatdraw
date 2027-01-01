import { Controller, Get, Param, Post, Query, Req, Res } from '@nestjs/common'
import type { ServerResponse } from 'node:http'
import { IconLibrary } from '@chatdraw/icons'
import { inked } from '@chatdraw/core'
import { PATHS, keyIn } from '../../domain/diagram/share-key.ts'
import { actions, topics } from '@chatdraw/people'
import { SECRET, sendDiagram, sendReason } from './page.ts'
import { RenewLinkUseCase } from './renew-link.usecase.ts'
import { ViewDiagramUseCase } from './view-diagram.usecase.ts'
import { whoIs, type Request } from './who.ts'

const why = (reason: string) => (reason === 'not_found' ? 'gone' : 'busy')

@Controller()
export class ViewController {
  private readonly view: ViewDiagramUseCase
  private readonly renew: RenewLinkUseCase
  private readonly icons: IconLibrary
  constructor(view: ViewDiagramUseCase, renew: RenewLinkUseCase, icons: IconLibrary) {
    this.view = view
    this.renew = renew
    this.icons = icons
  }

  /** Whether this version can start. It does not ask the database, because starting again would not repair that. */
  @Get('health')
  health() {
    return 'ok'
  }

  @Get(`${PATHS.view}/:key`)
  async show(@Param('key') key: string, @Req() req: Request, @Res() res: ServerResponse) {
    const found = await this.view.open(whoIs(req), key)
    if (!found.ok) return sendReason(res, req.headers['accept-language'], why(found.reason))
    sendDiagram(res, found.value.doc.meta.title, keyIn(key)!, 'view')
  }

  @Get(`${PATHS.view}/:key/picture.svg`)
  async picture(@Param('key') key: string, @Req() req: Request, @Res() res: ServerResponse) {
    const found = await this.view.picture(whoIs(req), key)
    if (!found.ok) return void res.writeHead(found.reason === 'not_found' ? 404 : 503, SECRET).end()
    // The words in it come from strangers. Even opened on its own, it can run nothing.
    res.writeHead(200, { ...SECRET, 'content-type': 'image/svg+xml; charset=utf-8', 'content-security-policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'" }).end(found.value)
  }

  /** For the dialogs of the editor that pick icons and people */
  @Get('api/icons')
  search(@Query('q') query: unknown, @Query('name') name: unknown) {
    const text = (value: unknown) => (typeof value === 'string' ? value.slice(0, 60) : '')
    // Written as JSON here, because nothing would be sent for a missing icon.
    return JSON.stringify(name === undefined ? this.icons.search(text(query), 24) : (this.icons.pick(text(name)) ?? null))
  }
  @Get('api/people')
  people() {
    return { actions: actions(), topics }
  }

  /** The key is not needed. It is there because the canvas asks for icons this way. */
  @Get('icons/:key/:icon')
  icon(@Param('icon') id: string, @Query('ink') ink: string | undefined, @Res() res: ServerResponse) {
    const svg = this.icons.svg(id)
    if (!svg) return void res.writeHead(404).end()
    res
      .writeHead(200, {
        'content-type': 'image/svg+xml; charset=utf-8',
        'cache-control': 'private, max-age=86400',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
      })
      .end(typeof ink === 'string' && /^[0-9a-f]{6}$/.test(ink) ? inked(svg, `#${ink}`) : svg)
  }

  @Get(`${PATHS.edit}/:key`)
  async edit(@Param('key') key: string, @Req() req: Request, @Res() res: ServerResponse) {
    const found = await this.view.open(whoIs(req), key, 'edit')
    // Someone put the key of a view link here.
    if (!found.ok && found.reason === 'view_only') return void res.writeHead(303, { ...SECRET, location: `/${PATHS.view}/${keyIn(key)}` }).end()
    if (!found.ok) return sendReason(res, req.headers['accept-language'], why(found.reason))
    sendDiagram(res, found.value.doc.meta.title, keyIn(key)!, 'edit')
  }

  @Post(`${PATHS.edit}/:key/renew`)
  async replace(@Param('key') key: string, @Req() req: Request, @Res() res: ServerResponse) {
    const renewed = await this.renew.run(whoIs(req), key)
    if (!renewed.ok) return sendReason(res, req.headers['accept-language'], renewed.reason === 'slow_down' ? 'busy' : 'gone')
    res.writeHead(303, { ...SECRET, location: `/${PATHS.edit}/${renewed.value.key}` }).end()
  }
}
