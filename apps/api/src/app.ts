import 'express-async-errors';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate } from './auth.js';
import { config } from './config.js';
import { User } from './models.js';
import { auditRouter } from './routes/audit.js';
import { authRouter } from './routes/auth.js';
import { customersRouter } from './routes/customers.js';
import { ordersRouter } from './routes/orders.js';
import { rolesRouter } from './routes/roles.js';
import { usersRouter } from './routes/users.js';
import { vehiclesRouter } from './routes/vehicles.js';
import { workshopsRouter } from './routes/workshops.js';

export const app = express();

app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: config.CLIENT_ORIGIN, credentials: false }));
app.use(express.json({ limit: '22mb' }));

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRouter);

app.use('/api', authenticate);
app.get('/api/me', async (req, res) => {
  const user = await User.findById(req.auth!.id).select('-passwordHash');
  return res.json(user);
});

app.use('/api/users', usersRouter);
app.use('/api/customers', customersRouter);
app.use('/api/vehicles', vehiclesRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/roles', rolesRouter);
app.use('/api', workshopsRouter);
app.use('/api/audit', auditRouter);

app.use(
  (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof z.ZodError) {
      return res.status(422).json({ error: 'Datos inválidos', details: err.flatten() });
    }
    if (err instanceof mongoose.Error.CastError) {
      return res.status(400).json({ error: 'Identificador inválido' });
    }
    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      return res.status(400).json({ error: 'JSON inválido' });
    }
    if (typeof err === 'object' && err && 'code' in err && (err as { code: number }).code === 11000) {
      return res.status(409).json({ error: 'Registro duplicado' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Error interno del servidor' });
  },
);
