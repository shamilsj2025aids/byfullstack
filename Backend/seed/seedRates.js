import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import mongoose from 'mongoose'
import { connectDatabase } from '../config/database.js'
import Rate from '../models/Rate.js'

const seedDir = dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: resolve(seedDir, '..', '.env') })

async function runSeed() {
  await connectDatabase()
  const existingCount = await Rate.countDocuments()
  if (existingCount > 0) {
    await mongoose.disconnect()
    return
  }

  const raw = readFileSync(resolve(seedDir, 'rates.json'), 'utf8')
  const rates = JSON.parse(raw)
  await Rate.insertMany(rates)
  await mongoose.disconnect()
}

try {
  await runSeed()
} catch (error) {
  console.error('Unable to seed rates:', error.message)
  process.exitCode = 1
}
