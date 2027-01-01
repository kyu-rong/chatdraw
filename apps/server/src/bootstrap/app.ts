import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { DiagramModule } from './diagram.module.ts'

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(DiagramModule)
  app.useBodyParser('json', { limit: '1mb' })
  app.disable('x-powered-by')
  app.enableShutdownHooks()
  return app
}
