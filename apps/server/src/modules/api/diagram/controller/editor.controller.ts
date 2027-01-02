import { Controller, Get, HttpException, Param, Post, Query, Req, Res } from '@nestjs/common'
import type { ServerResponse } from 'node:http'
import { MAX_SVG } from '@chatdraw/icons'
import { z } from 'zod'
import type { Result } from '../../../common/result.ts'
import { IconsUseCase } from '../usecase/icons.usecase.ts'
import { PATHS } from '../../../domain/diagram/model/share-key.ts'
import { PICTURE, SECRET } from '../page/page.ts'
import { ShareDiagramUseCase } from '../usecase/share-diagram.usecase.ts'
import { VersionsUseCase } from '../usecase/versions.usecase.ts'
import { whoIs, type Request } from '../limit/who.ts'

const iconSchema = z.object({ name: z.string().max(300), svg: z.string().max(MAX_SVG) })
const nameSchema = z.object({ name: z.string().trim().min(1).max(80) })
const userSchema = z.object({ user: z.string().regex(/^[\w-]{1,64}$/) })
/** Milliseconds, as in the addresses of versions */
const timeSchema = z.coerce.number().int().min(0).max(8.64e15)

const STATUS: Record<string, number> = { not_found: 404, view_only: 403, expired: 404, not_svg: 400, full: 409, too_large: 409, slow_down: 429, busy: 429, crowded: 503, too_complex: 503 }
function valueOf<T>(result: Result<T, string>) {
  if (result.ok) return result.value
  throw new HttpException(result.reason, STATUS[result.reason] ?? 500)
}
function parsed<T>(schema: z.ZodType<T>, given: unknown) {
  const result = schema.safeParse(given)
  if (result.success) return result.data
  throw new HttpException('invalid', 400)
}

/** What the dialogs of the editor ask for: uploaded icons and earlier versions. The changes themselves go through the socket. */
@Controller()
export class EditorController {
  private readonly icons: IconsUseCase
  private readonly versions: VersionsUseCase
  private readonly share: ShareDiagramUseCase
  constructor(icons: IconsUseCase, versions: VersionsUseCase, share: ShareDiagramUseCase) {
    this.icons = icons
    this.versions = versions
    this.share = share
  }

  @Get('api/diagrams/:key/icons')
  async search(@Param('key') key: string, @Query('q') query: unknown, @Req() req: Request) {
    return valueOf(await this.icons.search(whoIs(req), key, [typeof query === 'string' ? query.slice(0, 60) : ''], 24))[0]
  }
  @Post('api/diagrams/:key/icons')
  async add(@Param('key') key: string, @Req() req: Request) {
    const { name, svg } = parsed(iconSchema, req.body)
    // Written as JSON, because Nest would send a string as it is.
    return JSON.stringify(valueOf(await this.icons.add(whoIs(req), key, name, svg)))
  }

  /** Where the view link leads. POST, because it may store one. */
  @Post('api/diagrams/:key/view-link')
  async viewLink(@Param('key') key: string, @Req() req: Request) {
    return { path: `/${PATHS.view}/${valueOf(await this.share.run(whoIs(req), key))}` }
  }

  @Get('api/diagrams/:key/versions')
  async list(@Param('key') key: string, @Req() req: Request) {
    return valueOf(await this.versions.list(whoIs(req), key)).map(({ at, why, name }) => ({ at, why, name }))
  }
  @Post('api/diagrams/:key/versions')
  async name(@Param('key') key: string, @Req() req: Request) {
    valueOf(await this.versions.name(whoIs(req), key, parsed(nameSchema, req.body).name))
    return this.list(key, req)
  }
  @Post('api/diagrams/:key/versions/:at/restore')
  async restore(@Param('key') key: string, @Param('at') at: string, @Req() req: Request) {
    const { user } = parsed(userSchema, req.body)
    valueOf(await this.versions.restore(whoIs(req), key, parsed(timeSchema, at), { kind: 'human', id: user, name: user.slice(0, 4) }))
    return this.list(key, req)
  }
  @Get('thumbs/:key/:at.svg')
  async picture(@Param('key') key: string, @Param('at') at: string, @Req() req: Request, @Res() res: ServerResponse) {
    const svg = valueOf(await this.versions.picture(whoIs(req), key, parsed(timeSchema, at)))
    // A version never changes.
    res.writeHead(200, { ...SECRET, ...PICTURE, 'cache-control': 'private, max-age=86400' }).end(svg)
  }
}
