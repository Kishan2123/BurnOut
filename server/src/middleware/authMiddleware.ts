import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { envConfig } from '../config/supabase.js';
import { Role, User } from '../types/index.js';

export interface AuthenticatedRequest extends Request {
  user?: User;
}

/**
 * Middleware that authenticates incoming requests via signed Bearer JWT token.
 * Rejects missing, tampered, or expired tokens; never trusts client-supplied role headers.
 */
export function authenticateToken(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers['authorization'];
  const rawToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!rawToken) {
    return res.status(401).json({ error: 'Authentication token required' });
  }

  const token = rawToken.startsWith('demo_jwt_token_')
    ? rawToken.slice('demo_jwt_token_'.length)
    : rawToken;

  try {
    const decoded = jwt.verify(token, envConfig.jwtSecret) as { user?: User };
    if (!decoded?.user?.id || !decoded?.user?.role) {
      return res.status(403).json({ error: 'Invalid authorization token payload' });
    }
    req.user = decoded.user;
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Invalid or expired authorization token' });
  }
}

/**
 * Role-Based Access Control (RBAC) middleware.
 * Strictly validates req.user.role from the verified JWT (never trusts request headers or body).
 */
export function requireRole(allowedRoles: (Role | string)[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const userRole = req.user?.role;

    if (!userRole) {
      return res.status(401).json({ error: 'Authenticated user role not established' });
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
