import request from 'supertest'
import {
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from '@jest/globals'

process.env.AUTH_JWT_SECRET = 'boq-route-test-secret-with-at-least-thirty-two-bytes-length'
process.env.ADMIN_EMAILS = 'admin@boq.test'
delete process.env.GEMINI_API_KEY
delete process.env.GEMINI_MODEL

const users = []
const jobs = []
const rates = []
let nextId = 1

function createId() {
  const id = String(nextId).padStart(24, '0')
  nextId += 1
  return id
}

function query(resolve) {
  return {
    select() {
      return this
    },
    sort() {
      return this
    },
    lean() {
      return Promise.resolve(resolve())
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve(resolve()).then(onFulfilled, onRejected)
    },
  }
}

function attachJobSave(job) {
  job.save = async () => job
  return job
}

await jest.unstable_mockModule('../models/User.js', () => ({
  default: {
    findOne: (filter) => query(() => users.find((user) => user.email === filter.email) || null),
    findById: (id) => query(() => users.find((user) => user._id === String(id)) || null),
    create: async (data) => {
      const user = { _id: createId(), ...data, createdAt: new Date() }
      users.push(user)
      return user
    },
  },
}))

await jest.unstable_mockModule('../models/Job.js', () => ({
  default: {
    find: (filter) => query(() => jobs.filter((job) => !filter.user || String(job.user) === String(filter.user))),
    create: async (data) => {
      const job = attachJobSave({
        _id: createId(),
        location: 'Tamil Nadu',
        status: 'created',
        budgetCap: null,
        materialOverrides: [],
        rooms: [],
        totalCost: 0,
        notes: [],
        sheetUrl: '',
        sheetStatus: 'none',
        sheetError: '',
        calculatedAt: null,
        ...data,
        createdAt: new Date(),
      })
      jobs.push(job)
      return job
    },
    findOne: (filter) => query(() => jobs.find((job) => (
      job._id === String(filter._id)
      && (!filter.user || String(job.user) === String(filter.user))
    )) || null),
    findOneAndDelete: (filter) => query(() => {
      const index = jobs.findIndex((job) => (
        job._id === String(filter._id)
        && (!filter.user || String(job.user) === String(filter.user))
      ))
      return index < 0 ? null : jobs.splice(index, 1)[0]
    }),
  },
}))

await jest.unstable_mockModule('../models/Rate.js', () => ({
  default: {
    find: (filter = {}) => query(() => rates.filter((rate) => (
      !filter.location || rate.location === filter.location
    ))),
    findOneAndUpdate: (filter, update) => query(() => {
      let existing = rates.find((r) => (
        r.materialName === filter.materialName
        && r.unit === filter.unit
        && r.grade === filter.grade
        && r.location === filter.location
      ))
      if (!existing) {
        existing = { _id: createId(), ...filter, ...update.$set }
        rates.push(existing)
      } else {
        Object.assign(existing, update.$set)
      }
      return existing
    }),
  },
}))

await jest.unstable_mockModule('../services/sheetService.js', () => ({
  syncJobToSheetSafe: async () => ({
    sheetStatus: 'synced',
    sheetUrl: 'https://docs.google.com/spreadsheets/d/test-sheet/edit#gid=1',
    sheetError: '',
  }),
  fetchRatesFromSheet: async () => [],
  sanitizeSheetText: (value) => value,
  buildTabTitle: (name, id) => `${name}-${String(id).slice(-6)}`,
}))

const { default: app } = await import('../app.js')

function seedMockRates() {
  rates.length = 0
  const base = [
    ['flooring_vitrified_tile', 'sqft', 85, 120, 185],
    ['wall_paint_emulsion', 'sqft', 22, 32, 48],
    ['cement_plaster', 'sqft', 38, 50, 68],
    ['brickwork', 'cft', 195, 240, 310],
    ['concrete_rcc', 'cft', 280, 350, 440],
  ]
  for (const [materialName, unit, eco, std, prem] of base) {
    rates.push(
      { _id: createId(), materialName, unit, grade: 'economy', ratePerUnit: eco, location: 'Tamil Nadu', sourceLabel: 'PLACEHOLDER - not real PWD SOR' },
      { _id: createId(), materialName, unit, grade: 'standard', ratePerUnit: std, location: 'Tamil Nadu', sourceLabel: 'PLACEHOLDER - not real PWD SOR' },
      { _id: createId(), materialName, unit, grade: 'premium', ratePerUnit: prem, location: 'Tamil Nadu', sourceLabel: 'PLACEHOLDER - not real PWD SOR' },
    )
  }
}

beforeEach(() => {
  users.length = 0
  jobs.length = 0
  nextId = 1
  seedMockRates()
})

async function register(agent, email = 'engineer@boq.test', name = 'Civil Engineer') {
  return agent.post('/api/auth/register').send({
    name,
    email,
    password: 'a-secure-password',
  })
}

describe('authentication routes', () => {
  test('protects job routes and handles register, login, me, and logout', async () => {
    expect((await request(app).get('/api/jobs')).status).toBe(401)
    expect((await request(app).get('/api/auth/me')).status).toBe(401)

    const agent = request.agent(app)
    const reg = await register(agent)
    expect(reg.status).toBe(201)
    expect(reg.body.data.email).toBe('engineer@boq.test')
    expect(reg.headers['set-cookie'][0]).toContain('boq_auth=')
    expect(reg.headers['set-cookie'][0]).toContain('HttpOnly')

    expect((await register(agent)).status).toBe(409)
    expect((await agent.get('/api/auth/me')).status).toBe(200)
    expect((await agent.post('/api/auth/logout')).status).toBe(204)
    expect((await agent.get('/api/auth/me')).status).toBe(401)

    const badLogin = await agent.post('/api/auth/login').send({
      email: 'engineer@boq.test',
      password: 'wrong-password',
    })
    expect(badLogin.status).toBe(401)

    const goodLogin = await agent.post('/api/auth/login').send({
      email: 'engineer@boq.test',
      password: 'a-secure-password',
    })
    expect(goodLogin.status).toBe(200)
  })

  test('blocks NoSQL injection payloads and enforces RBAC on admin rate sync', async () => {
    const injection = await request(app).post('/api/auth/login').send({
      email: { $ne: null },
      password: 'a-secure-password',
    })
    expect(injection.status).toBe(400)

    const member = request.agent(app)
    const memberReg = await register(member, 'member@boq.test', 'Regular Member')
    expect(memberReg.body.data.role).toBe('member')
    expect((await member.post('/api/rates/sync')).status).toBe(403)

    const admin = request.agent(app)
    const adminReg = await register(admin, 'admin@boq.test', 'Admin User')
    expect(adminReg.body.data.role).toBe('admin')
    expect((await admin.post('/api/rates/sync')).status).toBe(200)
  })
})

describe('plan ownership and state machine routes', () => {
  test('returns 404 for another user plan and 409 for out-of-order steps', async () => {
    const first = request.agent(app)
    await register(first, 'one@boq.test', 'User One')
    const created = await first.post('/api/jobs').send({ projectName: 'Chennai House' })
    expect(created.status).toBe(201)
    const jobId = created.body.data._id

    const second = request.agent(app)
    await register(second, 'two@boq.test', 'User Two')
    expect((await second.get(`/api/jobs/${jobId}`)).status).toBe(404)
    expect((await second.delete(`/api/jobs/${jobId}`)).status).toBe(404)

    expect((await first.post(`/api/jobs/${jobId}/calculate`)).status).toBe(409)
    expect((await first.get(`/api/jobs/${jobId}/boq`)).status).toBe(409)
    expect((await first.get(`/api/jobs/${jobId}/export`)).status).toBe(409)
  })

  test('runs full manual flow through confirm, constraints warnings, calculate, boq, chat, and csv export', async () => {
    const agent = request.agent(app)
    await register(agent)

    const created = await agent.post('/api/jobs').send({ projectName: 'Madurai Villa' })
    const jobId = created.body.data._id

    const manual = await agent.put(`/api/jobs/${jobId}/rooms`).send({
      rooms: [
        {
          roomName: 'Master Bedroom',
          lengthFt: 12,
          widthFt: 10,
          ceilingHeightFt: 10,
          wallThicknessFt: 0.75,
          doorCount: 1,
          windowCount: 2,
          exceptionText: 'no plaster here',
        },
      ],
    })
    expect(manual.status).toBe(200)
    expect(manual.body.data.status).toBe('rooms_manual')
    expect(manual.body.data.rooms[0].roomType).toBe('bedroom')

    expect((await agent.post(`/api/jobs/${jobId}/calculate`)).status).toBe(409)

    const confirmed = await agent.patch(`/api/jobs/${jobId}/rooms/confirm`).send({
      rooms: manual.body.data.rooms,
    })
    expect(confirmed.status).toBe(200)
    expect(confirmed.body.data.status).toBe('rooms_confirmed')
    expect(confirmed.body.data.rooms[0].confirmed).toBe(true)

    const constraints = await agent.patch(`/api/jobs/${jobId}/constraints`).send({
      budgetCap: 50000,
      materialOverrides: [{ materialName: 'flooring_vitrified_tile', grade: 'marble_luxury' }],
    })
    expect(constraints.status).toBe(200)
    expect(constraints.body.data.warnings.length).toBe(2)

    const calculated = await agent.post(`/api/jobs/${jobId}/calculate`)
    expect(calculated.status).toBe(200)
    expect(calculated.body.data.status).toBe('calculated')
    expect(calculated.body.data.totalCost).toBeGreaterThan(0)
    expect(calculated.body.data.sheetStatus).toBe('synced')
    expect(calculated.body.data.rooms[0].materials.some((m) => m.materialName === 'cement_plaster')).toBe(false)
    expect(calculated.body.data.notes.some((n) => /provisional/i.test(n))).toBe(true)

    const boq = await agent.get(`/api/jobs/${jobId}/boq`)
    expect(boq.status).toBe(200)
    expect(boq.body.data.totalCost).toBe(calculated.body.data.totalCost)

    const chatAdjust = await agent.post(`/api/jobs/${jobId}/chat`).send({
      message: 'Set budget to 5 lakh and use economy tiles',
    })
    expect(chatAdjust.status).toBe(200)
    expect(chatAdjust.body.data.intent).toBe('adjust_constraints')
    expect(chatAdjust.body.data.newCalculationRequired).toBe(false)
    expect(chatAdjust.body.data.boq.budgetCap).toBe(500000)

    const chatModify = await agent.post(`/api/jobs/${jobId}/chat`).send({
      message: 'Add a new kitchen room',
    })
    expect(chatModify.status).toBe(200)
    expect(chatModify.body.data.newCalculationRequired).toBe(true)

    const exported = await agent.get(`/api/jobs/${jobId}/export`)
    expect(exported.status).toBe(200)
    expect(exported.headers['content-type']).toContain('text/csv')
    expect(exported.text).toContain('Master Bedroom')
    expect(exported.text).toContain('Grand Total')
  })
})
