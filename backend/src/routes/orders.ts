import { Router } from 'express';
import { authMiddleware } from '@middleware/auth';

const router = Router();

// All routes require authentication
router.use(authMiddleware);

// @route   GET /api/orders
// @desc    Get merchant orders
// @access  Private
router.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Get orders endpoint - to be implemented',
    data: { merchantId: req.merchantId }
  });
});

// @route   PUT /api/orders/:id/status
// @desc    Update order status
// @access  Private
router.put('/:id/status', (req, res) => {
  res.json({
    success: true,
    message: 'Update order status endpoint - to be implemented'
  });
});

export default router;