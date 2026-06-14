import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { CONFIG } from '../config/index.js';
import { AuthToken, UserRole } from '../types/index.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthToken;
    }
  }
}

export const authenticate = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: {
        type: 'PERMISSION_DENIED',
        message: '未提供认证令牌',
      },
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, CONFIG.JWT_SECRET) as AuthToken;
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      error: {
        type: 'PERMISSION_DENIED',
        message: '认证令牌无效或已过期',
      },
    });
  }
};

export const requireRole = (...roles: UserRole[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          type: 'PERMISSION_DENIED',
          message: '用户未认证',
        },
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: {
          type: 'PERMISSION_DENIED',
          message: `当前角色无此操作权限，需要角色: ${roles.join(', ')}`,
        },
      });
    }

    next();
  };
};
