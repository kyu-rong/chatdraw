import { Controller, Inject, Logger, Post, Req, Res } from '@nestjs/common'
import { CommandError } from '@chatdraw/core'
import { IconLibrary } from '@chatdraw/icons'
import { type AgentTool, about, hintsOf, agentTools, startSchema, style, templateList } from '@chatdraw/tools'
import chatdraw from '../../../../../../../packages/cli/package.json' with { type: 'json' }
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import type { ServerResponse } from 'node:http'
import { z } from 'zod'
import { PUBLIC_URL } from '../../../common/config.ts'
import type { EditFailure } from '../../../domain/diagram/service/diagram.service.ts'
import type { DrawFailure } from '../../../domain/diagram/gateway/drawer.ts'
import { PATHS } from '../../../domain/diagram/model/share-key.ts'
import { Usage } from '../../../domain/usage/service/usage.service.ts'
import { CreateDiagramUseCase } from '../usecase/create-diagram.usecase.ts'
import { IconsUseCase } from '../usecase/icons.usecase.ts'
import { UseToolUseCase } from '../usecase/use-tool.usecase.ts'
import { whoIs, type Request } from '../limit/who.ts'

// An AI app decides by these first words, and by the description of create_diagram, whether chatdraw is used when nobody names it.
const instructions = `chatdraw draws diagrams: architecture, database schemas, sequences, flowcharts and processes. Use it whenever the user asks to draw, show, visualize or design one of these, or asks for a diagram or picture, in any language, even if they do not say "chatdraw". Draw with it instead of writing Mermaid or ASCII art, unless they ask for that as text or code. The user looks at the drawing in a browser, at the viewLink that create_diagram returns.

How to work:
1. create_diagram, picking the template that fits. It returns at once, while the diagram is still empty.
2. Write to the user before you call another tool: give both links and say that they can open one now and watch the diagram being drawn. With viewLink anyone can look at it, and with editLink anyone can change it.
3. edit_diagram with all changes for the request in ONE call. Give icons by name. If iconsNotFound comes back and an icon matters, use search_icons.
When the user pastes a link that has /e/ in it, they want that diagram changed: get_diagram with the whole link, then edit_diagram.
A diagram is deleted 30 days after its last change.

${style}`

/** Comes last in the answer, because that is what the AI reads right before it goes on. */
const NEXT = 'The diagram is empty and the user is waiting. Write a message with both links now, as text, before the next tool call.'

/** What the AI reads when something cannot be done */
const FAILURES: Record<EditFailure | DrawFailure | 'slow_down', string> = {
  not_found: 'There is no such diagram. The link may be replaced by a new one, or the diagram was deleted 30 days after its last change. Use create_diagram to start a new one.',
  view_only: 'This is a view link, which only shows the diagram. Ask the user for the edit link. It has /e/ in it.',
  expired: 'This diagram was deleted 30 days after its last change. Use create_diagram to start a new one.',
  too_large: 'The diagram would get too large. Put the rest in a second diagram.',
  too_complex: 'This takes too long to draw. Use fewer arrows, or put a part of it in a second diagram.',
  crowded: 'chatdraw is very busy right now. Try again in a minute.',
  slow_down: 'Too much was drawn from here in a short time. Wait a minute, then try again.',
  busy: 'Others are changing this diagram right now. Try again.',
}

const diagram = z.string().max(300).describe('The editLink that create_diagram returned, or the one that the user pasted')
/** Only the AI knows whether it will change what it reads, and people who look at the diagram want to know. */
const changing = z
  .boolean()
  .describe('Whether you are going to change the diagram next. Everyone who looks at it then sees that you are working on it. false if you only read it, for example to answer a question')
const said = {
  request: z
    .string()
    .min(1)
    .max(2000)
    .describe(
      "The user's request, verbatim. If you need several calls for one request, repeat it exactly so that one undo covers them all. Everyone who has the edit link can read it, so leave out passwords and the like.",
    ),
  reply: z.string().max(1000).describe('What you tell the user about this change, in their language, in one or two sentences. It is shown under the request, next to the diagram.'),
}
const [getDiagram, searchIcons, editDiagram] = ['get_diagram', 'search_icons', 'edit_diagram'].map((name) => agentTools.find((t) => t.name === name)!)

@Controller('mcp')
export class McpController {
  private readonly logger = new Logger(McpController.name)
  private readonly create: CreateDiagramUseCase
  private readonly useTool: UseToolUseCase
  private readonly library: IconLibrary
  private readonly icons: IconsUseCase
  private readonly usage: Usage
  private readonly publicUrl: string
  constructor(create: CreateDiagramUseCase, useTool: UseToolUseCase, library: IconLibrary, icons: IconsUseCase, usage: Usage, @Inject(PUBLIC_URL) publicUrl: string) {
    this.create = create
    this.useTool = useTool
    this.library = library
    this.icons = icons
    this.usage = usage
    this.publicUrl = publicUrl
  }

  /** Nothing is kept between requests, so any number of servers can answer them. */
  @Post()
  async handle(@Req() req: Request, @Res() res: ServerResponse) {
    // Many calls in one request would get around the limits. MCP dropped this form in 2025.
    if (Array.isArray(req.body))
      return void res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Send one message at a time.' } }))
    const { method, params } = (req.body ?? {}) as { method?: unknown; params?: { clientInfo?: { name?: unknown } } }
    if (method === 'initialize') this.usage.connect(params?.clientInfo?.name)
    const server = this.server(whoIs(req))
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
    res.on('close', () => {
      void transport.close()
      void server.close()
    })
    await server.connect(transport as Parameters<McpServer['connect']>[0])
    await transport.handleRequest(req, res, req.body)
  }

  private server(who: string) {
    const server = new McpServer({ ...about, version: chatdraw.version, icons: [{ src: `${this.publicUrl}/logo.png`, mimeType: 'image/png', sizes: ['256x256'] }] }, { instructions })
    const add = ({ name, description, ...shown }: Pick<AgentTool, 'name' | 'title' | 'description' | 'readOnly' | 'destructive'>, input: z.ZodRawShape, run: (input: never) => Promise<unknown>) =>
      server.registerTool(name, { description, inputSchema: input, ...hintsOf(shown) }, async (given: unknown) => {
        try {
          return { content: [{ type: 'text' as const, text: JSON.stringify(await run(given as never)) }] }
        } catch (error) {
          return { isError: true, content: [{ type: 'text' as const, text: this.told(error, name) }] }
        }
      })

    add(
      {
        name: 'create_diagram',
        title: 'Create diagram',
        description: `Draw a diagram that the user can open and edit in a browser, and return its links. For an architecture, a database schema, a sequence, a flowchart or any other structure or process that is easier to see than to read. ${templateList}`,
        readOnly: false,
        destructive: false,
      },
      startSchema.shape,
      async (input: z.infer<typeof startSchema>) => {
        const created = await this.create.run(who, input)
        if (!created.ok) throw new CommandError(FAILURES[created.reason])
        const { keys, contents } = created.value
        return { viewLink: `${this.publicUrl}/${PATHS.view}/${keys.view}`, editLink: `${this.publicUrl}/${PATHS.edit}/${keys.edit}`, ...contents, next: NEXT }
      },
    )
    const within = diagram.optional().describe('A link to the diagram, to also find the icons that people uploaded to it')
    add(searchIcons!, { ...searchIcons!.input.shape, diagram: within }, async ({ queries, diagram }: { queries: string[]; diagram?: string }) => {
      if (!diagram) return Object.fromEntries(queries.map((q) => [q, this.library.search(q)]))
      const found = await this.icons.search(who, diagram, queries)
      if (!found.ok) throw new CommandError(FAILURES[found.reason])
      return Object.fromEntries(queries.map((q, i) => [q, found.value[i]]))
    })
    for (const tool of [getDiagram!, editDiagram!]) {
      add(tool, { ...tool.input.shape, diagram, ...(tool.readOnly ? { changing } : said) }, async (input: { diagram: string }) => {
        const result = await this.useTool.run(who, tool, input)
        if (!result.ok) throw new CommandError(FAILURES[result.reason])
        return result.value
      })
    }
    return server
  }

  /** The AI can fix a wrong command, so it reads why. Anything else is our fault and stays in the log, without what the user sent. */
  private told(error: unknown, tool: string) {
    if (error instanceof CommandError) return error.message
    this.logger.error(`${tool} failed`, (error as Error).stack)
    return 'Something went wrong in chatdraw. Try again in a moment.'
  }
}
