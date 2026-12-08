import { Router } from 'express'
import { listRates, syncRates } from '../controllers/rateController.js'
import { requireAdmin, requireAuth } from '../middleware/auth.js'

const router = Router()

router.use(requireAuth)
router.get('/', listRates)
router.post('/sync', requireAdmin, syncRates)

export default router
