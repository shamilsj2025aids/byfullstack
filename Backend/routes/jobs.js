import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import {
  calculateJob,
  chatOnJob,
  confirmRooms,
  createJob,
  deleteJob,
  detectRooms,
  exportBoqCsv,
  exportBoqExcel,
  exportBoqPdf,
  getBoq,
  getJob,
  listJobs,
  setConstraints,
  setManualRooms,
  syncSheet,
} from '../controllers/jobController.js'
import { requireAuth } from '../middleware/auth.js'
import { planUpload } from '../middleware/planUpload.js'

const router = Router()

const aiRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  keyGenerator: (req) => String(req.user?._id || 'anonymous'),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'AI requests are limited to 10 per minute. Please try again shortly.' },
})

router.use(requireAuth)

router.get('/', listJobs)
router.post('/', createJob)
router.get('/:id', getJob)
router.delete('/:id', deleteJob)
router.post('/:id/detect-rooms', aiRateLimit, planUpload.single('plan'), detectRooms)
router.put('/:id/rooms', setManualRooms)
router.patch('/:id/rooms/confirm', confirmRooms)
router.patch('/:id/constraints', setConstraints)
router.post('/:id/calculate', calculateJob)
router.get('/:id/boq', getBoq)
router.get('/:id/export', exportBoqCsv)
router.get('/:id/export/excel', exportBoqExcel)
router.get('/:id/export/pdf', exportBoqPdf)
router.post('/:id/sheet', syncSheet)
router.post('/:id/chat', aiRateLimit, chatOnJob)

export default router
