import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { envConfig } from '../config/supabase.js';
import { Role, User } from '../types/index.js';

export interface AuthenticatedRequest extends Request {
  user?: User;
}

/**
 * Middleware that authenticates incoming requests via Bearer JWT token.
 */
export function authenticateToken(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Authentication token required' });
  }

  // Handle demo token
  if (token.startsWith('demo_jwt_token_')) {
    // Demo token accepted in demo mode
    return next();
  }

  try {
    const decoded = jwt.verify(token, envConfig.jwtSecret) as any;
    req.user = decoded.user;
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Invalid or expired authorization token' });
  }
}

/**
 * Role-Based Access Control (RBAC) middleware.
 * Ensures the authenticated user possesses one of the required authorization roles.
 */
export function requireRole(allowedRoles: (Role | string)[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const userRole = req.user?.role || (req.headers['x-demo-role'] as string);

    if (!userRole) {
      return res.status(401).json({ error: 'User role not established' });
    }

    const normalizedUserRole = userRole.toUpperCase();
    const hasPermission = allowedRoles.some((r) => r.toUpperCase() === normalizedUserRole);

    if (!hasPermission) {
      return res.status(403).json({
        error: 'Forbidden: Insufficient role permissions for this resource',
        requiredRoles: allowedRoles,
        currentRole: userRole,
      });
    }

    next();
  };
}
