import { z } from 'zod'
import User from '../models/User.js'
import {
  clearAuthCookie,
  hashPassword,
  publicUser,
  setAuthCookie,
  verifyPassword,
} from '../services/authService.js'
import { readObjectBody, validateWithSchema } from '../middleware/request.js'

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be between 2 and 80 characters.').max(80, 'Name must be between 2 and 80 characters.'),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(254, 'Enter a valid email address.'),
  password: z.string().min(8, 'Password must be between 8 and 128 characters.').max(128, 'Password must be between 8 and 128 characters.'),
})

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(254, 'Enter a valid email address.'),
  password: z.string().min(8, 'Password must be between 8 and 128 characters.').max(128, 'Password must be between 8 and 128 characters.'),
})

function configuredAdmins() {
  return new Set((process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean))
}

export async function register(req, res) {
  const raw = readObjectBody(req.body, ['name', 'email', 'password'], ['name', 'email', 'password'])
  const data = validateWithSchema(registerSchema, { ...raw, password: req.body.password })

  const existingUser = await User.findOne({ email: data.email }).select('_id')
  if (existingUser) {
    const error = new Error('An account with that email already exists.')
    error.status = 409
    throw error
  }

  const role = configuredAdmins().has(data.email) ? 'admin' : 'member'
  const user = await User.create({
    name: data.name,
    email: data.email,
    passwordHash: await hashPassword(data.password),
    role,
  })

  setAuthCookie(res, user)
  res.status(201).json({ data: publicUser(user) })
}

export async function login(req, res) {
  const raw = readObjectBody(req.body, ['email', 'password'], ['email', 'password'])
  const data = validateWithSchema(loginSchema, { ...raw, password: req.body.password })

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
