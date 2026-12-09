import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import Rate from '../models/Rate.js'

const seedPath = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'seed', 'rates.json')

export async function ensureRatesSeeded() {
  const count = await Rate.countDocuments()
  if (count > 0) return false
  const rates = JSON.parse(readFileSync(seedPath, 'utf8'))
  await Rate.insertMany(rates)
  return true
}
