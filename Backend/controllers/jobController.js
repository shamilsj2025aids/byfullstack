import crypto from 'node:crypto'
import Job from '../models/Job.js'
import Rate from '../models/Rate.js'
import { readObjectBody, requireStringFields, validateId } from '../middleware/request.js'
import { buildBoqCsv, computeJobBoq } from '../services/boqService.js'
import { buildBoqExcel, buildBoqPdf } from '../services/exportService.js'
import { validateConstraints } from '../services/budgetService.js'
import { parseChatMessage } from '../services/chatService.js'
import {
  detectRoomsFromPlan,
  isGeminiConfigured,
  parseChatWithAi,
  parseExceptionWithAi,
} from '../services/geminiService.js'
import { assertJobTransition } from '../services/jobStateService.js'
import { getRoomDefaults } from '../services/quantityEngine.js'
import { classifyRoom } from '../services/roomClassifier.js'
import { syncJobToSheetSafe } from '../services/sheetService.js'

const allowedRoomTypes = new Set([
  'bedroom',
  'kitchen',
  'bathroom',
  'living_room',
  'utility',
  'pooja_room',
  'store_room',
  'balcony',
  'corridor',
  'other',
])

function httpError(message, status) {
  const error = new Error(message)
  error.status = status
  return error
}

function roundTwo(value) {
  return Math.round(value * 100) / 100
}

async function findOwnedJob(jobId, userId) {
  validateId(jobId)
  const job = await Job.findOne({ _id: jobId, user: userId })
  if (!job) {
    throw httpError('Plan not found.', 404)
  }
  return job
}

function normalizeRoomInput(raw, source, isConfirm) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw httpError('Each room must be an object.', 400)
  }

  const defaults = getRoomDefaults()
  const roomName = typeof raw.roomName === 'string' ? raw.roomName.trim() : ''
  if (!roomName || roomName.length > 100) {
    throw httpError('Each room needs a name between 1 and 100 characters.', 400)
  }

  const lengthFt = Number(raw.lengthFt)
  const widthFt = Number(raw.widthFt)
  if (!Number.isFinite(lengthFt) || lengthFt <= 0 || !Number.isFinite(widthFt) || widthFt <= 0) {
    throw httpError(`Room "${roomName}" must have positive length and width.`, 400)
  }

  const hasCeiling = raw.ceilingHeightFt !== undefined && raw.ceilingHeightFt !== null && raw.ceilingHeightFt !== ''
  const ceilingHeightFt = hasCeiling ? Number(raw.ceilingHeightFt) : defaults.ceilingHeightFt
  if (!Number.isFinite(ceilingHeightFt) || ceilingHeightFt <= 0) {
    throw httpError(`Room "${roomName}" must have a positive ceiling height.`, 400)
  }

  const hasWall = raw.wallThicknessFt !== undefined && raw.wallThicknessFt !== null && raw.wallThicknessFt !== ''
  const wallThicknessFt = hasWall ? Number(raw.wallThicknessFt) : defaults.wallThicknessFt
  if (!Number.isFinite(wallThicknessFt) || wallThicknessFt <= 0) {
    throw httpError(`Room "${roomName}" must have a positive wall thickness.`, 400)
  }

  const doorCount = raw.doorCount === undefined || raw.doorCount === '' ? 1 : Number(raw.doorCount)
  const windowCount = raw.windowCount === undefined || raw.windowCount === '' ? 1 : Number(raw.windowCount)
  if (!Number.isFinite(doorCount) || doorCount < 0 || !Number.isFinite(windowCount) || windowCount < 0) {
    throw httpError(`Room "${roomName}" door and window counts cannot be negative.`, 400)
  }

  const areaSqft = roundTwo(lengthFt * widthFt)
  const aspectRatio = roundTwo(Math.max(lengthFt, widthFt) / Math.min(lengthFt, widthFt))
  const requestedType = typeof raw.roomType === 'string' ? raw.roomType.trim() : ''
  const roomType = isConfirm && allowedRoomTypes.has(requestedType)
    ? requestedType
    : classifyRoom(roomName, { areaSqft, aspectRatio, doorCount, windowCount })

  const ceilingHeightIsDefault = source === 'vision'
    ? !isConfirm || Boolean(raw.ceilingHeightIsDefault && ceilingHeightFt === defaults.ceilingHeightFt)
    : !hasCeiling || Boolean(raw.ceilingHeightIsDefault && ceilingHeightFt === defaults.ceilingHeightFt)

  const wallThicknessIsDefault = source === 'vision'
    ? !isConfirm || Boolean(raw.wallThicknessIsDefault && wallThicknessFt === defaults.wallThicknessFt)
    : !hasWall || Boolean(raw.wallThicknessIsDefault && wallThicknessFt === defaults.wallThicknessFt)

  return {
    roomId: typeof raw.roomId === 'string' && raw.roomId.trim()
      ? raw.roomId.trim()
      : crypto.randomUUID(),
    roomName,
    roomNameRaw: typeof raw.roomNameRaw === 'string' && raw.roomNameRaw.trim()
      ? raw.roomNameRaw.trim()
      : roomName,
    roomType,
    lengthFt: roundTwo(lengthFt),
    widthFt: roundTwo(widthFt),
    areaSqft,
    ceilingHeightFt: roundTwo(ceilingHeightFt),
    wallThicknessFt: roundTwo(wallThicknessFt),
    ceilingHeightIsDefault,
    wallThicknessIsDefault,
    floorType: typeof raw.floorType === 'string' && raw.floorType.trim()
      ? raw.floorType.trim().slice(0, 60)
      : 'vitrified_tile',
    doorCount: Math.round(doorCount),
    windowCount: Math.round(windowCount),
    source: raw.source === 'vision' ? 'vision' : source,
    confirmed: isConfirm,
    exceptionText: typeof raw.exceptionText === 'string' ? raw.exceptionText.trim().slice(0, 300) : '',
    exceptionNote: '',
    materials: [],
    roomTotalCost: 0,
  }
}

function formatBoqResponse(job) {
  return {
    id: String(job._id),
    projectName: job.projectName,
    location: job.location,
    status: job.status,
    budgetCap: job.budgetCap,
    materialOverrides: job.materialOverrides,
    rooms: job.rooms,
    totalCost: job.totalCost,
    notes: job.notes,
    sheetUrl: job.sheetUrl,
    sheetStatus: job.sheetStatus,
    sheetError: job.sheetError,
    calculatedAt: job.calculatedAt,
  }
}

export async function listJobs(req, res) {
  const jobs = await Job.find({ user: req.user._id }).sort({ createdAt: -1 }).lean()
  res.json({ data: jobs })
}

export async function createJob(req, res) {
  const data = readObjectBody(req.body, ['projectName', 'location'], ['projectName'])
  requireStringFields(data, ['projectName', 'location'])

  if (data.projectName.length < 2 || data.projectName.length > 120) {
    throw httpError('Project name must be between 2 and 120 characters.', 400)
  }

  const location = data.location || 'Tamil Nadu'
  const job = await Job.create({
    user: req.user._id,
    projectName: data.projectName,
    location,
    status: 'created',
  })

  res.status(201).json({ data: job })
}

export async function getJob(req, res) {
  const job = await findOwnedJob(req.params.id, req.user._id)
  res.json({ data: job })
}

export async function deleteJob(req, res) {
  validateId(req.params.id)
  const deleted = await Job.findOneAndDelete({ _id: req.params.id, user: req.user._id })
  if (!deleted) {
    throw httpError('Plan not found.', 404)
  }
  res.status(204).end()
}

export async function detectRooms(req, res) {
  const job = await findOwnedJob(req.params.id, req.user._id)
  assertJobTransition(job.status, 'rooms_detected')

  if (!req.file || !req.file.buffer) {
    throw httpError('Upload a floor plan file in the plan field.', 400)
  }

  const rawRooms = await detectRoomsFromPlan({
    buffer: req.file.buffer,
    mimeType: req.file.mimetype,
  })

  const validRooms = []
  for (const item of rawRooms) {
    if (!item || typeof item !== 'object') continue
    const lengthFt = Number(item.lengthFt)
    const widthFt = Number(item.widthFt)
    const roomName = typeof item.roomName === 'string' ? item.roomName.trim() : ''
    if (!roomName || !Number.isFinite(lengthFt) || lengthFt <= 0 || !Number.isFinite(widthFt) || widthFt <= 0) {
      continue
    }
    validRooms.push(normalizeRoomInput({
      roomName,
      lengthFt,
      widthFt,
      floorType: item.floorType,
      doorCount: item.doorCount,
      windowCount: item.windowCount,
    }, 'vision', false))
  }

  if (validRooms.length === 0) {
    throw httpError('No rooms with valid positive dimensions were detected from this plan. Try a clearer image or enter rooms manually.', 422)
  }

  job.rooms = validRooms
  job.status = 'rooms_detected'
  await job.save()

  res.json({ data: job })
}

export async function setManualRooms(req, res) {
  const job = await findOwnedJob(req.params.id, req.user._id)
  assertJobTransition(job.status, 'rooms_manual')

  const data = readObjectBody(req.body, ['rooms'], ['rooms'])
  if (!Array.isArray(data.rooms) || data.rooms.length === 0) {
    throw httpError('Provide at least one room.', 400)
  }

  const normalizedRooms = data.rooms.map((room) => normalizeRoomInput(room, 'manual', false))
  job.rooms = normalizedRooms
  job.status = 'rooms_manual'
  await job.save()

  res.json({ data: job })
}

export async function confirmRooms(req, res) {
  const job = await findOwnedJob(req.params.id, req.user._id)
  assertJobTransition(job.status, 'rooms_confirmed')

  const data = readObjectBody(req.body, ['rooms'], ['rooms'])
  if (!Array.isArray(data.rooms) || data.rooms.length === 0) {
    throw httpError('Provide at least one room to confirm.', 400)
  }

  const normalizedRooms = data.rooms.map((room) => normalizeRoomInput(
    room,
    room?.source === 'vision' ? 'vision' : 'manual',
    true,
  ))

  job.rooms = normalizedRooms
  job.status = 'rooms_confirmed'
  await job.save()

  res.json({ data: job })
}

export async function setConstraints(req, res) {
  const job = await findOwnedJob(req.params.id, req.user._id)
  assertJobTransition(job.status, 'constraints_set')

  const data = readObjectBody(req.body, ['budgetCap', 'materialOverrides'])

  let budgetCap = null
  if (data.budgetCap !== undefined && data.budgetCap !== null && data.budgetCap !== '') {
    const parsedCap = Number(data.budgetCap)
    if (!Number.isFinite(parsedCap) || parsedCap < 0) {
      throw httpError('Budget cap must be a non-negative number.', 400)
    }
    budgetCap = Math.round(parsedCap)
  }

  if (data.materialOverrides !== undefined && !Array.isArray(data.materialOverrides)) {
    throw httpError('materialOverrides must be an array.', 400)
  }

  const rates = await Rate.find({ location: job.location }).lean()
  const result = validateConstraints({
    rooms: job.rooms,
    rates,
    location: job.location,
    budgetCap,
    materialOverrides: data.materialOverrides || [],
  })

  job.budgetCap = budgetCap
  job.materialOverrides = result.normalizedOverrides
  job.status = 'constraints_set'
  await job.save()

  res.json({
    data: {
      job,
      minimumCost: result.minimumCost,
      roomBreakdown: result.roomBreakdown,
      warnings: result.warnings,
    },
  })
}

async function runAtomicCalculation(job) {
  if (!Array.isArray(job.rooms) || job.rooms.length === 0) {
    throw httpError('Add and confirm rooms before calculating.', 409)
  }
  const hasUnconfirmed = job.rooms.some((room) => !room.confirmed)
  if (hasUnconfirmed) {
    throw httpError('All rooms must be confirmed before calculation.', 409)
  }

  const rates = await Rate.find({ location: job.location }).lean()
  const exceptionAiParser = isGeminiConfigured() ? parseExceptionWithAi : null
  const computed = await computeJobBoq({ job, rates, exceptionAiParser })

  job.rooms = computed.rooms
  job.totalCost = computed.totalCost
  job.notes = computed.notes
  job.calculatedAt = computed.calculatedAt
  job.status = 'calculated'

  const sheetOutcome = await syncJobToSheetSafe(job)
  job.sheetStatus = sheetOutcome.sheetStatus
  job.sheetUrl = sheetOutcome.sheetUrl
  job.sheetError = sheetOutcome.sheetError

  await job.save()
  return job
}

export async function calculateJob(req, res) {
  const job = await findOwnedJob(req.params.id, req.user._id)
  assertJobTransition(job.status, 'calculated')

  await runAtomicCalculation(job)
  res.json({ data: formatBoqResponse(job) })
}

export async function getBoq(req, res) {
  const job = await findOwnedJob(req.params.id, req.user._id)
  if (job.status !== 'calculated' && job.status !== 'exported') {
    throw httpError('BOQ has not been calculated yet.', 409)
  }
  res.json({ data: formatBoqResponse(job) })
}

export async function exportBoqCsv(req, res) {
  const job = await findOwnedJob(req.params.id, req.user._id)
  assertJobTransition(job.status, 'exported')

  const csv = buildBoqCsv(job)
  job.status = 'exported'
  await job.save()

  const safeName = job.projectName.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 60) || 'boq'
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}_boq.csv"`)
  res.send(csv)
}

export async function exportBoqExcel(req, res) {
  const job = await findOwnedJob(req.params.id, req.user._id)
  assertJobTransition(job.status, 'exported')

  const buffer = buildBoqExcel(job)
  job.status = 'exported'
  await job.save()

  const safeName = job.projectName.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 60) || 'boq'
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}_boq.xlsx"`)
  res.send(buffer)
}

export async function exportBoqPdf(req, res) {
  const job = await findOwnedJob(req.params.id, req.user._id)
  assertJobTransition(job.status, 'exported')

  const buffer = buildBoqPdf(job)
  job.status = 'exported'
  await job.save()

  const safeName = job.projectName.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 60) || 'boq'
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}_boq.pdf"`)
  res.send(buffer)
}

export async function syncSheet(req, res) {
  const job = await findOwnedJob(req.params.id, req.user._id)
  if (job.status !== 'calculated' && job.status !== 'exported') {
    throw httpError('Calculate the BOQ before syncing to Google Sheets.', 409)
  }

  const sheetOutcome = await syncJobToSheetSafe(job)
  job.sheetStatus = sheetOutcome.sheetStatus
  job.sheetUrl = sheetOutcome.sheetUrl
  job.sheetError = sheetOutcome.sheetError
  await job.save()

  res.json({ data: formatBoqResponse(job) })
}

export async function chatOnJob(req, res) {
  const job = await findOwnedJob(req.params.id, req.user._id)
  if (job.status !== 'calculated' && job.status !== 'exported') {
    throw httpError('Calculate the BOQ before using the chat assistant.', 409)
  }

  const data = readObjectBody(req.body, ['message'], ['message'])
  requireStringFields(data, ['message'])
  if (!data.message || data.message.length > 500) {
    throw httpError('Message must be between 1 and 500 characters.', 400)
  }

  const boqSummary = {
    projectName: job.projectName,
    location: job.location,
    budgetCap: job.budgetCap,
    totalCost: job.totalCost,
    materialOverrides: job.materialOverrides,
    rooms: job.rooms.map((room) => ({
      roomName: room.roomName,
      roomType: room.roomType,
      areaSqft: room.areaSqft,
      roomTotalCost: room.roomTotalCost,
    })),
    notes: job.notes,
  }

  const aiParser = isGeminiConfigured() ? parseChatWithAi : null
  const parsed = await parseChatMessage(data.message, boqSummary, aiParser)

  if (parsed.intent === 'modify_rooms') {
    res.json({
      data: {
        intent: 'modify_rooms',
        reply: parsed.reply,
        newCalculationRequired: true,
        boq: formatBoqResponse(job),
      },
    })
    return
  }

  if (parsed.intent === 'adjust_constraints') {
    const mergedOverrides = new Map(
      (job.materialOverrides || []).map((item) => [item.materialName, item.grade]),
    )
    for (const item of parsed.materialOverrides || []) {
      mergedOverrides.set(item.materialName, item.grade)
    }

    const nextOverrides = [...mergedOverrides.entries()].map(([materialName, grade]) => ({
      materialName,
      grade,
    }))
    const nextBudgetCap = parsed.budgetCap !== null ? parsed.budgetCap : job.budgetCap

    const rates = await Rate.find({ location: job.location }).lean()
    const validation = validateConstraints({
      rooms: job.rooms,
      rates,
      location: job.location,
      budgetCap: nextBudgetCap,
      materialOverrides: nextOverrides,
    })

    job.budgetCap = nextBudgetCap
    job.materialOverrides = validation.normalizedOverrides
    await runAtomicCalculation(job)

    res.json({
      data: {
        intent: 'adjust_constraints',
        reply: parsed.reply,
        warnings: validation.warnings,
        newCalculationRequired: false,
        boq: formatBoqResponse(job),
      },
    })
    return
  }

  res.json({
    data: {
      intent: parsed.intent,
      reply: parsed.reply,
      newCalculationRequired: false,
      boq: formatBoqResponse(job),
    },
  })
}
