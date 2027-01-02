import { Controller, Get, Inject, Param, Post, Query, Req, Res } from '@nestjs/common'
import type { ServerResponse } from 'node:http'
import { IconLibrary } from '@chatdraw/icons'
import { inked } from '@chatdraw/core'
import { PUBLIC_URL } from '../../../common/config.ts'
import { PATHS, keyIn } from '../../../domain/diagram/model/share-key.ts'
import { actions, topics } from '@chatdraw/people'
import { CreateDiagramUseCase } from '../usecase/create-diagram.usecase.ts'
import { IconsUseCase } from '../usecase/icons.usecase.ts'
import { PICTURE, SECRET, sendDiagram, sendReason } from '../page/page.ts'
import { RenewLinkUseCase } from '../usecase/renew-link.usecase.ts'
import { ViewDiagramUseCase } from '../usecase/view-diagram.usecase.ts'
import { whoIs, type Request } from '../limit/who.ts'

const why = (reason: string) => (reason === 'not_found' ? 'gone' : 'busy')

@Controller()
export class ViewController {
  private readonly view: ViewDiagramUseCase
  private readonly renew: RenewLinkUseCase
  private readonly create: CreateDiagramUseCase
  private readonly library: IconLibrary
  private readonly icons: IconsUseCase
  private readonly url: string
  constructor(view: ViewDiagramUseCase, renew: RenewLinkUseCase, create: CreateDiagramUseCase, library: IconLibrary, icons: IconsUseCase, @Inject(PUBLIC_URL) url: string) {
    this.view = view
    this.renew = renew
    this.create = create
    this.library = library
    this.icons = icons
    this.url = url
  }

  /** Whether this version can start. It does not ask the database, because starting again would not repair that. */
  @Get('health')
  health() {
    return 'ok'
  }

  /** An empty diagram for someone who draws by hand. POST, so that a crawler that follows links makes none. */
  @Post('new')
  async start(@Req() req: Request, @Res() res: ServerResponse) {
    const created = await this.create.run(whoIs(req))
    if (!created.ok) return sendReason(res, req.headers['accept-language'], 'busy')
    res.writeHead(303, { ...SECRET, location: `/${PATHS.edit}/${created.value.keys.edit}` }).end()
  }

  @Get(`${PATHS.view}/:key`)
  async show(@Param('key') key: string, @Req() req: Request, @Res() res: ServerResponse) {
    const found = await this.view.open(whoIs(req), key)
    if (!found.ok) return sendReason(res, req.headers['accept-language'], why(found.reason))
    sendDiagram(res, found.value.doc.meta, keyIn(key)!, 'view', this.url)
  }

  @Get(`${PATHS.view}/:key/picture.svg`)
  async picture(@Param('key') key: string, @Req() req: Request, @Res() res: ServerResponse) {
    const found = await this.view.picture(whoIs(req), key)
    if (!found.ok) return void res.writeHead(found.reason === 'not_found' ? 404 : 503, SECRET).end()
    res.writeHead(200, { ...SECRET, ...PICTURE }).end(found.value)
  }

  /** The logo of a product that is named in the chat */
  @Get('api/icons')
  named(@Query('name') name: unknown) {
    // Written as JSON here, because nothing would be sent for a missing icon.
    return JSON.stringify((typeof name === 'string' && this.library.pick(name.slice(0, 60))) || null)
  }
  @Get('api/people')
  people() {
    return { actions: actions(), topics }
  }

  @Get('icons/:key/:icon')
  async icon(@Param('key') key: string, @Param('icon') id: string, @Query('ink') ink: string | undefined, @Req() req: Request, @Res() res: ServerResponse) {
    const svg = await this.icons.svg(whoIs(req), key, id)
    if (!svg) return void res.writeHead(404).end()
    res
      .writeHead(200, {
        ...SECRET,
        ...PICTURE,
        'cache-control': 'private, max-age=86400',
      })
      .end(typeof ink === 'string' && /^[0-9a-f]{6}$/.test(ink) ? inked(svg, `#${ink}`) : svg)
  }

  @Get(`${PATHS.edit}/:key`)
  async edit(@Param('key') key: string, @Req() req: Request, @Res() res: ServerResponse) {
    const found = await this.view.open(whoIs(req), key, 'edit')
    // Someone put the key of a view link here.
    if (!found.ok && found.reason === 'view_only') return void res.writeHead(303, { ...SECRET, location: `/${PATHS.view}/${keyIn(key)}` }).end()
    if (!found.ok) return sendReason(res, req.headers['accept-language'], why(found.reason))
    sendDiagram(res, found.value.doc.meta, keyIn(key)!, 'edit', this.url)
  }

  @Post(`${PATHS.edit}/:key/renew`)
  async replace(@Param('key') key: string, @Req() req: Request, @Res() res: ServerResponse) {
    const renewed = await this.renew.run(whoIs(req), key)
    if (!renewed.ok) return sendReason(res, req.headers['accept-language'], renewed.reason === 'slow_down' ? 'busy' : 'gone')
    res.writeHead(303, { ...SECRET, location: `/${PATHS.edit}/${renewed.value.key}` }).end()
  }
}
