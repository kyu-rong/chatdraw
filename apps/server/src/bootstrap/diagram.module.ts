import { Inject, Logger, Module, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common'
import { IconLibrary } from '@chatdraw/icons'
import { ChangeDiagramUseCase } from '../modules/api/diagram/usecase/change-diagram.usecase.ts'
import { CreateDiagramUseCase } from '../modules/api/diagram/usecase/create-diagram.usecase.ts'
import { EditorController } from '../modules/api/diagram/controller/editor.controller.ts'
import { IconsUseCase } from '../modules/api/diagram/usecase/icons.usecase.ts'
import { McpController } from '../modules/api/diagram/controller/mcp.controller.ts'
import { Limits } from '../modules/api/diagram/limit/limits.ts'
import { RenewLinkUseCase } from '../modules/api/diagram/usecase/renew-link.usecase.ts'
import { Rooms } from '../modules/api/diagram/live/rooms.ts'
import { ShareDiagramUseCase } from '../modules/api/diagram/usecase/share-diagram.usecase.ts'
import { Sockets } from '../modules/api/diagram/live/sockets.ts'
import { UseToolUseCase } from '../modules/api/diagram/usecase/use-tool.usecase.ts'
import { VersionsUseCase } from '../modules/api/diagram/usecase/versions.usecase.ts'
import { ViewController } from '../modules/api/diagram/controller/view.controller.ts'
import { ViewDiagramUseCase } from '../modules/api/diagram/usecase/view-diagram.usecase.ts'
import { HomeController } from '../modules/api/home/controller/home.controller.ts'
import { PUBLIC_URL, setting } from '../modules/common/config.ts'
import { DiagramRepository } from '../modules/domain/diagram/repository/diagram.repository.ts'
import { DiagramService } from '../modules/domain/diagram/service/diagram.service.ts'
import { Drawer } from '../modules/domain/diagram/gateway/drawer.ts'
import { Versions } from '../modules/domain/diagram/service/versions.service.ts'
import { UsageRepository } from '../modules/domain/usage/repository/usage.repository.ts'
import { Usage } from '../modules/domain/usage/service/usage.service.ts'
import { connect, type Database } from '../modules/infra/database/database.ts'
import { WorkerDrawer } from '../modules/infra/drawing/worker-drawer.ts'
import { PrismaUsageRepository } from '../modules/infra/database/repositories/prisma-usage.repository.ts'
import { PrismaDiagramRepository } from '../modules/infra/database/repositories/prisma-diagram.repository.ts'

const DATABASE = Symbol('DATABASE')
const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE

/** The one place that knows which storage goes behind the domain */
@Module({
  controllers: [EditorController, HomeController, McpController, ViewController],
  providers: [
    CreateDiagramUseCase,
    IconsUseCase,
    Limits,
    RenewLinkUseCase,
    ShareDiagramUseCase,
    Sockets,
    UseToolUseCase,
    VersionsUseCase,
    ViewDiagramUseCase,
    { provide: PUBLIC_URL, useFactory: () => setting('PUBLIC_URL') },
    { provide: DATABASE, useFactory: () => connect(setting('DATABASE_URL')) },
    { provide: DiagramRepository, useFactory: (db: Database) => new PrismaDiagramRepository(db), inject: [DATABASE] },
    { provide: UsageRepository, useFactory: (db: Database) => new PrismaUsageRepository(db), inject: [DATABASE] },
    { provide: Usage, useFactory: (uses: UsageRepository) => new Usage(uses), inject: [UsageRepository] },
    { provide: DiagramService, useFactory: (diagrams: DiagramRepository) => new DiagramService(diagrams), inject: [DiagramRepository] },
    { provide: Versions, useFactory: (diagrams: DiagramRepository) => new Versions(diagrams), inject: [DiagramRepository] },
    { provide: Rooms, useFactory: (diagrams: DiagramRepository) => new Rooms(diagrams), inject: [DiagramRepository] },
    {
      provide: ChangeDiagramUseCase,
      useFactory: (diagrams: DiagramService, drawer: Drawer, limits: Limits, rooms: Rooms, versions: Versions, usage: Usage) =>
        new ChangeDiagramUseCase(diagrams, drawer, limits, rooms, versions, usage),
      inject: [DiagramService, Drawer, Limits, Rooms, Versions, Usage],
    },
    { provide: Drawer, useFactory: () => new WorkerDrawer() },
    // Uploaded icons are in the database, not in a folder.
    { provide: IconLibrary, useFactory: () => new IconLibrary('') },
  ],
})
export class DiagramModule implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(DiagramModule.name)
  private readonly diagrams: DiagramService
  private readonly db: Database
  private readonly drawer: Drawer
  private readonly usage: Usage
  private timers: NodeJS.Timeout[] = []
  constructor(diagrams: DiagramService, @Inject(DATABASE) db: Database, drawer: Drawer, usage: Usage) {
    this.diagrams = diagrams
    this.db = db
    this.drawer = drawer
    this.usage = usage
  }

  onApplicationBootstrap() {
    this.timers = [setInterval(() => void this.clean(), HOUR), setInterval(() => void this.count(), MINUTE)]
    return this.clean()
  }
  async onApplicationShutdown() {
    for (const timer of this.timers) clearInterval(timer)
    await this.drawer.close()
    await this.count()
    await this.db.close()
  }

  private async count() {
    await this.usage.save().catch((error: Error) => this.logger.error('Failed to save the usage', error.stack))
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
