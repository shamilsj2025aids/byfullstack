export function readObjectBody(body, allowedFields, requiredFields = []) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    const error = new Error('Request body must be a JSON object.')
    error.status = 400
    throw error
  }

  const unknownFields = Object.keys(body).filter((field) => !allowedFields.includes(field))
  if (unknownFields.length > 0) {
    const error = new Error(`Unsupported field: ${unknownFields[0]}.`)
    error.status = 400
    throw error
  }

  const missingField = requiredFields.find((field) => !(field in body))
  if (missingField) {
    const error = new Error(`${missingField} is required.`)
    error.status = 400
    throw error
  }

  return Object.fromEntries(Object.entries(body).map(([field, value]) => {
    if (typeof value === 'string') {
      return [field, value.trim()]
    }
    return [field, value]
  }))
}

export function requireStringFields(data, stringFields) {
  for (const field of stringFields) {
    if (field in data && typeof data[field] !== 'string') {
      const error = new Error(`${field} must be a string.`)
      error.status = 400
      throw error
    }
  }
}

export function validateId(id) {
  if (!/^[\da-f]{24}$/i.test(id)) {
    const error = new Error('Invalid record ID.')
    error.status = 400
    throw error
  }
}

function hasUnsafeMongoKey(value) {
  if (!value || typeof value !== 'object') return false
  if (Array.isArray(value)) {
    return value.some((item) => hasUnsafeMongoKey(item))
  }
  for (const [key, nested] of Object.entries(value)) {
    if (key.startsWith('$') || key.includes('.')) {
      return true
    }
    if (hasUnsafeMongoKey(nested)) {
      return true
    }
  }
  return false
}

export function rejectNoSqlInjection(req, res, next) {
  if (hasUnsafeMongoKey(req.body) || hasUnsafeMongoKey(req.query) || hasUnsafeMongoKey(req.params)) {
    const error = new Error('Invalid characters in request parameters.')
    error.status = 400
    next(error)
    return
  }
  next()
}

export function validateWithSchema(schema, value) {
  const result = schema.safeParse(value)
  if (!result.success) {
    const firstIssue = result.error.issues?.[0]?.message || 'Request data failed validation.'
    const error = new Error(firstIssue)
    error.status = 400
    throw error
  }
  return result.data
}
