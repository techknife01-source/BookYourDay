import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface TokenPayload {
  userId: string;
  email: string;
  role: 'user' | 'partner' | 'admin';
}

const VALID_ROLES = new Set(['user', 'partner', 'admin']);

export function generateToken(payload: TokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as any,
  });
}

export function verifyToken(token: string): TokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const trimmed = token.trim();
  if (!trimmed || trimmed === 'undefined' || trimmed === 'null') return null;

  try {
    const decoded = jwt.verify(trimmed, env.JWT_SECRET) as any;
    if (!decoded || typeof decoded !== 'object') return null;

    const userId = String(decoded.userId || decoded.id || '').trim();
    const email = String(decoded.email || '').trim().toLowerCase();
    const role = String(decoded.role || 'user').trim() as 'user' | 'partner' | 'admin';

    if (!userId || !email || !VALID_ROLES.has(role)) {
      return null;
    }

    return { userId, email, role };
  } catch {
    return null;
  }
}
