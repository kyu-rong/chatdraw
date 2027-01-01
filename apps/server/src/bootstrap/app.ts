import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { limitRequests } from '../modules/api/diagram/limit-requests.ts'
import { Limits } from '../modules/api/diagram/limits.ts'
import { DiagramModule } from './diagram.module.ts'

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(DiagramModule)
  // How many proxies stand in front, such as 1 behind a load balancer. If it is too high, anyone can claim any address.
  app.set('trust proxy', Number(process.env['TRUSTED_PROXIES'] ?? 0))
  // Before anything is read, because that takes time too.
  app.use(limitRequests(app.get(Limits)))
  app.useBodyParser('json', { limit: '1mb' })
  app.disable('x-powered-by')
  app.enableShutdownHooks()
  return app
}
