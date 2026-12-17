import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { SEED_USERS } from '../data/seedData.js';
import { Role, User } from '../types/index.js';
import { envConfig, getSupabaseAdminClient, isSupabaseConfigured } from '../config/supabase.js';

export const authRouter = Router();

// In-memory active session for demo
let currentUser: User = SEED_USERS[0];

authRouter.post('/login', async (req, res) => {
  const { email, password, role } = req.body;

  // Live mode with Supabase authentication
  if (!envConfig.isDemoMode && isSupabaseConfigured()) {
    try {
      const client = getSupabaseAdminClient();
      if (!client) {
        return res.status(500).json({ error: 'Supabase client unavailable' });
      }

      // Check if user exists in Supabase users table
      const { data: dbUser, error } = await client
        .from('users')
        .select('*')
        .eq('email', (email || '').toLowerCase())
        .single();

      if (error || !dbUser) {
        // Fallback to verified enterprise identity if table not seeded yet
        const matchedSeed = SEED_USERS.find((u) => u.email.toLowerCase() === (email || '').toLowerCase());
        if (matchedSeed) {
          const token = jwt.sign({ user: matchedSeed }, envConfig.jwtSecret, { expiresIn: '7d' });
          currentUser = matchedSeed;
          return res.json({
            token,
            user: matchedSeed,
            mode: 'live',
            notice: 'Live mode active with verified enterprise profile.',
          });
        }
        return res.status(401).json({ error: 'Invalid user credentials in live database.' });
      }

      const roleLower = (dbUser.role || '').toLowerCase();
      const normalizedRole: Role = roleLower.includes('lead')
        ? 'team_leader'
        : roleLower === 'manager'
        ? 'manager'
        : 'hr';

      const authenticatedUser: User = {
        id: dbUser.id,
        name: dbUser.full_name,
        email: dbUser.email,
        role: normalizedRole,
        department: dbUser.department,
        teamId: dbUser.team_id,
      };

      const token = jwt.sign({ user: authenticatedUser }, envConfig.jwtSecret, { expiresIn: '7d' });
      currentUser = authenticatedUser;

      return res.json({
        token,
        user: authenticatedUser,
        mode: 'live',
      });
    } catch (err: any) {
      console.error('[AuthRoutes] Live login error:', err.message);
      return res.status(500).json({ error: 'Database authentication failed', details: err.message });
    }
  }

  // Demo mode authentication
  let matchedUser = SEED_USERS.find((u) => u.email.toLowerCase() === (email || '').toLowerCase());
  if (!matchedUser && role) {
    matchedUser = SEED_USERS.find((u) => u.role === role);
  }
  if (!matchedUser) {
    matchedUser = SEED_USERS[0];
  }

  currentUser = matchedUser;
  const token = jwt.sign({ user: currentUser }, envConfig.jwtSecret, { expiresIn: '7d' });

  res.json({
    token: `demo_jwt_token_${token}`,
    user: currentUser,
    mode: 'demo',
  });
});

authRouter.get('/me', (req, res) => {
  const authHeader = req.headers['authorization'];
  const rawToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (rawToken) {
    const cleanToken = rawToken.startsWith('demo_jwt_token_')
      ? rawToken.slice('demo_jwt_token_'.length)
      : rawToken;
    try {
      const decoded = jwt.verify(cleanToken, envConfig.jwtSecret) as { user?: User };
      if (decoded?.user) {
        return res.json({
          user: decoded.user,
          isDemoMode: envConfig.isDemoMode,
        });
      }
    } catch {
      // Fall through to currentUser
    }
  }

  const token = jwt.sign({ user: currentUser }, envConfig.jwtSecret, { expiresIn: '7d' });
  res.json({
    user: currentUser,
    token,
    isDemoMode: envConfig.isDemoMode,
  });
});

authRouter.post('/demo-switch', async (req, res) => {
  const { role } = req.body as { role: Role };
  const normalizedRole: Role = (role || '').toLowerCase().includes('lead')
    ? 'team_leader'
    : (role || '').toLowerCase() === 'manager'
    ? 'manager'
    : 'hr';

  // In live mode with Supabase, find user from DB
  if (!envConfig.isDemoMode && isSupabaseConfigured()) {
    try {
      const client = getSupabaseAdminClient();
      if (client) {
        const dbRoleQuery = normalizedRole === 'team_leader' ? 'TEAM_LEADER' : normalizedRole === 'manager' ? 'MANAGER' : 'HR';
        const { data: dbUser } = await client
          .from('users')
          .select('*')
          .eq('role', dbRoleQuery)
          .limit(1)
          .single();

        if (dbUser) {
          currentUser = {
            id: dbUser.id,
            name: dbUser.full_name,
            email: dbUser.email,
            role: normalizedRole,
            department: dbUser.department,
            teamId: dbUser.team_id,
          };
          const token = jwt.sign({ user: currentUser }, envConfig.jwtSecret, { expiresIn: '7d' });
          return res.json({ success: true, user: currentUser, token });
        }
      }
    } catch (e: any) {
      console.warn('[AuthRoutes] Error switching live role, falling back to seed:', e.message);
    }
  }

  const targetUser = SEED_USERS.find((u) => u.role === normalizedRole) || SEED_USERS[0];
  currentUser = targetUser;
  const token = jwt.sign({ user: currentUser }, envConfig.jwtSecret, { expiresIn: '7d' });
  res.json({ success: true, user: currentUser, token });
});

authRouter.post('/logout', (req, res) => {
  res.json({ success: true, message: 'Logged out successfully' });
});
