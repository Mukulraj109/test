import { Router } from 'express';
import { authMiddleware } from '@middleware/auth';

const router = Router();

// All routes require authentication
router.use(authMiddleware);

// @route   GET /api/cashback
// @desc    Get cashback requests
// @access  Private
router.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Get cashback requests endpoint - to be implemented',
    data: { merchantId: req.merchantId }
  });
});

// @route   POST /api/cashback/:id/approve
// @desc    Approve cashback request
// @access  Private
router.post('/:id/approve', (req, res) => {
  res.json({
    success: true,
    message: 'Approve cashback endpoint - to be implemented'
  });
});

export default router;