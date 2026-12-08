import User from '../models/User.js'
import {
  clearAuthCookie,
  hashPassword,
  publicUser,
  setAuthCookie,
  verifyPassword,
} from '../services/authService.js'
import { readObjectBody, requireStringFields } from '../middleware/request.js'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function readCredentials(body, fields, requiredFields) {
  const data = readObjectBody(body, fields, requiredFields)
  requireStringFields(data, fields)
  if ('email' in data) {
    data.email = data.email.toLowerCase()
    if (!emailPattern.test(data.email) || data.email.length > 254) {
      const error = new Error('Enter a valid email address.')
      error.status = 400
      throw error
    }
  }
  if ('password' in data) {
    data.password = body.password
    if (data.password.length < 8 || data.password.length > 128) {
      const error = new Error('Password must be between 8 and 128 characters.')
      error.status = 400
      throw error
    }
  }
  return data
}

export async function register(req, res) {
  const data = readCredentials(req.body, ['name', 'email', 'password'], ['name', 'email', 'password'])
  if (data.name.length < 2 || data.name.length > 80) {
    const error = new Error('Name must be between 2 and 80 characters.')
    error.status = 400
    throw error
  }

  const existingUser = await User.findOne({ email: data.email }).select('_id')
  if (existingUser) {
    const error = new Error('An account with that email already exists.')
    error.status = 409
    throw error
  }

  const user = await User.create({
    name: data.name,
    email: data.email,
    passwordHash: await hashPassword(data.password),
  })

  setAuthCookie(res, user)
  res.status(201).json({ data: publicUser(user) })
}

export async function login(req, res) {
  const data = readCredentials(req.body, ['email', 'password'], ['email', 'password'])
  const user = await User.findOne({ email: data.email }).select('+passwordHash')
  const passwordMatches = user && await verifyPassword(data.password, user.passwordHash)
  if (!passwordMatches) {
    const error = new Error('Email or password is incorrect.')
    error.status = 401
    throw error
  }

  setAuthCookie(res, user)
  res.json({ data: publicUser(user) })
}

export function logout(req, res) {
  clearAuthCookie(res)
  res.status(204).end()
}

export function currentUser(req, res) {
  res.json({ data: publicUser(req.user) })
}
