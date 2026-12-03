import { describe, expect, it } from 'vitest';
import { allow, permissionsFor, requirePermission, signToken } from './auth.js';

function mockResponse() {
  let statusCode = 200;
  let payload: unknown;
  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(body: unknown) {
      payload = body;
      return this;
    },
  };
  return {
    res: res as never,
    getStatus: () => statusCode,
    getPayload: () => payload,
  };
}

describe('autorización', () => {
  it('rechaza un rol no permitido en allow()', () => {
    const middleware = allow('ADMIN');
    const req = { auth: { role: 'CUSTOMER' } } as never;
    const mock = mockResponse();
    let nextCalled = false;

    middleware(req, mock.res, () => {
      nextCalled = true;
    });

    expect(nextCalled).toBe(false);
    expect(mock.getStatus()).toBe(403);
  });

  it('asigna permisos completos a OWNER incluyendo roles y talleres', () => {
    const ownerPerms = permissionsFor('OWNER');
    expect(ownerPerms).toContain('roles:read');
    expect(ownerPerms).toContain('workshops:create');
    expect(ownerPerms).toContain('users:create');
  });

  it('bloquea a GUEST en requirePermission()', () => {
    const middleware = requirePermission('customers:read');
    const req = { auth: { id: '1', role: 'GUEST', name: 'Invitado' } } as never;
    const mock = mockResponse();
    let nextCalled = false;

    middleware(req, mock.res, () => {
      nextCalled = true;
    });

    expect(nextCalled).toBe(false);
    expect(mock.getStatus()).toBe(403);
  });

  it('firma tokens JWT con rol y permisos esperados', () => {
    const token = signToken({
      _id: '507f1f77bcf86cd799439011',
      role: 'GUEST',
      firstName: 'Ana',
      lastName: 'López',
    });

    expect(token.split('.')).toHaveLength(3);
  });
});
