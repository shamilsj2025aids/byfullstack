import { google } from 'googleapis'

export function sanitizeSheetText(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return value
  const text = String(value)
  if (/^[=+\-@]/.test(text)) {
    return `'${text}`
  }
  return text
}

export function buildTabTitle(projectName, jobId) {
  const suffix = String(jobId || '').slice(-6) || '000000'
  const cleaned = String(projectName || 'Plan')
    .replace(/[[\]*?:/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const maxBaseLength = 100 - suffix.length - 1
  const base = (cleaned || 'Plan').slice(0, maxBaseLength).trim()
  return `${base}-${suffix}`
}

function stripWrappingQuotes(value) {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1).trim()
  }
  return trimmed
}

function getSheetConfig() {
  const email = stripWrappingQuotes(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL)
  const rawKey = stripWrappingQuotes(process.env.GOOGLE_PRIVATE_KEY)
  const spreadsheetId = stripWrappingQuotes(process.env.GOOGLE_SHEET_ID)

  if (!email || !rawKey || !spreadsheetId) {
    const error = new Error('Google Sheets integration is not configured on the server.')
    error.status = 503
    throw error
  }

  const privateKey = rawKey.replace(/\\n/g, '\n')
  return { email, privateKey, spreadsheetId }
}

function createSheetsClient() {
  const { email, privateKey, spreadsheetId } = getSheetConfig()
  const auth = new google.auth.JWT({
    email,
    key: privateKey,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  })
  const sheets = google.sheets({ version: 'v4', auth })
  return { sheets, spreadsheetId }
}

export function buildSheetRows(job) {
  const hasProvisional = (job.notes || []).some((note) => /provisional|placeholder/i.test(note))
  const rows = [
    ['Project', sanitizeSheetText(job.projectName)],
    ['Location', sanitizeSheetText(job.location || 'Tamil Nadu')],
    ['Generated At', sanitizeSheetText(new Date(job.calculatedAt || Date.now()).toISOString())],
  ]

  if (hasProvisional) {
    rows.push(['Notice', 'Provisional placeholder rates used - not official PWD SOR figures.'])
  }

  rows.push([])
  rows.push([
    'Room Name',
    'Room Type',
    'Area (sqft)',
    'Material',
    'Theoretical Qty',
    'Correction Factor',
    'Confidence',
    'Quantity',
    'Unit',
    'Grade',
    'Rate (INR)',
    'Cost (INR)',
  ])

  for (const room of job.rooms || []) {
    for (const line of room.materials || []) {
      rows.push([
        sanitizeSheetText(room.roomName),
        sanitizeSheetText(room.roomType),
        room.areaSqft,
        sanitizeSheetText(line.materialName),
        line.theoreticalQuantity,
        line.correctionFactor,
        sanitizeSheetText(line.correctionConfidence),
        line.quantity,
        sanitizeSheetText(line.unit),
        sanitizeSheetText(line.grade),
        line.ratePerUnit,
        line.totalCost,
      ])
    }
    rows.push([
      sanitizeSheetText(`${room.roomName} Subtotal`),
      '',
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

  rows.push(['Grand Total', '', '', '', '', '', '', '', '', '', '', job.totalCost])

  return rows
}

export async function syncJobToSheet(job) {
  const { sheets, spreadsheetId } = createSheetsClient()
  const tabTitle = buildTabTitle(job.projectName, job._id)

  const metadata = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets.properties',
  })

  const existingSheet = (metadata.data.sheets || []).find(
    (entry) => entry.properties?.title === tabTitle,
  )

  let sheetGid = existingSheet?.properties?.sheetId

  if (sheetGid === undefined) {
    const created = await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{ addSheet: { properties: { title: tabTitle } } }],
      },
    })
    sheetGid = created.data.replies?.[0]?.addSheet?.properties?.sheetId
  }

  const escapedTitle = `'${tabTitle.replace(/'/g, "''")}'`

  await sheets.spreadsheets.values.clear({
    spreadsheetId,
    range: `${escapedTitle}!A:Z`,
  })

  const rows = buildSheetRows(job)
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${escapedTitle}!A1`,
    valueInputOption: 'RAW',
    requestBody: { values: rows },
  })

  const gidQuery = sheetGid !== undefined ? `#gid=${sheetGid}` : ''
  return {
    tabTitle,
    sheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit${gidQuery}`,
  }
}

export async function syncJobToSheetSafe(job) {
  try {
    const result = await syncJobToSheet(job)
    return {
      sheetStatus: 'synced',
      sheetUrl: result.sheetUrl,
      sheetError: '',
    }
  } catch (error) {
    console.error('Google Sheet sync failed:', error.message)
    const shortError = typeof error.message === 'string' && error.message.trim()
      ? error.message.trim().slice(0, 200)
      : 'Unable to write to Google Sheet.'
    return {
      sheetStatus: 'failed',
      sheetUrl: job.sheetUrl || '',
      sheetError: shortError,
    }
  }
}

export async function fetchRatesFromSheet() {
  const { sheets, spreadsheetId } = createSheetsClient()

  const metadata = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets.properties',
  })

  const ratesSheet = (metadata.data.sheets || []).find(
    (entry) => entry.properties?.title === 'Rates',
  )

  if (!ratesSheet) {
    const error = new Error('No Rates tab was found in the configured Google Sheet.')
    error.status = 404
    throw error
  }

  const response = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: "'Rates'!A1:F500",
  })

  const rows = response.data.values || []
  if (rows.length < 2) return []

  const parsed = []
  for (let index = 1; index < rows.length; index += 1) {
    const [materialName, unit, grade, ratePerUnit, location, sourceLabel] = rows[index]
    const rateNumber = Number(ratePerUnit)
    if (!materialName || !unit || !location || !Number.isFinite(rateNumber) || rateNumber < 0) {
      continue
    }
    parsed.push({
      materialName: String(materialName).trim(),
      unit: String(unit).trim(),
      grade: String(grade || 'standard').trim().toLowerCase(),
      ratePerUnit: rateNumber,
      location: String(location).trim(),
      sourceLabel: String(sourceLabel || 'Google Sheet Rates').trim(),
    })
  }

  return parsed
}
