const allowedIntents = new Set([
  'adjust_constraints',
  'modify_rooms',
  'question',
  'unclear',
])

const materialKeywordMap = {
  flooring_vitrified_tile: ['tile', 'tiles', 'flooring', 'floor', 'vitrified'],
  wall_paint_emulsion: ['paint', 'painting', 'emulsion'],
  cement_plaster: ['plaster', 'plastering'],
  brickwork: ['brick', 'bricks', 'brickwork', 'masonry'],
  concrete_rcc: ['concrete', 'rcc'],
}

const allowedGrades = new Set(['economy', 'standard', 'premium'])

export function parseIndianBudget(text) {
  if (typeof text !== 'string' || !text.trim()) return null
  const normalized = text.toLowerCase().replace(/,/g, '')

  const croreMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(?:crores?|cr)\b/)
  if (croreMatch) {
    const value = Number(croreMatch[1]) * 10000000
    return Number.isFinite(value) && value >= 0 ? Math.round(value) : null
  }

  const lakhMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(?:lakhs?|lacs?)\b/)
  if (lakhMatch) {
    const value = Number(lakhMatch[1]) * 100000
    return Number.isFinite(value) && value >= 0 ? Math.round(value) : null
  }

  const thousandMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(?:k|thousand)\b/)
  if (thousandMatch) {
    const value = Number(thousandMatch[1]) * 1000
    return Number.isFinite(value) && value >= 0 ? Math.round(value) : null
  }

  const plainMatch = normalized.match(/(?:budget|cap|limit|under|below|max|inr|rs\.?|rupees?)\s*(?:of|to|is|at)?\s*(\d+(?:\.\d+)?)/)
  if (plainMatch) {
    const value = Number(plainMatch[1])
    return Number.isFinite(value) && value >= 0 ? Math.round(value) : null
  }

  return null
}

function extractMaterialOverridesFromText(text) {
  const lower = text.toLowerCase()
  const overrides = []
  const mentionedGrades = ['economy', 'standard', 'premium'].filter((grade) => new RegExp(`\\b${grade}\\b`, 'i').test(lower))
  if (mentionedGrades.length === 0) return overrides

  const matchedMaterials = []
  for (const [materialName, keywords] of Object.entries(materialKeywordMap)) {
    if (keywords.some((word) => new RegExp(`\\b${word}\\b`, 'i').test(lower))) {
      matchedMaterials.push(materialName)
    }
  }

  if (matchedMaterials.length > 0) {
    const targetGrade = mentionedGrades[0]
    for (const materialName of matchedMaterials) {
      overrides.push({ materialName, grade: targetGrade })
    }
    return overrides
  }

  if (/\b(all|everything|overall|materials?)\b/i.test(lower)) {
    const targetGrade = mentionedGrades[0]
    for (const materialName of Object.keys(materialKeywordMap)) {
      overrides.push({ materialName, grade: targetGrade })
    }
  }

  return overrides
}

export function parseChatKeywords(message, boqSummary) {
  const text = typeof message === 'string' ? message.trim() : ''
  if (!text) {
    return {
      intent: 'unclear',
      budgetCap: null,
      materialOverrides: [],
      reply: 'Please type a budget change, a material grade preference, or a question about your BOQ.',
    }
  }

  const lower = text.toLowerCase()

  if (/\b(add|remove|delete|rename|resize|change|edit)\s+(?:(?:a|an|the|new|another|one|extra)\s+)*(room|bedroom|kitchen|bathroom|balcony|hall|dimension|length|width|height|wall|door|window)/i.test(lower)) {
    return {
      intent: 'modify_rooms',
      budgetCap: null,
      materialOverrides: [],
      reply: 'Room edits require re-confirming the room list before recalculating.',
    }
  }

  const budgetCap = parseIndianBudget(text)
  const materialOverrides = extractMaterialOverridesFromText(text)

  if (budgetCap !== null || materialOverrides.length > 0) {
    return {
      intent: 'adjust_constraints',
      budgetCap,
      materialOverrides,
      reply: 'Updated your constraints and recalculated the BOQ.',
    }
  }

  if (/\b(total|cost|how much|summary|rooms?|budget|notes?|breakdown|what)\b/i.test(lower)) {
    const total = Number(boqSummary?.totalCost || 0).toLocaleString('en-IN')
    const roomCount = Array.isArray(boqSummary?.rooms) ? boqSummary.rooms.length : 0
    return {
      intent: 'question',
      budgetCap: null,
      materialOverrides: [],
      reply: `Your current BOQ covers ${roomCount} room(s) for a grand total of INR ${total}.`,
    }
  }

  return {
    intent: 'unclear',
    budgetCap: null,
    materialOverrides: [],
    reply: 'I can update your budget cap, switch material grades (economy, standard, premium), or answer questions about the current BOQ.',
  }
}

export function sanitizeChatResult(raw, fallbackMessage, boqSummary) {
  if (!raw || typeof raw !== 'object') {
    return parseChatKeywords(fallbackMessage, boqSummary)
  }

  const intent = allowedIntents.has(raw.intent) ? raw.intent : 'unclear'
  let budgetCap = null
  if (raw.budgetCap !== null && raw.budgetCap !== undefined && raw.budgetCap !== '') {
    const numeric = Number(raw.budgetCap)
    if (Number.isFinite(numeric) && numeric >= 0) {
      budgetCap = Math.round(numeric)
    }
  }
  if (budgetCap === null && intent === 'adjust_constraints') {
    budgetCap = parseIndianBudget(fallbackMessage)
  }

  const validMaterialSet = new Set(Object.keys(materialKeywordMap))
  const materialOverrides = []
  if (Array.isArray(raw.materialOverrides)) {
    for (const item of raw.materialOverrides) {
      if (!item || typeof item !== 'object') continue
      const materialName = typeof item.materialName === 'string' ? item.materialName.trim() : ''
      const grade = typeof item.grade === 'string' ? item.grade.trim().toLowerCase() : ''
      if (validMaterialSet.has(materialName) && allowedGrades.has(grade)) {
        materialOverrides.push({ materialName, grade })
      }
    }
  }

  const reply = typeof raw.reply === 'string' && raw.reply.trim()
    ? raw.reply.trim().slice(0, 600)
    : 'Processed your request.'

  return {
    intent,
    budgetCap,
    materialOverrides,
    reply,
  }
}

export async function parseChatMessage(message, boqSummary, aiParser) {
  if (typeof aiParser === 'function') {
    try {
      const aiResult = await aiParser(message, boqSummary)
      return sanitizeChatResult(aiResult, message, boqSummary)
    } catch {
      return parseChatKeywords(message, boqSummary)
    }
  }
  return parseChatKeywords(message, boqSummary)
}
