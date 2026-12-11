const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || ''

async function readResponse(response) {
  if (response.status === 204) return null
  const result = await response.json()
  if (!response.ok) {
    const error = new Error(result.error || 'Request failed.')
    error.status = response.status
    throw error
  }
  return result.data
}

export function pingHealth() {
  return fetch(`${apiBaseUrl}/api/health`, { method: 'GET' }).catch(() => null)
}

export async function getCurrentUser() {
  const response = await fetch(`${apiBaseUrl}/api/auth/me`, {
    credentials: 'include',
  })
  return readResponse(response)
}

export async function registerUser(payload) {
  const response = await fetch(`${apiBaseUrl}/api/auth/register`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return readResponse(response)
}

export async function loginUser(payload) {
  const response = await fetch(`${apiBaseUrl}/api/auth/login`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return readResponse(response)
}

export async function logoutUser() {
  const response = await fetch(`${apiBaseUrl}/api/auth/logout`, {
    method: 'POST',
    credentials: 'include',
  })
  return readResponse(response)
}

export async function listPlans() {
  const response = await fetch(`${apiBaseUrl}/api/jobs`, {
    credentials: 'include',
  })
  return readResponse(response)
}

export async function createPlan(payload) {
  const response = await fetch(`${apiBaseUrl}/api/jobs`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return readResponse(response)
}

export async function getPlan(id) {
  const response = await fetch(`${apiBaseUrl}/api/jobs/${id}`, {
    credentials: 'include',
  })
  return readResponse(response)
}

export async function deletePlan(id) {
  const response = await fetch(`${apiBaseUrl}/api/jobs/${id}`, {
    method: 'DELETE',
    credentials: 'include',
  })
  return readResponse(response)
}

export async function uploadPlanFile(id, file) {
  const formData = new FormData()
  formData.append('plan', file)
  const response = await fetch(`${apiBaseUrl}/api/jobs/${id}/detect-rooms`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  })
  return readResponse(response)
}

export async function saveManualRooms(id, rooms) {
  const response = await fetch(`${apiBaseUrl}/api/jobs/${id}/rooms`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rooms }),
  })
  return readResponse(response)
}

export async function confirmPlanRooms(id, rooms) {
  const response = await fetch(`${apiBaseUrl}/api/jobs/${id}/rooms/confirm`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rooms }),
  })
  return readResponse(response)
}

export async function savePlanConstraints(id, payload) {
  const response = await fetch(`${apiBaseUrl}/api/jobs/${id}/constraints`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return readResponse(response)
}

export async function calculatePlanBoq(id) {
  const response = await fetch(`${apiBaseUrl}/api/jobs/${id}/calculate`, {
    method: 'POST',
    credentials: 'include',
  })
  return readResponse(response)
}

export async function getPlanBoq(id) {
  const response = await fetch(`${apiBaseUrl}/api/jobs/${id}/boq`, {
    credentials: 'include',
  })
  return readResponse(response)
}

export async function retrySheetSync(id) {
  const response = await fetch(`${apiBaseUrl}/api/jobs/${id}/sheet`, {
    method: 'POST',
    credentials: 'include',
  })
  return readResponse(response)
}

export async function sendChatMessage(id, message) {
  const response = await fetch(`${apiBaseUrl}/api/jobs/${id}/chat`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  })
  return readResponse(response)
}

export async function listRates(location) {
  const query = location ? `?location=${encodeURIComponent(location)}` : ''
  const response = await fetch(`${apiBaseUrl}/api/rates${query}`, {
    credentials: 'include',
  })
  return readResponse(response)
}

export function getExportCsvUrl(id) {
  return `${apiBaseUrl}/api/jobs/${id}/export`
}

export function getExportExcelUrl(id) {
  return `${apiBaseUrl}/api/jobs/${id}/export/excel`
}

export function getExportPdfUrl(id) {
  return `${apiBaseUrl}/api/jobs/${id}/export/pdf`
}
