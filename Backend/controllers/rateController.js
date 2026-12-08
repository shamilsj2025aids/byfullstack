import Rate from '../models/Rate.js'
import { fetchRatesFromSheet } from '../services/sheetService.js'

export async function listRates(req, res) {
  const filter = {}
  if (typeof req.query.location === 'string' && req.query.location.trim()) {
    filter.location = req.query.location.trim()
  }
  const rates = await Rate.find(filter).sort({ location: 1, materialName: 1, grade: 1 }).lean()
  res.json({ data: rates })
}

export async function syncRates(req, res) {
  const rows = await fetchRatesFromSheet()
  let updatedCount = 0

  for (const row of rows) {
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
      { upsert: true, new: true },
    )
    updatedCount += 1
  }

  const rates = await Rate.find().sort({ location: 1, materialName: 1, grade: 1 }).lean()
  res.json({ data: { syncedCount: updatedCount, rates } })
}
