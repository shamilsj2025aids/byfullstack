import assert from 'node:assert/strict'
import test from 'node:test'
import { computeMinimumPossibleCost, validateConstraints } from '../services/budgetService.js'
import { parseChatKeywords, parseIndianBudget } from '../services/chatService.js'
import { getCorrectionFactor } from '../services/correctionService.js'
import { parseExceptionKeywords, sanitizeExceptionActions } from '../services/exceptionService.js'
import { assertJobTransition, canTransitionJob } from '../services/jobStateService.js'
import { calculateRoomQuantities, getMaterialsForRoomType } from '../services/quantityEngine.js'
import { classifyRoom } from '../services/roomClassifier.js'
import { buildTabTitle, sanitizeSheetText } from '../services/sheetService.js'
import { buildBoqExcel, buildBoqPdf } from '../services/exportService.js'

test('quantity engine computes exact hand-verified quantities for a standard bedroom', () => {
  const result = calculateRoomQuantities({
    roomType: 'bedroom',
    lengthFt: 12,
    widthFt: 10,
    areaSqft: 120,
    ceilingHeightFt: 10,
    wallThicknessFt: 0.75,
    doorCount: 1,
    windowCount: 2,
  })

  const byName = Object.fromEntries(result.map((line) => [line.materialName, line]))
  assert.equal(result.length, 5)
  assert.equal(byName.flooring_vitrified_tile.theoreticalQuantity, 120)
  assert.equal(byName.wall_paint_emulsion.theoreticalQuantity, 395)
  assert.equal(byName.cement_plaster.theoreticalQuantity, 395)
  assert.equal(byName.brickwork.theoreticalQuantity, 330)
  assert.equal(byName.concrete_rcc.theoreticalQuantity, 330)
})

test('quantity engine clamps net wall area to zero when openings exceed wall area', () => {
  const result = calculateRoomQuantities({
    roomType: 'bedroom',
    lengthFt: 2,
    widthFt: 2,
    areaSqft: 4,
    ceilingHeightFt: 4,
    wallThicknessFt: 0.5,
    doorCount: 3,
    windowCount: 2,
  })

  const byName = Object.fromEntries(result.map((line) => [line.materialName, line]))
  assert.equal(byName.wall_paint_emulsion.theoreticalQuantity, 0)
  assert.equal(byName.cement_plaster.theoreticalQuantity, 0)
  assert.equal(byName.brickwork.theoreticalQuantity, 16)
})

test('quantity engine excludes configured materials by room type and gives unknown rooms the full set', () => {
  const bathroomNames = getMaterialsForRoomType('bathroom').map((m) => m.materialName)
  assert.equal(bathroomNames.includes('wall_paint_emulsion'), false)
  assert.equal(bathroomNames.includes('cement_plaster'), true)

  const balconyNames = getMaterialsForRoomType('balcony').map((m) => m.materialName)
  assert.equal(balconyNames.includes('wall_paint_emulsion'), false)
  assert.equal(balconyNames.includes('cement_plaster'), false)
  assert.equal(balconyNames.length, 3)

  const unknownNames = getMaterialsForRoomType('unrecognized_space').map((m) => m.materialName)
  assert.equal(unknownNames.length, 5)
})

test('room classifier uses word boundaries and handles hall vs hallway and washroom vs wash', () => {
  assert.equal(classifyRoom('Main Hall'), 'living_room')
  assert.equal(classifyRoom('Hallway'), 'corridor')
  assert.equal(classifyRoom('Master Washroom'), 'bathroom')
  assert.equal(classifyRoom('Wash'), 'other')
  assert.equal(classifyRoom('Wash Area'), 'utility')
  assert.equal(classifyRoom('Pooja Room'), 'pooja_room')
  assert.equal(classifyRoom('Mystery Space'), 'other')
})

test('job state machine enforces allowed transitions and throws 409 on out-of-order moves', () => {
  assert.equal(canTransitionJob('created', 'rooms_manual'), true)
  assert.equal(canTransitionJob('created', 'rooms_detected'), true)
  assert.equal(canTransitionJob('rooms_detected', 'rooms_confirmed'), true)
  assert.equal(canTransitionJob('rooms_confirmed', 'constraints_set'), true)
  assert.equal(canTransitionJob('constraints_set', 'calculated'), true)
  assert.equal(canTransitionJob('calculated', 'exported'), true)
  assert.equal(canTransitionJob('calculated', 'rooms_confirmed'), true)

  assert.throws(() => assertJobTransition('created', 'calculated'), { status: 409 })
  assert.throws(() => assertJobTransition('rooms_detected', 'calculated'), { status: 409 })
  assert.throws(() => assertJobTransition('rooms_confirmed', 'exported'), { status: 409 })
})

test('correction seam returns fallback factor of 1', () => {
  assert.deepEqual(getCorrectionFactor(), {
    correctionFactor: 1,
    correctionConfidence: 'fallback',
  })
})

test('budget service computes minimum possible cost and warns on low budget or missing grade', () => {
  const rooms = [
    {
      roomId: 'r1',
      roomName: 'Balcony',
      roomType: 'balcony',
      lengthFt: 10,
      widthFt: 5,
      areaSqft: 50,
      ceilingHeightFt: 10,
      wallThicknessFt: 0.5,
      doorCount: 1,
      windowCount: 0,
    },
  ]
  const rates = [
    { materialName: 'flooring_vitrified_tile', unit: 'sqft', grade: 'economy', ratePerUnit: 80, location: 'Tamil Nadu' },
    { materialName: 'flooring_vitrified_tile', unit: 'sqft', grade: 'standard', ratePerUnit: 120, location: 'Tamil Nadu' },
    { materialName: 'brickwork', unit: 'cft', grade: 'economy', ratePerUnit: 100, location: 'Tamil Nadu' },
    { materialName: 'concrete_rcc', unit: 'cft', grade: 'economy', ratePerUnit: 200, location: 'Tamil Nadu' },
  ]

  const { minimumCost } = computeMinimumPossibleCost(rooms, rates, 'Tamil Nadu')
  assert.equal(minimumCost, 50 * 80 + 150 * 100 + 150 * 200)

  const check = validateConstraints({
    rooms,
    rates,
    location: 'Tamil Nadu',
    budgetCap: 10000,
    materialOverrides: [{ materialName: 'flooring_vitrified_tile', grade: 'luxury' }],
  })
  assert.equal(check.normalizedOverrides[0].grade, 'standard')
  assert.equal(check.warnings.length, 2)
})

test('exception sanitizer drops unknown materials and lets exclusion beat scaling', () => {
  const valid = ['flooring_vitrified_tile', 'cement_plaster']
  const result = sanitizeExceptionActions([
    { action: 'scale', materialName: 'cement_plaster', multiplier: 1.5 },
    { action: 'exclude', materialName: 'cement_plaster' },
    { action: 'scale', materialName: 'flooring_vitrified_tile', multiplier: 1.2 },
    { action: 'scale', materialName: 'gold_marble', multiplier: 2 },
    { action: 'scale', materialName: 'flooring_vitrified_tile', multiplier: -1 },
  ], valid)

  assert.equal(result.excluded.has('cement_plaster'), true)
  assert.equal(result.multipliers.has('cement_plaster'), false)
  assert.equal(result.multipliers.get('flooring_vitrified_tile'), 1.2)
  assert.equal(result.multipliers.has('gold_marble'), false)
})

test('exception keyword fallback parses exclusions and extra percentages', () => {
  const valid = ['flooring_vitrified_tile', 'cement_plaster', 'wall_paint_emulsion']
  const parsed = parseExceptionKeywords('no plaster here and extra 20% tiles for cutting', valid)
  assert.equal(parsed.excluded.has('cement_plaster'), true)
  assert.equal(parsed.multipliers.get('flooring_vitrified_tile'), 1.2)
})

test('chat budget parser handles Indian units and keyword fallback classifies intents', () => {
  assert.equal(parseIndianBudget('Set budget to 5 lakh'), 500000)
  assert.equal(parseIndianBudget('Cap at 1.2 crore'), 12000000)
  assert.equal(parseIndianBudget('Keep it under 750000'), 750000)

  const adjust = parseChatKeywords('Change budget to 8 lakh and use premium tiles', { totalCost: 600000, rooms: [] })
  assert.equal(adjust.intent, 'adjust_constraints')
  assert.equal(adjust.budgetCap, 800000)
  assert.equal(adjust.materialOverrides[0].materialName, 'flooring_vitrified_tile')
  assert.equal(adjust.materialOverrides[0].grade, 'premium')

  const modify = parseChatKeywords('Add a new bedroom 12 by 10', { totalCost: 600000, rooms: [] })
  assert.equal(modify.intent, 'modify_rooms')
})

test('sheet text sanitizer neutralizes formula prefixes and tab title strips forbidden chars', () => {
  assert.equal(sanitizeSheetText('=SUM(A1:A5)'), "'=SUM(A1:A5)")
  assert.equal(sanitizeSheetText('+100'), "'+100")
  assert.equal(sanitizeSheetText('-50'), "'-50")
  assert.equal(sanitizeSheetText('@cmd'), "'@cmd")
  assert.equal(sanitizeSheetText('Bedroom 1'), 'Bedroom 1')
  assert.equal(sanitizeSheetText(42), 42)

  const title = buildTabTitle('Villa [Phase 1]: A/B*?', '507f1f77bcf86cd799439011')
  assert.equal(/[[\]*?:/\\]/.test(title), false)
  assert.equal(title.endsWith('-439011'), true)
})

test('export service generates valid xlsx zip and pdf buffers', () => {
  const sampleJob = {
    projectName: 'Chennai Home',
    location: 'Tamil Nadu',
    calculatedAt: new Date('2026-12-09T10:00:00Z'),
    totalCost: 25000,
    notes: ['Preliminary estimate.'],
    rooms: [
      {
        roomName: 'Living Room',
        roomType: 'living_room',
        lengthFt: 12,
        widthFt: 10,
        areaSqft: 120,
        roomTotalCost: 25000,
        materials: [
          {
            materialName: 'flooring_vitrified_tile',
            unit: 'sqft',
            theoreticalQuantity: 120,
            correctionFactor: 1,
            correctionConfidence: 'fallback',
            quantity: 120,
            grade: 'standard',
            ratePerUnit: 90,
            totalCost: 10800,
          },
        ],
      },
    ],
  }

  const xlsx = buildBoqExcel(sampleJob)
  assert.equal(xlsx[0], 0x50)
  assert.equal(xlsx[1], 0x4b)

  const pdf = buildBoqPdf(sampleJob)
  assert.equal(pdf.subarray(0, 8).toString('utf8'), '%PDF-1.4')
  assert.equal(pdf.toString('utf8').includes('Chennai Home'), true)
})
