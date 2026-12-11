import { deflateRawSync } from 'node:zlib'

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function safeFormulaText(value) {
  const text = String(value ?? '')
  return /^[=+\-@]/.test(text) ? `'${text}` : text
}

function columnName(index) {
  let col = ''
  let n = index + 1
  while (n > 0) {
    const rem = (n - 1) % 26
    col = String.fromCharCode(65 + rem) + col
    n = Math.floor((n - 1) / 26)
  }
  return col
}

function buildWorksheetXml(job) {
  const rows = [
    ['Project', safeFormulaText(job.projectName)],
    ['Location', safeFormulaText(job.location || 'Tamil Nadu')],
    ['Generated At', new Date(job.calculatedAt || Date.now()).toISOString()],
    [],
    [
      'Room Name',
      'Room Type',
      'Area (sqft)',
      'Material',
      'Theoretical Qty',
      'Correction Factor',
      'Confidence',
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
        safeFormulaText(room.roomName),
        safeFormulaText(room.roomType),
        Number(room.areaSqft || 0),
        safeFormulaText(line.materialName),
        Number(line.theoreticalQuantity || 0),
        Number(line.correctionFactor || 1),
        safeFormulaText(line.correctionConfidence),
        Number(line.quantity || 0),
        safeFormulaText(line.unit),
        safeFormulaText(line.grade),
        Number(line.ratePerUnit || 0),
        Number(line.totalCost || 0),
      ])
    }
    rows.push([
      safeFormulaText(`${room.roomName} Subtotal`),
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
      Number(room.roomTotalCost || 0),
    ])
  }

  rows.push(['Grand Total', '', '', '', '', '', '', '', '', '', '', Number(job.totalCost || 0)])

  const sheetData = rows.map((row, rowIndex) => {
    const rowNumber = rowIndex + 1
    const cells = row.map((value, colIndex) => {
      if (value === '' || value === null || value === undefined) return ''
      const ref = `${columnName(colIndex)}${rowNumber}`
      if (typeof value === 'number' && Number.isFinite(value)) {
        return `<c r="${ref}" t="n"><v>${value}</v></c>`
      }
      return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`
    }).filter(Boolean).join('')
    return `<row r="${rowNumber}">${cells}</row>`
  }).join('')

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetData}</sheetData></worksheet>`
}

const crcTable = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i += 1) {
    let c = i
    for (let j = 0; j < 8; j += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    }
    table[i] = c >>> 0
  }
  return table
})()

function crc32(buffer) {
  let crc = 0xffffffff
  for (let i = 0; i < buffer.length; i += 1) {
    crc = crcTable[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function createZip(entries) {
  const localParts = []
  const centralParts = []
  let offset = 0

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8')
    const rawBuf = Buffer.from(entry.content, 'utf8')
    const compressed = deflateRawSync(rawBuf)
    const checksum = crc32(rawBuf)

    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(0x04034b50, 0)
    localHeader.writeUInt16LE(20, 4)
    localHeader.writeUInt16LE(0, 6)
    localHeader.writeUInt16LE(8, 8)
    localHeader.writeUInt16LE(0, 10)
    localHeader.writeUInt16LE(0, 12)
    localHeader.writeUInt32LE(checksum, 14)
    localHeader.writeUInt32LE(compressed.length, 18)
    localHeader.writeUInt32LE(rawBuf.length, 22)
    localHeader.writeUInt16LE(nameBuf.length, 26)
    localHeader.writeUInt16LE(0, 28)

    localParts.push(localHeader, nameBuf, compressed)

    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(0x02014b50, 0)
    centralHeader.writeUInt16LE(20, 4)
    centralHeader.writeUInt16LE(20, 6)
    centralHeader.writeUInt16LE(0, 8)
    centralHeader.writeUInt16LE(8, 10)
    centralHeader.writeUInt16LE(0, 12)
    centralHeader.writeUInt16LE(0, 14)
    centralHeader.writeUInt32LE(checksum, 16)
    centralHeader.writeUInt32LE(compressed.length, 20)
    centralHeader.writeUInt32LE(rawBuf.length, 24)
    centralHeader.writeUInt16LE(nameBuf.length, 28)
    centralHeader.writeUInt16LE(0, 30)
    centralHeader.writeUInt16LE(0, 32)
    centralHeader.writeUInt16LE(0, 34)
    centralHeader.writeUInt16LE(0, 36)
    centralHeader.writeUInt32LE(0, 38)
    centralHeader.writeUInt32LE(offset, 42)

    centralParts.push(centralHeader, nameBuf)
    offset += localHeader.length + nameBuf.length + compressed.length
  }

  const centralDir = Buffer.concat(centralParts)
  const endRecord = Buffer.alloc(22)
  endRecord.writeUInt32LE(0x06054b50, 0)
  endRecord.writeUInt16LE(0, 4)
  endRecord.writeUInt16LE(0, 6)
  endRecord.writeUInt16LE(entries.length, 8)
  endRecord.writeUInt16LE(entries.length, 10)
  endRecord.writeUInt32LE(centralDir.length, 12)
  endRecord.writeUInt32LE(offset, 16)
  endRecord.writeUInt16LE(0, 20)

  return Buffer.concat([...localParts, centralDir, endRecord])
}

export function buildBoqExcel(job) {
  const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'
  const rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
  const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="BOQ" sheetId="1" r:id="rId1"/></sheets></workbook>'
  const workbookRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'
  const sheetXml = buildWorksheetXml(job)

  return createZip([
    { name: '[Content_Types].xml', content: contentTypes },
    { name: '_rels/.rels', content: rootRels },
    { name: 'xl/workbook.xml', content: workbook },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRels },
    { name: 'xl/worksheets/sheet1.xml', content: sheetXml },
  ])
}

function escapePdfText(text) {
  return String(text ?? '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

function wrapText(text, maxChars) {
  const words = String(text || '').split(/\s+/)
  const lines = []
  let current = ''
  for (const word of words) {
    if (!current) {
      current = word
    } else if ((current.length + 1 + word.length) <= maxChars) {
      current = `${current} ${word}`
    } else {
      lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  return lines
}

export function buildBoqPdf(job) {
  const lines = [
    { text: 'BILL OF QUANTITIES ESTIMATE', size: 15, bold: true },
    { text: `Project: ${job.projectName}   |   Location: ${job.location || 'Tamil Nadu'}`, size: 10, bold: false },
    { text: `Generated: ${new Date(job.calculatedAt || Date.now()).toISOString().slice(0, 10)}   |   Grand Total: INR ${Number(job.totalCost || 0).toLocaleString('en-IN')}`, size: 10, bold: true },
    { text: '', size: 8, bold: false },
  ]

  for (const room of job.rooms || []) {
    lines.push({
      text: `${room.roomName} (${room.roomType}, ${room.lengthFt}x${room.widthFt} ft, ${room.areaSqft} sqft) - Subtotal: INR ${Number(room.roomTotalCost || 0).toLocaleString('en-IN')}`,
      size: 10,
      bold: true,
    })
    for (const item of room.materials || []) {
      const row = `  ${item.materialName.padEnd(25)} ${String(item.grade).padEnd(9)} ${String(item.quantity).padStart(8)} ${String(item.unit).padEnd(5)} @ INR ${String(item.ratePerUnit).padStart(6)} = INR ${Number(item.totalCost || 0).toLocaleString('en-IN')}`
      lines.push({ text: row, size: 8.5, bold: false })
    }
    lines.push({ text: '', size: 6, bold: false })
  }

  lines.push({ text: `GRAND TOTAL: INR ${Number(job.totalCost || 0).toLocaleString('en-IN')}`, size: 12, bold: true })
  lines.push({ text: '', size: 6, bold: false })
  lines.push({ text: 'Notes:', size: 10, bold: true })
  for (const note of job.notes || []) {
    for (const wrapped of wrapText(`- ${note}`, 92)) {
      lines.push({ text: wrapped, size: 8.5, bold: false })
    }
  }

  const pages = []
  let currentOps = []
  let y = 785

  for (const line of lines) {
    if (y < 52) {
      pages.push(currentOps.join('\n'))
      currentOps = []
      y = 785
    }
    const font = line.bold ? 'F2' : 'F1'
    if (line.text) {
      currentOps.push(`BT /${font} ${line.size} Tf 40 ${y} Td (${escapePdfText(line.text)}) Tj ET`)
    }
    y -= line.size + 5
  }
  if (currentOps.length > 0 || pages.length === 0) {
    pages.push(currentOps.join('\n'))
  }

  const objects = []
  const addObject = (body) => {
    objects.push(body)
    return objects.length
  }

  const catalogId = addObject('')
  const pagesId = addObject('')
  const fontRegularId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>')
  const fontBoldId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>')
  const pageIds = []

  for (const stream of pages) {
    const contentId = addObject(`<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream`)
    const pageId = addObject(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    )
    pageIds.push(pageId)
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`

  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'))
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8')
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`

  return Buffer.from(pdf, 'utf8')
}
