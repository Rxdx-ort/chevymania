import { IncomingMessage, ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from './app.js';
import { signToken } from './auth.js';
import { AuditLog, SystemRole, User, Workshop } from './models.js';

const ownerToken = signToken({
  _id: '507f1f77bcf86cd799439011',
  role: 'OWNER',
  firstName: 'Propietario',
  lastName: 'Demo',
});

const guestToken = signToken({
  _id: '507f1f77bcf86cd799439012',
  role: 'GUEST',
  firstName: 'Invitado',
  lastName: 'Demo',
});

async function invokeApp(
  method: string,
  path: string,
  options: { token?: string; body?: unknown } = {},
): Promise<{ status: number; body: unknown }> {
  const reqSocket = new PassThrough();
  Object.assign(reqSocket, { remoteAddress: '127.0.0.1' });

  const req = new IncomingMessage(reqSocket as unknown as Socket);
  req.method = method;
  req.url = path;
  req.headers = { host: 'localhost' };

  if (options.token) {
    req.headers.authorization = `Bearer ${options.token}`;
  }

  if (options.body !== undefined) {
    const serialized = JSON.stringify(options.body);
    req.headers['content-type'] = 'application/json';
    req.headers['content-length'] = String(Buffer.byteLength(serialized));
    req.push(serialized);
  }
  req.push(null);

  const resSocket = new PassThrough();
  const chunks: Buffer[] = [];
  resSocket.on('data', chunk => chunks.push(Buffer.from(chunk)));

  const res = new ServerResponse(req);
  res.assignSocket(resSocket as unknown as Socket);

  await new Promise<void>((resolve, reject) => {
    res.on('finish', () => resolve());
    res.on('error', reject);
    app(req, res);
  });

  const raw = Buffer.concat(chunks).toString('utf8');
  const separatorIndex = raw.indexOf('\r\n\r\n');
  const rawBody = separatorIndex >= 0 ? raw.slice(separatorIndex + 4) : raw;

  return {
    status: res.statusCode,
    body: rawBody ? JSON.parse(rawBody) : undefined,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('API HTTP contratos y seguridad', () => {
  it('responde ok en /api/health sin autenticación', async () => {
    const response = await invokeApp('GET', '/api/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('requiere token en rutas protegidas', async () => {
    const response = await invokeApp('GET', '/api/vehicles');
    expect(response.status).toBe(401);
  });

  it('impide a GUEST consultar roles o ubicaciones', async () => {
    const rolesRes = await invokeApp('GET', '/api/roles', { token: guestToken });
    expect(rolesRes.status).toBe(403);

    const locRes = await invokeApp('GET', '/api/locations?postalCode=01000', {
      token: guestToken,
    });
    expect(locRes.status).toBe(403);
  });

  it('permite a OWNER consultar ubicaciones, roles y talleres', async () => {
    vi.spyOn(SystemRole, 'find').mockReturnValue({
      sort: vi.fn().mockResolvedValue([{ _id: '1', name: 'Asesor', status: 1 }]),
    } as never);
    vi.spyOn(Workshop, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        sort: vi.fn().mockResolvedValue([]),
      }),
    } as never);

    const locRes = await invokeApp('GET', '/api/locations?postalCode=64000', {
      token: ownerToken,
    });
    expect(locRes.status).toBe(200);
    expect(locRes.body).toEqual([
      {
        postalCode: '64000',
        state: 'Nuevo León',
        municipality: 'Monterrey',
        colony: 'Centro',
      },
    ]);

    const rolesRes = await invokeApp('GET', '/api/roles', { token: ownerToken });
    expect(rolesRes.status).toBe(200);

    const workshopsRes = await invokeApp('GET', '/api/workshops', { token: ownerToken });
    expect(workshopsRes.status).toBe(200);
    expect(workshopsRes.body).toEqual([]);
  });

  it('rechaza identificadores ObjectId inválidos con 400', async () => {
    const response = await invokeApp('GET', '/api/users/id-no-valido', { token: ownerToken });
    expect(response.status).toBe(400);
  });

  it('no registra passwordHash en AuditLog al actualizar un usuario', async () => {
    const targetUser = {
      id: '507f1f77bcf86cd799439022',
      firstName: 'María',
      lastName: 'Pérez',
      name: 'María Pérez',
      email: 'maria@chevymania.local',
      role: 'RECEPTIONIST',
      status: 'ACTIVE',
      save: vi.fn().mockResolvedValue(undefined),
    };

    vi.spyOn(User, 'findById').mockReturnValue({
      select: vi.fn().mockResolvedValue(targetUser),
    } as never);
    const auditSpy = vi.spyOn(AuditLog, 'create').mockResolvedValue({} as never);

    const response = await invokeApp('PATCH', `/api/users/${targetUser.id}`, {
      token: ownerToken,
      body: { firstName: 'Ana' },
    });

    expect(response.status).toBe(200);
    expect(auditSpy).toHaveBeenCalledTimes(1);
    const logged = auditSpy.mock.calls[0]?.[0] as { before?: Record<string, unknown> };
    expect(logged.before).not.toHaveProperty('passwordHash');
  });
});
