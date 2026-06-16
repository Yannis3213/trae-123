import jwt from 'jsonwebtoken';
import type { Role } from '../types.js';

export const JWT_SECRET = 'housekeeping-platform-secret-key-2024';

export interface JwtPayload {
  userId: number;
  username: string;
  name: string;
  role: Role;
  city?: string;
}

export function generateToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as JwtPayload;
  } catch {
    return null;
  }
}
