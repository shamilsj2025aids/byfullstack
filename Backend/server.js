import dotenv from 'dotenv'
import { createServer } from 'node:http'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), '.env') })
const { default: app } = await import('./app.js')
const { connectDatabase } = await import('./config/database.js')
const { ensureRatesSeeded } = await import('./services/rateSeedService.js')

const port = Number(process.env.PORT) || 5000
const authSecret = process.env.AUTH_JWT_SECRET

if (!authSecret || Buffer.byteLength(authSecret) < 32) {
  throw new Error('AUTH_JWT_SECRET must contain at least 32 bytes before starting the API.')
}

const httpServer = createServer(app)

try {
  await connectDatabase()
  await ensureRatesSeeded()
  httpServer.listen(port)
} catch (error) {
  console.error('Unable to connect to MongoDB:', error.message)
  process.exitCode = 1
}
