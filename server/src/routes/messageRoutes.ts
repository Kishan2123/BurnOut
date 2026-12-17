import { Router } from 'express';
import {
  AuthenticatedRequest,
  authenticateToken,
  requireRole,
} from '../middleware/authMiddleware.js';
import {
  internalMessageRepository,
  InternalMessageError,
} from '../repositories/internalMessageRepository.js';

export const messageRouter = Router();

// All internal messaging endpoints require a verified signed JWT
messageRouter.use(authenticateToken);

// GET /api/messages/recipients - Company HR only: load actual Team Leaders and Teams from Supabase
messageRouter.get('/recipients', requireRole(['hr']), async (_req: AuthenticatedRequest, res) => {
  try {
    const data = await internalMessageRepository.getTeamLeaderRecipients();
    res.json(data);
  } catch (err: any) {
    const status = err instanceof InternalMessageError ? err.statusCode : 500;
    res.status(status).json({ error: err.message });
  }
});

// GET /api/messages - HR sees sent messages; Team Leader sees ONLY messages addressed to them or their team
messageRouter.get('/', requireRole(['hr', 'team_leader']), async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Authenticated user required' });
    }
    const result = await internalMessageRepository.getMessagesForUser(req.user);
    res.json(result);
  } catch (err: any) {
    const status = err instanceof InternalMessageError ? err.statusCode : 500;
    res.status(status).json({ error: err.message });
  }
});

// POST /api/messages - Company HR only: send internal message to a Team Leader (persisted to Supabase)
messageRouter.post('/', requireRole(['hr']), async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Authenticated user required' });
    }

    // Strictly derive sender identity from verified JWT req.user; ignore any sender fields in req.body
    const { recipientUserId, teamId, subject, messageContent } = req.body as {
      recipientUserId?: string | null;
      teamId?: string;
      subject?: string;
      messageContent?: string;
    };

    if (!teamId || !teamId.trim()) {
      return res.status(400).json({ error: 'Team selection is required.' });
    }
    if (!subject || !subject.trim()) {
      return res.status(400).json({ error: 'Message subject is required.' });
    }
    if (!messageContent || !messageContent.trim()) {
      return res.status(400).json({ error: 'Message content is required.' });
    }

    const saved = await internalMessageRepository.createMessage({
      sender: req.user,
      recipientUserId: recipientUserId || null,
      teamId: teamId.trim(),
      subject: subject.trim(),
      messageContent: messageContent.trim(),
    });

    res.status(201).json({
      success: true,
      message: saved,
    });
  } catch (err: any) {
    const status = err instanceof InternalMessageError ? err.statusCode : 500;
    res.status(status).json({ error: err.message });
  }
});

// PATCH /api/messages/:id/read - Team Leader only: mark an authorized message as read
messageRouter.patch('/:id/read', requireRole(['team_leader']), async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Authenticated user required' });
    }
    const updated = await internalMessageRepository.markAsRead(req.params.id, req.user);
    res.json({
      success: true,
      message: updated,
    });
  } catch (err: any) {
    const status = err instanceof InternalMessageError ? err.statusCode : 500;
    res.status(status).json({ error: err.message });
  }
});
