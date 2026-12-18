import { Request, Response, NextFunction, RequestHandler } from 'express';
import mongoose from 'mongoose';
import { verifyToken, TokenPayload } from '../utils/jwtUtils.js';
import { UserModel } from '../models/User.js';
import { getDatabaseStatus } from '../config/database.js';

export interface AuthRequest extends Request {
  user?: TokenPayload;
}

export const authenticate: RequestHandler = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ success: false, message: 'Authentication required. Missing token.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);

  if (!payload) {
    res.status(401).json({ success: false, message: 'Invalid or expired authentication token.' });
    return;
  }

  if (getDatabaseStatus() !== 'connected') {
    res.status(503).json({
      success: false,
      message: 'Authentication service unavailable: database connection is not ready.'
    });
    return;
  }

  try {
    let dbUser: any = null;
    if (mongoose.isValidObjectId(payload.userId)) {
      dbUser = await UserModel.findById(payload.userId).select('status role email');
    } else if (payload.email) {
      dbUser = await UserModel.findOne({ email: payload.email.toLowerCase() }).select('status role email');
    }

    if (!dbUser) {
      res.status(401).json({
        success: false,
        message: 'Account not found or session no longer valid. Please sign in again.'
      });
      return;
    }

    if (dbUser.status === 'SUSPENDED' || dbUser.status === 'DEACTIVATED') {
      res.status(403).json({
        success: false,
        message: 'Your account is suspended or deactivated. Please contact support.'
      });
      return;
    }

    // Use authoritative role and email from MongoDB rather than untrusted/stale JWT claims
    (req as AuthRequest).user = {
      userId: dbUser._id.toString(),
      email: dbUser.email,
      role: dbUser.role
    };
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Failed to validate session against database.'
    });
    return;
  }

  next();
};

export function requireRole(roles: Array<'user' | 'partner' | 'admin'>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const authReq = req as AuthRequest;
    if (!authReq.user || !roles.includes(authReq.user.role)) {
      res.status(403).json({ success: false, message: 'Access forbidden. Insufficient permissions.' });
      return;
    }
    next();
  };
}
