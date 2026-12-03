import { Router } from 'express';
import { requirePermission } from '../auth.js';
import { AuditLog } from '../models.js';

export const auditRouter = Router();

auditRouter.get('/', requirePermission('audit:read'), async (_req, res) => {
  const logs = await AuditLog.find()
    .populate('actorId', 'name firstName lastName email role')
    .sort({ createdAt: -1 })
    .limit(250);
  return res.json(logs);
});
