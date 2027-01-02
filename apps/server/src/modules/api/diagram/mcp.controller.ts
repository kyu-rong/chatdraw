import type { IncomingMessage, ServerResponse } from 'node:http'
import { Controller, Inject, Logger, Post, Req, Res } from '@nestjs/common'
import { CommandError } from '@chatdraw/core'
import { IconLibrary } from '@chatdraw/icons'
import { agentTools, startSchema, style, templateList } from '@chatdraw/tools'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { z } from 'zod'
import { PUBLIC_URL } from '../../common/config.ts'
import type { EditFailure } from '../../domain/diagram/diagram.service.ts'
import { CreateDiagramUseCase } from './create-diagram.usecase.ts'
import { UseToolUseCase } from './use-tool.usecase.ts'

const instructions = `chatdraw draws diagrams. The user looks at one in a browser, at the url that create_diagram returns.

How to work:
1. create_diagram, picking the template that fits. Give the user the returned url. Anyone who has it can look at the diagram.
2. edit_diagram with all changes for the request in ONE call. Give icons by name. If iconsNotFound comes back and an icon matters, use search_icons.
"diagram" is a secret that lets anyone change the diagram. Keep it for the next edits, and show it to the user only when they ask for it.
A diagram is deleted 30 days after its last change.

${style}`

/** What the AI reads when something cannot be done */
const FAILURES: Record<EditFailure, string> = {
  not_found: 'There is no such diagram, or it was deleted 30 days after its last change. Use create_diagram to start a new one.',
  view_only: 'This link only shows the diagram. Changing it takes the "diagram" that create_diagram returned.',
  expired: 'This diagram was deleted 30 days after its last change. Use create_diagram to start a new one.',
  too_large: 'The diagram would get too large. Put the rest in a second diagram.',
  busy: 'Others are changing this diagram right now. Try again.',
}

const diagram = z.string().max(100).describe('The "diagram" that create_diagram returned')
const [getDiagram, searchIcons, editDiagram] = ['get_diagram', 'search_icons', 'edit_diagram'].map((name) => agentTools.find((t) => t.name === name)!)

@Controller('mcp')
export class McpController {
  private readonly logger = new Logger(McpController.name)
  private readonly create: CreateDiagramUseCase
  private readonly useTool: UseToolUseCase
  private readonly icons: IconLibrary
  private readonly publicUrl: string
  constructor(create: CreateDiagramUseCase, useTool: UseToolUseCase, icons: IconLibrary, @Inject(PUBLIC_URL) publicUrl: string) {
    this.create = create
    this.useTool = useTool
    this.icons = icons
    this.publicUrl = publicUrl
  }

  /** Nothing is kept between requests, so any number of servers can answer them. */
  @Post()
  async handle(@Req() req: IncomingMessage & { body: unknown }, @Res() res: ServerResponse) {
    const server = this.server()
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
    res.on('close', () => {
      void transport.close()
      void server.close()
    })
    await server.connect(transport as Parameters<McpServer['connect']>[0])
    await transport.handleRequest(req, res, req.body)
  }

  private server() {
    const server = new McpServer({ name: 'chatdraw', version: '0.0.0' }, { instructions })
    const add = (name: string, description: string, input: z.ZodRawShape, readOnly: boolean, run: (input: never) => Promise<unknown>) =>
      server.registerTool(name, { description, inputSchema: input, annotations: { readOnlyHint: readOnly, openWorldHint: false } }, async (given: unknown) => {
        try {
          return { content: [{ type: 'text' as const, text: JSON.stringify(await run(given as never)) }] }
        } catch (error) {
          return { isError: true, content: [{ type: 'text' as const, text: this.told(error, name) }] }
        }
      })

    add('create_diagram', `Create a diagram and return its url. ${templateList}`, startSchema.shape, false, async (input: z.infer<typeof startSchema>) => {
      const { keys, contents } = await this.create.run(input)
      return { url: `${this.publicUrl}/d/${keys.view}`, diagram: keys.edit, ...contents }
    })
    add(searchIcons!.name, searchIcons!.description, searchIcons!.input.shape, true, async ({ queries }: { queries: string[] }) => Object.fromEntries(queries.map((q) => [q, this.icons.search(q)])))
    for (const tool of [getDiagram!, editDiagram!]) {
      add(tool.name, tool.description, { ...tool.input.shape, diagram }, tool.readOnly, async (input: { diagram: string }) => {
        const result = await this.useTool.run(tool, input)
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
