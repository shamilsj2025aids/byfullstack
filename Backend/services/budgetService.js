import { getCorrectionFactor } from './correctionService.js'
import { calculateRoomQuantities } from './quantityEngine.js'

function roundMoney(value) {
  return Math.round(value * 100) / 100
}

export function computeMinimumPossibleCost(rooms, rates, location) {
  const cheapestByMaterial = new Map()

  for (const rate of rates) {
    if (rate.location !== location) continue
    const key = `${rate.materialName}::${rate.unit}`
    const current = cheapestByMaterial.get(key)
    if (!current || rate.ratePerUnit < current.ratePerUnit) {
      cheapestByMaterial.set(key, rate)
    }
  }

  let minimumCost = 0
  const roomBreakdown = []

  for (const room of rooms) {
    const lines = calculateRoomQuantities(room)
    let roomMinimum = 0
    for (const line of lines) {
      const key = `${line.materialName}::${line.unit}`
      const cheapest = cheapestByMaterial.get(key)
      if (!cheapest) continue
      const { correctionFactor } = getCorrectionFactor(line)
      const quantity = line.theoreticalQuantity * correctionFactor
      roomMinimum += quantity * cheapest.ratePerUnit
    }
    roomMinimum = roundMoney(roomMinimum)
    minimumCost += roomMinimum
    roomBreakdown.push({
      roomId: room.roomId,
      roomName: room.roomName,
      minimumCost: roomMinimum,
    })
  }

  return {
    minimumCost: roundMoney(minimumCost),
    roomBreakdown,
  }
}

export function validateConstraints({ rooms, rates, location, budgetCap, materialOverrides = [] }) {
  const warnings = []
  const normalizedOverrides = []
  const locationRates = rates.filter((rate) => rate.location === location)

  for (const override of materialOverrides) {
    const materialName = typeof override?.materialName === 'string' ? override.materialName.trim() : ''
    const requestedGrade = typeof override?.grade === 'string' ? override.grade.trim().toLowerCase() : 'standard'
    if (!materialName) continue

    const matchingRate = locationRates.find(
      (rate) => rate.materialName === materialName && rate.grade === requestedGrade,
    )

    if (matchingRate) {
      normalizedOverrides.push({ materialName, grade: requestedGrade })
    } else {
      warnings.push(`No '${requestedGrade}' grade rate found for ${materialName} in ${location}; falling back to 'standard'.`)
      normalizedOverrides.push({ materialName, grade: 'standard' })
    }
  }

  const { minimumCost, roomBreakdown } = computeMinimumPossibleCost(rooms, rates, location)

  if (budgetCap !== null && budgetCap !== undefined && budgetCap < minimumCost) {
    warnings.push(
      `Budget cap of INR ${budgetCap.toLocaleString('en-IN')} is below the minimum possible cost of INR ${minimumCost.toLocaleString('en-IN')} using the cheapest available grades.`,
    )
  }

  return {
    normalizedOverrides,
    minimumCost,
    roomBreakdown,
    warnings,
  }
}
