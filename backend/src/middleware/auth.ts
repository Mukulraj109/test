import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { Merchant } from '@models/Merchant';

// Extend Request interface to include merchantId
declare global {
  namespace Express {
    interface Request {
      merchantId?: string;
      merchant?: any;
    }
  }
}

export const authMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Get token from header
    const authHeader = req.header('Authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'No token provided, authorization denied'
      });
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback-secret') as any;
    
    // Find merchant
    const merchant = await Merchant.findById(decoded.merchantId);
    if (!merchant) {
      return res.status(401).json({
        success: false,
        message: 'Token is not valid - merchant not found'
      });
    }

    // Check if merchant is active
    if (!merchant.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Account is deactivated'
      });
    }

    // Add merchant to request
    req.merchantId = decoded.merchantId;
    req.merchant = merchant;
    next();
  } catch (error: any) {
    console.error('Auth middleware error:', error);
    
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Token is not valid'
      });
    }
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token has expired'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Authentication error'
    });
  }
};

// Optional auth middleware (doesn't fail if no token)
export const optionalAuthMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.header('Authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback-secret') as any;
      const merchant = await Merchant.findById(decoded.merchantId);
      
      if (merchant && merchant.isActive) {
        req.merchantId = decoded.merchantId;
        req.merchant = merchant;
      }
    }
    
    next();
  } catch (error) {
    // Continue without authentication if token is invalid
    next();
  }
};