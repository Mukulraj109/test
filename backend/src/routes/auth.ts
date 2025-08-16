import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Merchant } from '@models/Merchant';
import { authMiddleware } from '@middleware/auth';
import { validateRequest } from '@middleware/validation';
import Joi from 'joi';

const router = Router();

// Validation schemas
const registerSchema = Joi.object({
  businessName: Joi.string().required().min(2).max(100),
  ownerName: Joi.string().required().min(2).max(50),
  email: Joi.string().email().required(),
  password: Joi.string().min(6).required(),
  phone: Joi.string().required(),
  businessAddress: Joi.object({
    street: Joi.string().required(),
    city: Joi.string().required(),
    state: Joi.string().required(),
    zipCode: Joi.string().required(),
    country: Joi.string().required()
  }).required()
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required()
});

// @route   POST /api/auth/register
// @desc    Register a new merchant
// @access  Public
router.post('/register', validateRequest(registerSchema), async (req, res) => {
  try {
    const { businessName, ownerName, email, password, phone, businessAddress } = req.body;

    // Check if merchant already exists
    const existingMerchant = await Merchant.findOne({ email });
    if (existingMerchant) {
      return res.status(400).json({
        success: false,
        message: 'Merchant with this email already exists'
      });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Create merchant
    const merchant = new Merchant({
      businessName,
      ownerName,
      email,
      password: hashedPassword,
      phone,
      businessAddress,
      verificationStatus: 'pending'
    });

    await merchant.save();

    // Generate JWT token
    const token = jwt.sign(
      { merchantId: merchant._id },
      process.env.JWT_SECRET || 'fallback-secret',
      { expiresIn: '7d' }
    );

    res.status(201).json({
      success: true,
      message: 'Merchant registered successfully',
      data: {
        token,
        merchant: {
          id: merchant._id,
          businessName: merchant.businessName,
          ownerName: merchant.ownerName,
          email: merchant.email,
          verificationStatus: merchant.verificationStatus
        }
      }
    });
  } catch (error: any) {
    console.error('Registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Registration failed',
      error: error.message
    });
  }
});

// @route   POST /api/auth/login
// @desc    Login merchant
// @access  Public
router.post('/login', validateRequest(loginSchema), async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find merchant
    const merchant = await Merchant.findOne({ email }).select('+password');
    if (!merchant) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Check password
    const isPasswordValid = await bcrypt.compare(password, merchant.password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Update last login
    merchant.lastLogin = new Date();
    await merchant.save();

    // Generate JWT token
    const token = jwt.sign(
      { merchantId: merchant._id },
      process.env.JWT_SECRET || 'fallback-secret',
      { expiresIn: '7d' }
    );

    res.json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        merchant: {
          id: merchant._id,
          businessName: merchant.businessName,
          ownerName: merchant.ownerName,
          email: merchant.email,
          verificationStatus: merchant.verificationStatus,
          isActive: merchant.isActive
        }
      }
    });
  } catch (error: any) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Login failed',
      error: error.message
    });
  }
});

// @route   GET /api/auth/me
// @desc    Get current merchant
// @access  Private
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const merchant = await Merchant.findById(req.merchantId);
    if (!merchant) {
      return res.status(404).json({
        success: false,
        message: 'Merchant not found'
      });
    }

    res.json({
      success: true,
      data: {
        merchant: {
          id: merchant._id,
          businessName: merchant.businessName,
          ownerName: merchant.ownerName,
          email: merchant.email,
          phone: merchant.phone,
          businessAddress: merchant.businessAddress,
          verificationStatus: merchant.verificationStatus,
          isActive: merchant.isActive,
          createdAt: merchant.createdAt
        }
      }
    });
  } catch (error: any) {
    console.error('Get merchant error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get merchant data',
      error: error.message
    });
  }
});

// @route   POST /api/auth/logout
// @desc    Logout merchant (client-side token removal)
// @access  Private
router.post('/logout', authMiddleware, (req, res) => {
  res.json({
    success: true,
    message: 'Logout successful'
  });
});

export default router;