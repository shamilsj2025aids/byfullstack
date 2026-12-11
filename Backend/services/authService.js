import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'

const tokenLifetimeSeconds = 60 * 60 * 24 * 7
const cookieName = 'boq_auth'
const allowedRoles = ['admin', 'member']
const bcryptPrefix = 'bcrypt-sha256$'

function authError(message, status = 401) {
  const error = new Error(message)
  error.status = status
  return error
}

function getJwtSecret() {
  const secret = process.env.AUTH_JWT_SECRET
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw authError('Authentication is not configured on the server.', 503)
  }
  return secret
}

function cookieOptions() {
  const configuredSameSite = (process.env.COOKIE_SAME_SITE || 'lax').toLowerCase()
  const sameSite = ['lax', 'strict', 'none'].includes(configuredSameSite) ? configuredSameSite : 'lax'
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production'
      || process.env.COOKIE_SECURE === 'true'
      || sameSite === 'none',
    sameSite,
    path: '/',
  }
}

export async function hashPassword(password) {
  const digest = crypto.createHash('sha256').update(password, 'utf8').digest('hex')
  return `${bcryptPrefix}${await bcrypt.hash(digest, 12)}`
}

export async function verifyPassword(password, passwordHash) {
  if (typeof passwordHash !== 'string') return false
  if (passwordHash.startsWith(bcryptPrefix)) {
    const digest = crypto.createHash('sha256').update(password, 'utf8').digest('hex')
    return bcrypt.compare(digest, passwordHash.slice(bcryptPrefix.length))
  }
  if (/^\$2[aby]\$/.test(passwordHash)) {
    return bcrypt.compare(password, passwordHash)
  }
  return false
}

export function createAuthToken(user) {
  return jwt.sign(
    { role: user.role || 'member' },
    getJwtSecret(),
    {
      algorithm: 'HS256',
      expiresIn: tokenLifetimeSeconds,
      issuer: 'boq-estimator',
      subject: String(user._id),
    },
  )
}

function verifyAuthToken(token) {
  if (typeof token !== 'string') {
    throw authError('Authentication is required.')
  }

  try {
    const payload = jwt.verify(token, getJwtSecret(), {
      algorithms: ['HS256'],
      issuer: 'boq-estimator',
    })
    if (
      typeof payload !== 'object'
      || typeof payload.sub !== 'string'
      || !/^[\da-f]{24}$/i.test(payload.sub)
      || (payload.role !== undefined && !allowedRoles.includes(payload.role))
      || !Number.isInteger(payload.exp)
    ) {
      throw new Error('Invalid token')
    }
    return payload
  } catch (error) {
    if (error.status === 503) throw error
    throw authError('Authentication is required.')
  }
}

export function readAuthUser(req) {
  const token = req.cookies?.[cookieName]
  return verifyAuthToken(token)
}

export function getAuthCookieName() {
  return cookieName
}

export function setAuthCookie(res, user) {
  res.cookie(cookieName, createAuthToken(user), {
    ...cookieOptions(),
    maxAge: tokenLifetimeSeconds * 1000,
  })
}

export function clearAuthCookie(res) {
  res.clearCookie(cookieName, cookieOptions())
}

export function publicUser(user) {
  const role = user.role || 'member'
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role,
    isAdmin: role === 'admin',
  }
}
