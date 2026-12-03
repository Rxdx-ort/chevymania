import { IncomingMessage, ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from './app.js';
import { permissionsFor, signToken } from './auth.js';
import { AuditLog, AuthChallenge, Customer, Order, User, Vehicle, Workshop } from './models.js';
import { hashPassword } from './password.js';
import * as mailer from './services/mailer.js';
import { generateOrderPdf } from './services/pdf.js';

const receptionistToken = signToken({
  _id: '507f1f77bcf86cd799439021',
  role: 'RECEPTIONIST',
  firstName: 'Laura',
  lastName: 'Recepción',
});

const advisorToken = signToken({
  _id: '507f1f77bcf86cd799439022',
  role: 'ADVISOR',
  firstName: 'Carlos',
  lastName: 'Asesor',
});

const technicianToken = signToken({
  _id: '507f1f77bcf86cd799439023',
  role: 'TECHNICIAN',
  firstName: 'Mario',
  lastName: 'Mecánico',
});

const customerToken = signToken({
  _id: '507f1f77bcf86cd799439024',
  role: 'CUSTOMER',
  firstName: 'Cliente',
  lastName: 'Demo',
});

async function invokeApp(
  method: string,
  path: string,
  options: { token?: string; body?: unknown } = {},
): Promise<{ status: number; body: unknown; rawBuffer?: Buffer }> {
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

  const raw = Buffer.concat(chunks);
  const sep = raw.indexOf('\r\n\r\n');
  const rawBody = sep >= 0 ? raw.subarray(sep + 4) : raw;
  const textBody = rawBody.toString('utf8');

  let parsed: unknown = textBody;
  try {
    parsed = textBody ? JSON.parse(textBody) : undefined;
  } catch {
    parsed = textBody;
  }

  return {
    status: res.statusCode,
    body: parsed,
    rawBuffer: rawBody,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('permisos diferenciados por actor del taller', () => {
  it('separa responsabilidades entre RECEPTIONIST, ADVISOR y TECHNICIAN', () => {
    const receptionist = permissionsFor('RECEPTIONIST');
    expect(receptionist).toContain('orders:create');
    expect(receptionist).toContain('orders:reception:update');
    expect(receptionist).not.toContain('orders:assign');
    expect(receptionist).not.toContain('orders:diagnose');

    const advisor = permissionsFor('ADVISOR');
    expect(advisor).toContain('orders:assign');
    expect(advisor).toContain('orders:deliver');
    expect(advisor).not.toContain('orders:diagnose');

    const technician = permissionsFor('TECHNICIAN');
    expect(technician).toContain('orders:diagnose');
    expect(technician).toContain('orders:authorize:record');
    expect(technician).not.toContain('orders:create');
    expect(technician).not.toContain('orders:deliver');
  });
});

describe('autenticación 2FA por código al correo', () => {
  it('solicita código OTP al iniciar sesión y entrega JWT tras verificar', async () => {
    const passwordHash = await hashPassword('Secret123!');
    let savedChallenge: {
      id: string;
      userId: string;
      codeHash: string;
      expiresAt: Date;
      attempts: number;
      maxAttempts: number;
      consumedAt?: Date;
      lastSentAt: Date;
      save: ReturnType<typeof vi.fn>;
    } | null = null;

    const userRecord = {
      id: '507f1f77bcf86cd799439031',
      _id: '507f1f77bcf86cd799439031',
      firstName: 'Mario',
      lastName: 'Técnico',
      name: 'Mario Técnico',
      email: 'mario@chevymania.local',
      passwordHash,
      role: 'TECHNICIAN' as const,
      status: 'ACTIVE' as const,
      active: true,
      lastLoginAt: undefined as Date | undefined,
      save: vi.fn().mockResolvedValue(undefined),
    };

    vi.spyOn(User, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue(userRecord),
    } as never);
    vi.spyOn(User, 'findById').mockResolvedValue(userRecord as never);
    vi.spyOn(AuditLog, 'create').mockResolvedValue({} as never);

    let capturedCode = '';
    vi.spyOn(mailer, 'sendTwoFactorCodeEmail').mockImplementation(async (_to, _name, code) => {
      capturedCode = code;
      return { messageId: 'otp-test' };
    });

    vi.spyOn(AuthChallenge, 'create').mockImplementation((async (doc: Record<string, unknown>) => {
      savedChallenge = {
        id: '507f1f77bcf86cd799439099',
        userId: String(doc.userId),
        codeHash: String(doc.codeHash),
        expiresAt: doc.expiresAt as Date,
        attempts: 0,
        maxAttempts: 5,
        lastSentAt: doc.lastSentAt as Date,
        save: vi.fn().mockResolvedValue(undefined),
      };
      return savedChallenge;
    }) as never);

    const loginRes = await invokeApp('POST', '/api/auth/login', {
      body: { email: 'mario@chevymania.local', password: 'Secret123!' },
    });

    expect(loginRes.status).toBe(200);
    const loginPayload = loginRes.body as {
      requiresTwoFactor: boolean;
      challengeToken: string;
      emailMasked: string;
    };
    expect(loginPayload.requiresTwoFactor).toBe(true);
    expect(loginPayload.challengeToken).toBeTruthy();
    expect(capturedCode).toMatch(/^\d{6}$/);

    vi.spyOn(AuthChallenge, 'findById').mockImplementation((async () => savedChallenge) as never);

    const badVerify = await invokeApp('POST', '/api/auth/verify-2fa', {
      body: { challengeToken: loginPayload.challengeToken, code: '000000' === capturedCode ? '111111' : '000000' },
    });
    expect(badVerify.status).toBe(401);
    expect(savedChallenge!.attempts).toBe(1);

    const okVerify = await invokeApp('POST', '/api/auth/verify-2fa', {
      body: { challengeToken: loginPayload.challengeToken, code: capturedCode },
    });
    expect(okVerify.status).toBe(200);
    const verifyPayload = okVerify.body as { token: string; user: { role: string } };
    expect(verifyPayload.token.split('.')).toHaveLength(3);
    expect(verifyPayload.user.role).toBe('TECHNICIAN');
    expect(savedChallenge!.consumedAt).toBeInstanceOf(Date);
  });

  it('omite 2FA únicamente para el correo ficticio admin@chevymania.local', async () => {
    const passwordHash = await hashPassword('ChangeMe123!');
    const adminUser = {
      id: '507f1f77bcf86cd799439032',
      _id: '507f1f77bcf86cd799439032',
      firstName: 'Propietario',
      lastName: 'Chevymania',
      name: 'Propietario Chevymania',
      email: 'admin@chevymania.local',
      passwordHash,
      role: 'OWNER' as const,
      status: 'ACTIVE' as const,
      active: true,
      lastLoginAt: undefined as Date | undefined,
      save: vi.fn().mockResolvedValue(undefined),
    };

    vi.spyOn(User, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue(adminUser),
    } as never);
    vi.spyOn(AuditLog, 'create').mockResolvedValue({} as never);
    const mailSpy = vi.spyOn(mailer, 'sendTwoFactorCodeEmail');

    const res = await invokeApp('POST', '/api/auth/login', {
      body: { email: 'admin@chevymania.local', password: 'ChangeMe123!' },
    });

    expect(res.status).toBe(200);
    const body = res.body as { token?: string; requiresTwoFactor?: boolean; user?: { email: string } };
    expect(body.requiresTwoFactor).toBeUndefined();
    expect(body.token?.split('.')).toHaveLength(3);
    expect(body.user?.email).toBe('admin@chevymania.local');
    expect(mailSpy).not.toHaveBeenCalled();
  });
});

describe('órdenes: recepción, entrega interna, checklist, cotizaciones y PDF', () => {
  it('impide abrir una orden si el vehículo no tiene sus datos completos', async () => {
    vi.spyOn(Vehicle, 'findById').mockResolvedValue({
      id: '507f1f77bcf86cd799439041',
      customerId: '507f1f77bcf86cd799439042',
      plate: 'ABC123',
      vin: '',
      brand: 'Chevrolet',
      model: 'Aveo',
      year: 2022,
      color: 'Rojo',
    } as never);
    vi.spyOn(Customer, 'findById').mockResolvedValue({
      id: '507f1f77bcf86cd799439042',
      name: 'Juan Pérez',
      email: 'juan@ejemplo.com',
    } as never);

    const res = await invokeApp('POST', '/api/orders', {
      token: receptionistToken,
      body: {
        vehicleId: '507f1f77bcf86cd799439041',
        complaint: 'Ruido fuerte en suspensión delantera',
        reception: {
          serviceType: 'CORRECTIVE',
          mileage: 45200,
          fuelLevel: 'HALF',
          vehicleCondition: 'Sin golpes visibles, testigo ABS encendido',
        },
      },
    });

    expect(res.status).toBe(422);
  });

  it('impide a RECEPTIONIST hacer entrega interna al área de diagnóstico', async () => {
    const res = await invokeApp('POST', '/api/orders/507f1f77bcf86cd799439051/handover', {
      token: receptionistToken,
      body: { assignedTechnicianId: '507f1f77bcf86cd799439023' },
    });
    expect(res.status).toBe(403);
  });

  it('emite cotización versionada desde checklist, adjunta PDF al correo y registra rechazo/aprobación', async () => {
    const orderId = '507f1f77bcf86cd799439061';
    const orderDoc: Record<string, unknown> = {
      id: orderId,
      _id: orderId,
      folio: 'CM-TEST-001',
      status: 'DIAGNOSIS',
      complaint: 'Vibración al frenar',
      diagnosis: 'Discos delanteros cristalizados',
      quote: 0,
      customerId: {
        _id: '507f1f77bcf86cd799439042',
        name: 'Cliente Demo',
        phone: '5555555555',
        email: 'cliente@chevymania.local',
      },
      vehicleId: {
        _id: '507f1f77bcf86cd799439041',
        plate: 'CHEVY01',
        vin: '1G1JC5SH6C4100001',
        brand: 'Chevrolet',
        model: 'Aveo',
        year: 2022,
        color: 'Blanco',
      },
      authorization: { status: 'NOT_REQUESTED' },
      checklist: [
        {
          _id: '507f1f77bcf86cd799439071',
          category: 'Frenos',
          item: 'Balatas y discos delanteros',
          status: 'CRITICAL',
          finding: 'Desgaste severo de balatas',
          recommendedService: 'Cambio de balatas y rectificado de discos',
          quantity: 1,
          laborCost: 850,
          partsCost: 1450,
        },
      ],
      quoteVersions: [] as Array<Record<string, unknown>>,
      notificationsLog: [] as Array<Record<string, unknown>>,
      photos: [] as Array<Record<string, unknown>>,
      createdAt: new Date(),
      set(field: string, value: unknown) {
        this[field] = value;
      },
      toObject() {
        return { ...this };
      },
      save: vi.fn().mockResolvedValue(undefined),
    };

    const queryChain = {
      select: vi.fn().mockReturnThis(),
      populate: vi.fn().mockReturnThis(),
      sort: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue(null),
      then: (resolve: (value: unknown) => void) => resolve(orderDoc),
    };

    vi.spyOn(Order, 'findById').mockReturnValue(queryChain as never);
    vi.spyOn(Workshop, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        sort: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue(null),
        }),
      }),
    } as never);
    vi.spyOn(Customer, 'findOne').mockResolvedValue({
      id: '507f1f77bcf86cd799439042',
    } as never);
    vi.spyOn(AuditLog, 'create').mockResolvedValue({} as never);

    const mailSpy = vi
      .spyOn(mailer, 'sendOrderNotificationEmail')
      .mockResolvedValue({ messageId: 'order-mail-test' });

    const quoteRes = await invokeApp('POST', `/api/orders/${orderId}/quotes`, {
      token: technicianToken,
      body: { notes: 'Incluye garantía de 3 meses' },
    });

    expect(quoteRes.status).toBe(201);
    expect(orderDoc.status).toBe('PENDING_AUTHORIZATION');
    expect(orderDoc.quote).toBe(2668);
    const versions = orderDoc.quoteVersions as Array<Record<string, unknown>>;
    expect(versions).toHaveLength(1);
    expect(versions[0]?.subtotal).toBe(2300);
    expect(versions[0]?.taxRate).toBe(0.16);
    expect(versions[0]?.taxAmount).toBe(368);
    expect(versions[0]?.total).toBe(2668);
    expect(mailSpy).toHaveBeenCalledTimes(1);
    expect(mailSpy.mock.calls[0]?.[0]?.pdfBuffer?.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    const rejectRes = await invokeApp('POST', `/api/orders/${orderId}/quotes/1/respond`, {
      token: customerToken,
      body: { decision: 'REJECTED', reason: 'Por favor cotizar solo balatas' },
    });

    expect(rejectRes.status).toBe(200);
    expect(orderDoc.status).toBe('DIAGNOSIS');
    expect((orderDoc.authorization as { status: string; version: number }).status).toBe('REJECTED');
    expect((orderDoc.authorization as { status: string; version: number }).version).toBe(1);
  });

  it('genera un PDF formal con checklist y cotizaciones versionadas', async () => {
    const buffer = await generateOrderPdf({
      folio: 'CM-PDF-100',
      statusLabel: 'Pendiente de autorización',
      createdAt: new Date(),
      workshop: null,
      customer: { name: 'Ana Gómez', phone: '5551234567', email: 'ana@ejemplo.com' },
      vehicle: {
        plate: 'XYZ987',
        vin: '1G1JC5SH6C4100009',
        brand: 'Chevrolet',
        model: 'Onix',
        year: 2023,
        color: 'Gris',
      },
      complaint: 'Falla de encendido',
      diagnosis: 'Bujías desgastadas',
      reception: {
        serviceTypeLabel: 'Diagnóstico especializado',
        mileage: 32000,
        fuelLevelLabel: '3/4 de tanque',
        vehicleCondition: 'Pintura en buen estado',
      },
      actors: {
        receivedBy: { name: 'Laura Recepción' },
        assignedAdvisor: { name: 'Carlos Asesor' },
        assignedTechnician: { name: 'Mario Mecánico' },
        handoverAt: new Date(),
        handoverBy: { name: 'Carlos Asesor' },
      },
      checklist: [
        {
          category: 'Motor',
          item: 'Bujías',
          status: 'ATTENTION',
          finding: 'Electrodos gastados',
          recommendedService: 'Cambio de juego de bujías',
          quantity: 1,
          laborCost: 400,
          partsCost: 600,
        },
      ],
      quoteVersions: [
        {
          version: 1,
          status: 'PENDING',
          subtotal: 1000,
          taxRate: 0.16,
          taxAmount: 160,
          total: 1160,
          notes: 'Tiempo estimado 2 horas',
          changesSummary: 'Emisión inicial (1 concepto)',
          createdAt: new Date(),
          createdByName: 'Mario Mecánico',
          items: [
            {
              description: 'Cambio de juego de bujías',
              quantity: 1,
              unitLaborCost: 400,
              unitPartsCost: 600,
              subtotal: 1000,
            },
          ],
        },
      ],
      authorization: { status: 'PENDING', version: 1, at: new Date() },
    });

    expect(buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(1000);
  });

  it('envía correos y adjuntos PDF correctamente mediante Resend HTTPS API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ id: 're_123' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    const result = await mailer.sendViaResend('re_test_key', 'Chevymania <noreply@chevymania.com>', {
      to: 'cliente@ejemplo.com',
      subject: 'Cotización lista',
      text: 'Texto plano',
      html: '<p>HTML</p>',
      attachments: [
        {
          filename: 'orden-CM-1.pdf',
          content: Buffer.from('%PDF-1.4'),
          contentType: 'application/pdf',
        },
      ],
    });

    expect(result.messageId).toBe('re_123');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    const parsedBody = JSON.parse(String(init?.body)) as {
      attachments: Array<{ filename: string; content: string }>;
    };
    expect(parsedBody.attachments[0]?.filename).toBe('orden-CM-1.pdf');
    expect(parsedBody.attachments[0]?.content).toBe(Buffer.from('%PDF-1.4').toString('base64'));
  });
});
