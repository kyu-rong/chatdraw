import { Inject, Logger, Module, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common'
import { IconLibrary } from '@chatdraw/icons'
import { CreateDiagramUseCase } from '../modules/api/diagram/create-diagram.usecase.ts'
import { McpController } from '../modules/api/diagram/mcp.controller.ts'
import { UseToolUseCase } from '../modules/api/diagram/use-tool.usecase.ts'
import { ViewController } from '../modules/api/diagram/view.controller.ts'
import { ViewDiagramUseCase } from '../modules/api/diagram/view-diagram.usecase.ts'
import { PUBLIC_URL, setting } from '../modules/common/config.ts'
import { DiagramRepository } from '../modules/domain/diagram/diagram.repository.ts'
import { DiagramService } from '../modules/domain/diagram/diagram.service.ts'
import { connect, type Database } from '../modules/infra/database/database.ts'
import { PrismaDiagramRepository } from '../modules/infra/diagram/prisma-diagram.repository.ts'

const DATABASE = Symbol('DATABASE')
const HOUR = 60 * 60 * 1000

/** The one place that knows which storage goes behind the domain */
@Module({
  controllers: [McpController, ViewController],
  providers: [
    CreateDiagramUseCase,
    UseToolUseCase,
    ViewDiagramUseCase,
    { provide: PUBLIC_URL, useFactory: () => setting('PUBLIC_URL') },
    { provide: DATABASE, useFactory: () => connect(setting('DATABASE_URL')) },
    { provide: DiagramRepository, useFactory: (db: Database) => new PrismaDiagramRepository(db), inject: [DATABASE] },
    { provide: DiagramService, useFactory: (diagrams: DiagramRepository) => new DiagramService(diagrams), inject: [DiagramRepository] },
    // Nobody has icons of their own here.
    { provide: IconLibrary, useFactory: () => new IconLibrary('/nonexistent') },
  ],
})
export class DiagramModule implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(DiagramModule.name)
  private readonly diagrams: DiagramService
  private readonly db: Database
  private timer?: NodeJS.Timeout
  constructor(diagrams: DiagramService, @Inject(DATABASE) db: Database) {
    this.diagrams = diagrams
    this.db = db
  }

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.clean(), HOUR)
    return this.clean()
  }
  async onApplicationShutdown() {
    clearInterval(this.timer)
    await this.db.close()
  }

  private async clean() {
    try {
      const deleted = await this.diagrams.deleteExpired(new Date())
      if (deleted) this.logger.log(`Deleted ${deleted} expired diagrams`)
    } catch (error) {
      this.logger.error('Failed to delete expired diagrams', (error as Error).stack)
    }
  }
}
