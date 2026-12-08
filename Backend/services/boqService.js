import { getCorrectionFactor } from './correctionService.js'
import { resolveRoomException } from './exceptionService.js'
import { calculateRoomQuantities } from './quantityEngine.js'

function roundTwo(value) {
  return Math.round(value * 100) / 100
}

function buildRateLookup(rates, location) {
  const map = new Map()
  for (const rate of rates) {
    if (rate.location !== location) continue
    const key = `${rate.materialName}::${rate.unit}::${rate.grade}`
    map.set(key, rate)
  }
  return map
}

export async function computeJobBoq({ job, rates, exceptionAiParser }) {
  const location = job.location || 'Tamil Nadu'
  const rateLookup = buildRateLookup(rates, location)
  const overrideMap = new Map(
    (job.materialOverrides || []).map((item) => [item.materialName, item.grade]),
  )

  const notes = [
    'This BOQ is an automated preliminary estimate and requires review and sign-off from a qualified civil engineer before procurement or construction.',
    'Brickwork and concrete_rcc currently share one wall-volume formula (a known simplification).',
  ]

  let usedPlaceholderRates = false
  let usedDefaultCeilingOrWall = false
  const skippedMaterials = new Set()
  const fallbackGrades = new Set()
  const computedRooms = []
  let grandTotal = 0

  for (const room of job.rooms) {
    const plainRoom = typeof room.toObject === 'function' ? room.toObject() : { ...room }
    if (plainRoom.ceilingHeightIsDefault || plainRoom.wallThicknessIsDefault) {
      usedDefaultCeilingOrWall = true
    }

    const theoreticalLines = calculateRoomQuantities(plainRoom)
    const validMaterialNames = theoreticalLines.map((line) => line.materialName)
    const { excluded, multipliers, note } = await resolveRoomException(
      plainRoom,
      validMaterialNames,
      exceptionAiParser,
    )

    const materialLines = []
    let roomTotalCost = 0

    for (const line of theoreticalLines) {
      if (excluded.has(line.materialName)) continue

      const requestedGrade = overrideMap.get(line.materialName) || 'standard'
      let selectedGrade = requestedGrade
      let rateRow = rateLookup.get(`${line.materialName}::${line.unit}::${selectedGrade}`)

      if (!rateRow && selectedGrade !== 'standard') {
        rateRow = rateLookup.get(`${line.materialName}::${line.unit}::standard`)
        if (rateRow) {
          fallbackGrades.add(`${line.materialName} (${requestedGrade} -> standard)`)
          selectedGrade = 'standard'
        }
      }

      if (!rateRow) {
        skippedMaterials.add(`${line.materialName} (${line.unit})`)
        continue
      }

      if (/placeholder|provisional/i.test(rateRow.sourceLabel || '')) {
        usedPlaceholderRates = true
      }

      const { correctionFactor, correctionConfidence } = getCorrectionFactor(line)
      const exceptionMultiplier = multipliers.has(line.materialName)
        ? multipliers.get(line.materialName)
        : 1
      const quantity = roundTwo(line.theoreticalQuantity * correctionFactor * exceptionMultiplier)
      const totalCost = roundTwo(quantity * rateRow.ratePerUnit)
      roomTotalCost = roundTwo(roomTotalCost + totalCost)

      materialLines.push({
        materialName: line.materialName,
        unit: line.unit,
        theoreticalQuantity: line.theoreticalQuantity,
        correctionFactor,
        correctionConfidence,
        exceptionMultiplier,
        quantity,
        grade: selectedGrade,
        ratePerUnit: rateRow.ratePerUnit,
        totalCost,
      })
    }

    grandTotal = roundTwo(grandTotal + roomTotalCost)
    computedRooms.push({
      ...plainRoom,
      exceptionNote: note,
      materials: materialLines,
      roomTotalCost,
    })
  }

  if (usedPlaceholderRates) {
    notes.unshift('Provisional rates used: rates are PLACEHOLDER values and not official PWD SOR figures.')
  }
  if (usedDefaultCeilingOrWall) {
    notes.push('One or more rooms use default ceiling height (10 ft) or wall thickness (0.75 ft). Verify site dimensions before ordering.')
  }
  if (fallbackGrades.size > 0) {
    notes.push(`Requested grade unavailable for ${[...fallbackGrades].join(', ')}; standard grade applied.`)
  }
  if (skippedMaterials.size > 0) {
    notes.push(`Skipped materials with no rate for ${location}: ${[...skippedMaterials].join(', ')}.`)
  }
  if (job.budgetCap !== null && job.budgetCap !== undefined && grandTotal > job.budgetCap) {
    notes.push(`Estimated total (INR ${grandTotal.toLocaleString('en-IN')}) exceeds the budget cap (INR ${job.budgetCap.toLocaleString('en-IN')}).`)
  }

  return {
    rooms: computedRooms,
    totalCost: grandTotal,
    notes,
    calculatedAt: new Date(),
  }
}

function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value)
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

export function buildBoqCsv(job) {
  const rows = [
    [
      'Room Name',
      'Room Type',
      'Area (sqft)',
      'Material',
      'Theoretical Qty',
      'Correction Factor',
      'Confidence',
      'Exception Multiplier',
      'Final Qty',
      'Unit',
      'Grade',
      'Rate (INR)',
      'Cost (INR)',
    ],
  ]

  for (const room of job.rooms || []) {
    for (const line of room.materials || []) {
      rows.push([
        room.roomName,
        room.roomType,
        room.areaSqft,
        line.materialName,
        line.theoreticalQuantity,
        line.correctionFactor,
        line.correctionConfidence,
        line.exceptionMultiplier ?? 1,
        line.quantity,
        line.unit,
        line.grade,
        line.ratePerUnit,
        line.totalCost,
      ])
    }
    rows.push([
      `${room.roomName} Subtotal`,
      room.roomType,
      room.areaSqft,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      room.roomTotalCost,
    ])
  }

  rows.push(['Grand Total', '', '', '', '', '', '', '', '', '', '', '', job.totalCost])

  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
}
