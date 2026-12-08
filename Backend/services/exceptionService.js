const materialSynonyms = {
  flooring_vitrified_tile: ['vitrified tile', 'vitrified tiles', 'flooring', 'tiles', 'tile', 'floor'],
  wall_paint_emulsion: ['wall paint', 'emulsion', 'painting', 'paint'],
  cement_plaster: ['cement plaster', 'plastering', 'plaster'],
  brickwork: ['brickwork', 'brick work', 'masonry', 'bricks', 'brick'],
  concrete_rcc: ['concrete rcc', 'concrete', 'rcc'],
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function findMatchingMaterials(clause, validSet) {
  const matched = []
  for (const [materialName, synonyms] of Object.entries(materialSynonyms)) {
    if (!validSet.has(materialName)) continue
    for (const synonym of synonyms) {
      const pattern = new RegExp(`\\b${escapeRegex(synonym)}\\b`, 'i')
      if (pattern.test(clause)) {
        matched.push(materialName)
        break
      }
    }
  }
  return matched
}

export function sanitizeExceptionActions(actions, validMaterialNames) {
  const validSet = new Set(validMaterialNames)
  const excluded = new Set()
  const multipliers = new Map()

  if (!Array.isArray(actions)) {
    return { excluded, multipliers }
  }

  for (const item of actions) {
    if (!item || typeof item !== 'object') continue
    const materialName = typeof item.materialName === 'string' ? item.materialName.trim() : ''
    if (!validSet.has(materialName)) continue

    if (item.action === 'exclude') {
      excluded.add(materialName)
      multipliers.delete(materialName)
      continue
    }

    if (item.action === 'scale' && !excluded.has(materialName)) {
      const multiplier = Number(item.multiplier)
      if (Number.isFinite(multiplier) && multiplier >= 0) {
        multipliers.set(materialName, Math.round(multiplier * 1000) / 1000)
      }
    }
  }

  return { excluded, multipliers }
}

export function parseExceptionKeywords(exceptionText, validMaterialNames) {
  if (typeof exceptionText !== 'string' || !exceptionText.trim()) {
    return { excluded: new Set(), multipliers: new Map() }
  }

  const validSet = new Set(validMaterialNames)
  const clauses = exceptionText
    .toLowerCase()
    .split(/[,;.\n]+|\band\b/i)
    .map((part) => part.trim())
    .filter(Boolean)

  const rawActions = []

  for (const clause of clauses) {
    const materials = findMatchingMaterials(clause, validSet)
    if (materials.length === 0) continue

    const isExclude = /\b(no|skip|without|exclude|excluded|omit|remove|none)\b/i.test(clause)
    if (isExclude) {
      for (const materialName of materials) {
        rawActions.push({ action: 'exclude', materialName })
      }
      continue
    }

    const extraPercent = clause.match(/(?:extra|more|add|plus|increase(?:\s+by)?)\s*(\d+(?:\.\d+)?)\s*%|(\d+(?:\.\d+)?)\s*%\s*(?:extra|more|wastage|cutting)/i)
    if (extraPercent) {
      const pct = Number(extraPercent[1] || extraPercent[2])
      if (Number.isFinite(pct) && pct >= 0) {
        const multiplier = 1 + (pct / 100)
        for (const materialName of materials) {
          rawActions.push({ action: 'scale', materialName, multiplier })
        }
        continue
      }
    }

    const lessPercent = clause.match(/(?:reduce(?:\s+by)?|less|minus)\s*(\d+(?:\.\d+)?)\s*%|(\d+(?:\.\d+)?)\s*%\s*(?:less|fewer)/i)
    if (lessPercent) {
      const pct = Number(lessPercent[1] || lessPercent[2])
      if (Number.isFinite(pct) && pct >= 0) {
        const multiplier = Math.max(0, 1 - (pct / 100))
        for (const materialName of materials) {
          rawActions.push({ action: 'scale', materialName, multiplier })
        }
        continue
      }
    }

    const timesMatch = clause.match(/(\d+(?:\.\d+)?)\s*(?:x|times)\b/i)
    if (timesMatch) {
      const multiplier = Number(timesMatch[1])
      if (Number.isFinite(multiplier) && multiplier >= 0) {
        for (const materialName of materials) {
          rawActions.push({ action: 'scale', materialName, multiplier })
        }
      }
    }
  }

  return sanitizeExceptionActions(rawActions, validMaterialNames)
}

export async function resolveRoomException(room, validMaterialNames, aiParser) {
  const text = typeof room.exceptionText === 'string' ? room.exceptionText.trim() : ''
  if (!text) {
    return { excluded: new Set(), multipliers: new Map(), note: '' }
  }

  let parsed = null
  let usedFallback = false

  if (typeof aiParser === 'function') {
    try {
      const aiActions = await aiParser(text, validMaterialNames)
      parsed = sanitizeExceptionActions(aiActions, validMaterialNames)
    } catch {
      usedFallback = true
    }
  } else {
    usedFallback = true
  }

  if (!parsed) {
    parsed = parseExceptionKeywords(text, validMaterialNames)
  }

  const excludedList = [...parsed.excluded]
  const scaledList = [...parsed.multipliers.entries()].map(([name, mult]) => `${name} x${mult}`)

  if (excludedList.length === 0 && scaledList.length === 0) {
    return {
      excluded: new Set(),
      multipliers: new Map(),
      note: usedFallback
        ? 'No change applied: exception could not be parsed automatically.'
        : 'No change applied from room exception text.',
    }
  }

  const parts = []
  if (excludedList.length > 0) parts.push(`excluded ${excludedList.join(', ')}`)
  if (scaledList.length > 0) parts.push(`scaled ${scaledList.join(', ')}`)
  const prefix = usedFallback ? 'Fallback parser applied: ' : 'Applied: '

  return {
    excluded: parsed.excluded,
    multipliers: parsed.multipliers,
    note: `${prefix}${parts.join('; ')}.`,
  }
}
