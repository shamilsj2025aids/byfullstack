import User from '../models/User.js'
import { readAuthUser } from '../services/authService.js'

function authError(message, status = 401) {
  const error = new Error(message)
  error.status = status
  return error
}

function configuredAdmins() {
  return new Set((process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean))
}

export async function requireAuth(req, res, next) {
  try {
    const payload = readAuthUser(req)
    const user = await User.findById(payload.sub).select('_id name email').lean()
    if (!user) throw authError('Authentication is required.')
    req.user = user
    next()
  } catch (error) {
    next(error)
  }
}

export function requireAdmin(req, res, next) {
  const email = req.user?.email?.toLowerCase()
  if (!email || !configuredAdmins().has(email)) {
    next(authError('You do not have permission to perform this action.', 403))
    return
  }
  next()
}
