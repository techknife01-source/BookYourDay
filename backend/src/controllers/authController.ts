import { Request, Response } from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { generateToken } from '../utils/jwtUtils.js';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { UserModel } from '../models/User.js';
import { getDatabaseStatus } from '../config/database.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEMO_EMAILS = ['alex.mercer@example.com', 'partner@bookyourday.com', 'admin@bookyourday.com'];

function formatSafeUser(user: any) {
  return {
    id: user._id ? user._id.toString() : String(user.id || ''),
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    role: user.role,
    status: user.status || 'ACTIVE',
    walletBalance: user.walletBalance || 0,
    isMemberPlus: Boolean(user.isMemberPlus),
    savedCity: user.savedCity || 'Asansol',
    wishlist: Array.isArray(user.wishlist) ? user.wishlist : []
  };
}

export class AuthController {
  /**
   * POST /api/auth/register
   * Register a new user account with secure password hashing.
   * Role is strictly 'user'; elevated roles cannot be self-assigned during registration.
   */
  static async register(req: Request, res: Response) {
    const { name, email, password, phone, savedCity = 'Asansol' } = req.body || {};

    if (!email || !password || !name || typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Name, email, and password are required for registration.',
        error: { code: 'MISSING_FIELDS' }
      });
    }

    const cleanName = name.trim();
    const cleanEmail = email.toLowerCase().trim();

    if (!cleanName) {
      return res.status(400).json({
        success: false,
        message: 'Full name cannot be empty.',
        error: { code: 'INVALID_NAME' }
      });
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.',
        error: { code: 'INVALID_EMAIL' }
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.',
        error: { code: 'WEAK_PASSWORD' }
      });
    }

    if (getDatabaseStatus() !== 'connected') {
      return res.status(503).json({
        success: false,
        message: 'Database service unavailable. Cannot complete registration right now.',
        error: { code: 'DATABASE_UNAVAILABLE' }
      });
    }

    try {
      const existingUser = await (UserModel as any).findOne({ email: cleanEmail });
      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: 'An account with this email address already exists. Please log in.',
          error: { code: 'EMAIL_EXISTS' }
        });
      }

      const passwordHash = await bcrypt.hash(password, 10);

      // Ordinary registration ALWAYS creates a standard 'user' account
      const newUser = await (UserModel as any).create({
        name: cleanName,
        email: cleanEmail,
        passwordHash,
        phone: typeof phone === 'string' ? phone.trim() : '',
        role: 'user',
        status: 'ACTIVE',
        walletBalance: 250,
        isMemberPlus: false,
        savedCity: typeof savedCity === 'string' && savedCity.trim() ? savedCity.trim() : 'Asansol',
        wishlist: [],
        createdAt: new Date()
      });

      const userId = newUser._id.toString();
      const token = generateToken({
        userId,
        email: newUser.email,
        role: newUser.role
      });

      const safeUserData = formatSafeUser(newUser);

      return res.status(201).json({
        success: true,
        message: 'Registration successful! Welcome to Book Your Day.',
        token,
        user: safeUserData,
        data: {
          user: safeUserData,
          token
        }
      });
    } catch (error: any) {
      if (error?.code === 11000) {
        return res.status(409).json({
          success: false,
          message: 'An account with this email address already exists. Please log in.',
          error: { code: 'EMAIL_EXISTS' }
        });
      }

      return res.status(500).json({
        success: false,
        message: 'Registration failed. Please try again.',
        error: { code: 'REGISTRATION_ERROR', details: error?.message }
      });
    }
  }

  /**
   * POST /api/auth/login
   * Authenticate with email and password.
   * Never auto-creates accounts for arbitrary emails or when DB is unavailable.
   */
  static async login(req: Request, res: Response) {
    const { email, password, phone } = req.body || {};

    const cleanEmail = typeof email === 'string' ? email.toLowerCase().trim() : '';
    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';

    if (!cleanEmail && !cleanPhone) {
      return res.status(400).json({
        success: false,
        message: 'Email or phone number is required.',
        error: { code: 'MISSING_CREDENTIALS', details: 'Email or Phone is required' }
      });
    }

    if (cleanEmail && !EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid email address.',
        error: { code: 'INVALID_EMAIL' }
      });
    }

    if (!password || typeof password !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Password is required to sign in.',
        error: { code: 'MISSING_PASSWORD', details: 'Password is required' }
      });
    }

    if (getDatabaseStatus() !== 'connected') {
      return res.status(503).json({
        success: false,
        message: 'Authentication service unavailable: database connection is offline.',
        error: { code: 'DATABASE_UNAVAILABLE' }
      });
    }

    try {
      const lookupClauses: any[] = [];
      if (cleanEmail) lookupClauses.push({ email: cleanEmail });
      if (cleanPhone) lookupClauses.push({ phone: cleanPhone });

      let user: any = await (UserModel as any).findOne(
        lookupClauses.length === 1 ? lookupClauses[0] : { $or: lookupClauses }
      );

      if (user) {
        if (user.status === 'SUSPENDED' || user.status === 'DEACTIVATED') {
          return res.status(403).json({
            success: false,
            message: 'Your account is suspended or deactivated. Please contact support.',
            error: { code: 'ACCOUNT_DISABLED' }
          });
        }

        if (!user.passwordHash) {
          return res.status(401).json({
            success: false,
            message: 'Invalid account credentials. Please contact support or re-register.',
            error: { code: 'INVALID_CREDENTIALS' }
          });
        }

        const passwordMatches = await bcrypt.compare(password, user.passwordHash);
        if (!passwordMatches) {
          return res.status(401).json({
            success: false,
            message: 'Invalid password. Please verify your credentials.',
            error: { code: 'INVALID_CREDENTIALS' }
          });
        }
      } else {
        // Non-production convenience bootstrap strictly for the 3 official demo accounts ONLY
        const isProduction = process.env.NODE_ENV === 'production';
        if (!isProduction && cleanEmail && DEMO_EMAILS.includes(cleanEmail) && password === 'password123') {
          const passwordHash = await bcrypt.hash('password123', 10);
          const userRole = cleanEmail === 'admin@bookyourday.com' ? 'admin' : cleanEmail.includes('partner') ? 'partner' : 'user';
          const demoName = cleanEmail.includes('admin') ? 'System Admin' : cleanEmail.includes('partner') ? 'Grand Cineplex Partner' : 'Alex Mercer';

          user = await (UserModel as any).create({
            name: demoName,
            email: cleanEmail,
            passwordHash,
            phone: userRole === 'admin' ? '+91 9000000000' : userRole === 'partner' ? '+91 9832100000' : '+91 9876543210',
            role: userRole,
            status: 'ACTIVE',
            walletBalance: userRole === 'admin' ? 50000 : userRole === 'partner' ? 12500 : 2500,
            isMemberPlus: true,
            savedCity: 'Asansol',
            wishlist: []
          });
        } else {
          return res.status(401).json({
            success: false,
            message: 'No account found with these credentials. Please check your email or register.',
            error: { code: 'USER_NOT_FOUND', details: 'No registered user matches the provided credentials' }
          });
        }
      }

      const userId = user._id.toString();
      const token = generateToken({
        userId,
        email: user.email,
        role: user.role
      });

      const safeUserData = formatSafeUser(user);

      return res.json({
        success: true,
        message: `Welcome back, ${safeUserData.name}!`,
        token,
        user: safeUserData,
        data: {
          user: safeUserData,
          token
        }
      });
    } catch (error: any) {
      return res.status(500).json({
        success: false,
        message: 'Authentication failed. Please try again.',
        error: { code: 'AUTH_ERROR', details: error?.message }
      });
    }
  }

  /**
   * POST /api/auth/logout
   * Acknowledge client logout
   */
  static async logout(_req: Request, res: Response) {
    return res.json({
      success: true,
      message: 'Signed out successfully.'
    });
  }

  /**
   * GET /api/auth/me
   * Return the authoritative authenticated user profile from MongoDB
   */
  static async getMe(req: Request, res: Response) {
    const authReq = req as AuthRequest;
    const userId = authReq.user?.userId;
    const email = authReq.user?.email;

    if (!userId && !email) {
      return res.status(401).json({
        success: false,
        message: 'Invalid token payload',
        error: { code: 'UNAUTHORIZED', details: 'No user ID in token' }
      });
    }

    if (getDatabaseStatus() !== 'connected') {
      return res.status(503).json({
        success: false,
        message: 'Database service unavailable.',
        error: { code: 'DATABASE_UNAVAILABLE' }
      });
    }

    try {
      let user = null;
      if (userId && mongoose.isValidObjectId(userId)) {
        user = await (UserModel as any).findById(userId);
      }
      if (!user && email) {
        user = await (UserModel as any).findOne({ email: email.toLowerCase() });
      }

      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'Authenticated user profile not found',
          error: { code: 'USER_NOT_FOUND', details: 'User not found in MongoDB' }
        });
      }

      if (user.status === 'SUSPENDED' || user.status === 'DEACTIVATED') {
        return res.status(403).json({
          success: false,
          message: 'Your account is suspended or deactivated. Please contact support.',
          error: { code: 'ACCOUNT_DISABLED' }
        });
      }

      const safeUserData = formatSafeUser(user);

      return res.json({
        success: true,
        user: safeUserData,
        data: safeUserData
      });
    } catch (error: any) {
      return res.status(500).json({
        success: false,
        message: 'Failed to verify session',
        error: { code: 'AUTH_VERIFY_ERROR', details: error?.message }
      });
    }
  }
}
