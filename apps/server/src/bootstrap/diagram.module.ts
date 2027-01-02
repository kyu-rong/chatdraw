import { Inject, Logger, Module, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common'
import { IconLibrary } from '@chatdraw/icons'
import { ChangeDiagramUseCase } from '../modules/api/diagram/change-diagram.usecase.ts'
import { CreateDiagramUseCase } from '../modules/api/diagram/create-diagram.usecase.ts'
import { EditorController } from '../modules/api/diagram/editor.controller.ts'
import { IconsUseCase } from '../modules/api/diagram/icons.usecase.ts'
import { McpController } from '../modules/api/diagram/mcp.controller.ts'
import { Limits } from '../modules/api/diagram/limits.ts'
import { RenewLinkUseCase } from '../modules/api/diagram/renew-link.usecase.ts'
import { Rooms } from '../modules/api/diagram/rooms.ts'
import { ShareDiagramUseCase } from '../modules/api/diagram/share-diagram.usecase.ts'
import { Sockets } from '../modules/api/diagram/sockets.ts'
import { UseToolUseCase } from '../modules/api/diagram/use-tool.usecase.ts'
import { VersionsUseCase } from '../modules/api/diagram/versions.usecase.ts'
import { ViewController } from '../modules/api/diagram/view.controller.ts'
import { ViewDiagramUseCase } from '../modules/api/diagram/view-diagram.usecase.ts'
import { HomeController } from '../modules/api/home/home.controller.ts'
import { PUBLIC_URL, setting } from '../modules/common/config.ts'
import { DiagramRepository } from '../modules/domain/diagram/diagram.repository.ts'
import { DiagramService } from '../modules/domain/diagram/diagram.service.ts'
import { Drawer } from '../modules/domain/diagram/drawer.ts'
import { Versions } from '../modules/domain/diagram/version.ts'
import { connect, type Database } from '../modules/infra/database/database.ts'
import { WorkerDrawer } from '../modules/infra/drawing/worker-drawer.ts'
import { PrismaDiagramRepository } from '../modules/infra/diagram/prisma-diagram.repository.ts'

const DATABASE = Symbol('DATABASE')
const HOUR = 60 * 60 * 1000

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
    { provide: DiagramService, useFactory: (diagrams: DiagramRepository) => new DiagramService(diagrams), inject: [DiagramRepository] },
    { provide: Versions, useFactory: (diagrams: DiagramRepository) => new Versions(diagrams), inject: [DiagramRepository] },
    { provide: Rooms, useFactory: (diagrams: DiagramRepository) => new Rooms(diagrams), inject: [DiagramRepository] },
    {
      provide: ChangeDiagramUseCase,
      useFactory: (diagrams: DiagramService, drawer: Drawer, limits: Limits, rooms: Rooms, versions: Versions) => new ChangeDiagramUseCase(diagrams, drawer, limits, rooms, versions),
      inject: [DiagramService, Drawer, Limits, Rooms, Versions],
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
  private timer?: NodeJS.Timeout
  constructor(diagrams: DiagramService, @Inject(DATABASE) db: Database, drawer: Drawer) {
    this.diagrams = diagrams
    this.db = db
    this.drawer = drawer
  }

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.clean(), HOUR)
    return this.clean()
  }
  async onApplicationShutdown() {
    clearInterval(this.timer)
    await this.drawer.close()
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
