import 'reflect-metadata'
import { fileURLToPath } from 'node:url'
import { HttpAdapterHost, NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { limitRequests } from '../modules/api/diagram/limit/limit-requests.ts'
import { Limits } from '../modules/api/diagram/limit/limits.ts'
import { DiagramModule } from './diagram.module.ts'
import { SayWhyFilter } from './say-why.filter.ts'

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(DiagramModule, { forceCloseConnections: true })
  // Before anything is read, because that takes time too.
  app.use(limitRequests(app.get(Limits)))
  app.useBodyParser('json', { limit: '1mb' })
  // These have a new name in every version, so browsers and CloudFront may keep them.
  app.useStaticAssets(fileURLToPath(new URL('live/assets', import.meta.url)), { prefix: '/live/assets/', immutable: true, maxAge: '1y' })
  app.useStaticAssets(fileURLToPath(new URL('live', import.meta.url)), { prefix: '/live/' })
  // The logo, where browsers and AI apps look for it by themselves
  app.useStaticAssets(fileURLToPath(new URL('live/root', import.meta.url)), { index: false, maxAge: '1d' })
  app.useGlobalFilters(new SayWhyFilter(app.get(HttpAdapterHost).httpAdapter))
  app.disable('x-powered-by')
  app.enableShutdownHooks()
  return app
}
