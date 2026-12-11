import { Router } from 'express'
import { listRates, syncRates } from '../controllers/rateController.js'
import { requireAuth, requireRole } from '../middleware/auth.js'

const router = Router()

router.use(requireAuth)
router.get('/', listRates)
router.post('/sync', requireRole('admin'), syncRates)

export default router
