import { createApp } from './bootstrap/app.ts'

const app = await createApp()
await app.listen(Number(process.env['PORT'] ?? 8080))
