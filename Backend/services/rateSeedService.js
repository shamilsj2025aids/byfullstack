import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import Rate from '../models/Rate.js'

const seedPath = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'seed', 'rates.json')

export async function ensureRatesSeeded() {
  const count = await Rate.countDocuments()
  const rates = JSON.parse(readFileSync(seedPath, 'utf8'))

  if (count === 0) {
    await Rate.insertMany(rates)
    return true
  }

  const placeholderCount = await Rate.countDocuments({ sourceLabel: 'PLACEHOLDER - not real PWD SOR' })
  if (placeholderCount > 0) {
    for (const row of rates) {
      await Rate.findOneAndUpdate(
        {
          materialName: row.materialName,
          unit: row.unit,
          grade: row.grade,
          location: row.location,
        },
        {
          $set: {
            ratePerUnit: row.ratePerUnit,
            sourceLabel: row.sourceLabel,
          },
        },
        { upsert: true },
      )
    }
    return true
  }

  return false
}
