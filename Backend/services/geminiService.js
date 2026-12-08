const geminiBaseUrl = 'https://generativelanguage.googleapis.com/v1beta/models'

function createAiError(message, status) {
  const error = new Error(message)
  error.status = status
  return error
}

export function isGeminiConfigured() {
  const apiKey = process.env.GEMINI_API_KEY
  const model = process.env.GEMINI_MODEL
  return Boolean(apiKey && apiKey.trim() && model && model.trim())
}

function extractJsonText(rawText) {
  const trimmed = rawText.trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced) return fenced[1].trim()
  return trimmed
}

export async function callGemini({ parts, systemInstruction, timeoutMs = 25000, responseMimeType = 'application/json' }) {
  const apiKey = process.env.GEMINI_API_KEY
  const model = process.env.GEMINI_MODEL
  if (!apiKey || !apiKey.trim() || !model || !model.trim()) {
    throw createAiError('AI service is not configured on the server.', 503)
  }

  const endpoint = `${geminiBaseUrl}/${encodeURIComponent(model.trim())}:generateContent`
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

  try {
    let response
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey.trim(),
        },
        body: JSON.stringify({
          systemInstruction: systemInstruction
            ? { parts: [{ text: systemInstruction }] }
            : undefined,
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType,
          },
        }),
        signal: controller.signal,
      })
    } catch (error) {
      if (error.name === 'AbortError') {
        throw createAiError('The AI request timed out. Please try again.', 504)
      }
      console.error('Unable to reach Gemini provider:', error)
      throw createAiError('The AI provider is temporarily unavailable.', 502)
    }

    if (!response.ok) {
      console.error(`Gemini provider returned HTTP ${response.status}.`)
      throw createAiError('The AI provider could not complete this request.', 502)
    }

    let result
    try {
      result = await response.json()
    } catch (error) {
      console.error('Gemini provider returned invalid JSON:', error)
      throw createAiError('The AI provider returned an invalid response.', 502)
    }

    const text = result?.candidates?.[0]?.content?.parts
      ?.map((part) => (typeof part.text === 'string' ? part.text : ''))
      .join('')
      .trim()

    if (!text) {
      throw createAiError('The AI provider returned an empty response.', 502)
    }

    return text
  } finally {
    clearTimeout(timeoutId)
  }
}

export async function detectRoomsFromPlan({ buffer, mimeType }) {
  if (!isGeminiConfigured()) {
    throw createAiError('Floor plan vision detection is not configured on the server.', 503)
  }

  const systemInstruction = 'You read architectural floor plans and return a JSON array of rooms only. Do not include markdown or explanations.'
  const prompt = 'Extract every labeled room from this floor plan. Return a JSON array where each object has roomName (string), lengthFt (positive number in feet), widthFt (positive number in feet), floorType (string, default vitrified_tile), doorCount (non-negative integer), and windowCount (non-negative integer). Convert meters to feet if the plan uses metric units. Do not guess ceiling height or wall thickness and do not include those keys.'

  const rawText = await callGemini({
    systemInstruction,
    parts: [
      { text: prompt },
      {
        inlineData: {
          mimeType,
          data: buffer.toString('base64'),
        },
      },
    ],
    timeoutMs: 35000,
    responseMimeType: 'application/json',
  })

  let parsed
  try {
    parsed = JSON.parse(extractJsonText(rawText))
  } catch {
    throw createAiError('Vision model returned unreadable room data.', 502)
  }

  if (!Array.isArray(parsed)) {
    throw createAiError('Vision model did not return a list of rooms.', 502)
  }

  return parsed
}

export async function parseExceptionWithAi(exceptionText, validMaterialNames) {
  const systemInstruction = 'You parse room material exceptions for a civil BOQ estimator. Return JSON array only.'
  const prompt = `Allowed materials for this room: ${JSON.stringify(validMaterialNames)}. User note: ${JSON.stringify(exceptionText)}. Return a JSON array of objects using ONLY {"action":"exclude","materialName":"..."} or {"action":"scale","materialName":"...","multiplier":number>=0}. Never invent materials, rates, or grade swaps. If nothing applies return [].`

  const rawText = await callGemini({
    systemInstruction,
    parts: [{ text: prompt }],
    timeoutMs: 15000,
    responseMimeType: 'application/json',
  })

  const parsed = JSON.parse(extractJsonText(rawText))
  return Array.isArray(parsed) ? parsed : []
}

export async function parseChatWithAi(message, boqSummary) {
  const systemInstruction = 'You are a parser for a civil BOQ estimator chat. Never compute quantities or costs. Return one JSON object only.'
  const prompt = `Current BOQ summary: ${JSON.stringify(boqSummary)}. User message: ${JSON.stringify(message)}. Classify intent as one of "adjust_constraints", "modify_rooms", "question", or "unclear". Return JSON: {"intent":"...","budgetCap":number or null,"materialOverrides":[{"materialName":"...","grade":"economy|standard|premium"}],"reply":"short plain answer quoting only figures from Current BOQ summary"}. Understand Indian units (1 lakh = 100000, 1 crore = 10000000).`

  const rawText = await callGemini({
    systemInstruction,
    parts: [{ text: prompt }],
    timeoutMs: 18000,
    responseMimeType: 'application/json',
  })

  const parsed = JSON.parse(extractJsonText(rawText))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw createAiError('Chat parser returned invalid data.', 502)
  }
  return parsed
}
