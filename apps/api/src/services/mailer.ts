import nodemailer, { type TransportOptions, type Transporter } from 'nodemailer';
import { config } from '../config.js';

export type MailAttachment = {
  filename: string;
  content: Buffer;
  contentType: string;
};

export type SendMailOptions = {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: MailAttachment[];
};

let cachedTransporter: Transporter | null = null;

export function getMailMode(): 'RESEND' | 'SMTP' | 'SIMULATED' {
  if (process.env.VITEST) return 'SIMULATED';
  if (config.RESEND_API_KEY) return 'RESEND';
  if (config.SMTP_HOST) return 'SMTP';
  return 'SIMULATED';
}

function createTransporter(): Transporter {
  if (!config.SMTP_HOST || process.env.VITEST) {
    return nodemailer.createTransport({ jsonTransport: true });
  }

  return nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    family: 4,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    auth: config.SMTP_USER
      ? {
          user: config.SMTP_USER,
          pass: config.SMTP_PASS ?? '',
        }
      : undefined,
  } as TransportOptions);
}

function getTransporter(): Transporter {
  if (!cachedTransporter) {
    cachedTransporter = createTransporter();
  }
  return cachedTransporter;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function sendViaResend(
  apiKey: string,
  from: string,
  options: SendMailOptions,
): Promise<{ messageId: string }> {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [options.to],
      subject: options.subject,
      text: options.text,
      html: options.html,
      attachments: options.attachments?.map(att => ({
        filename: att.filename,
        content: att.content.toString('base64'),
      })),
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Resend API error (${response.status}): ${errorText}`);
  }

  const data = (await response.json()) as { id?: string };
  return { messageId: data.id ?? 'resend' };
}

export async function sendMail(
  options: SendMailOptions,
): Promise<{ messageId: string; simulated?: boolean }> {
  const mode = getMailMode();

  if (mode === 'RESEND' && config.RESEND_API_KEY) {
    return sendViaResend(config.RESEND_API_KEY, config.SMTP_FROM, options);
  }

  const transporter = getTransporter();
  const info = await transporter.sendMail({
    from: config.SMTP_FROM,
    to: options.to,
    subject: options.subject,
    text: options.text,
    html: options.html,
    attachments: options.attachments,
  });

  if (mode === 'SIMULATED' && !process.env.VITEST) {
    console.warn(
      `[MAIL-SIMULADO] Correo NO enviado a ${options.to} (configura RESEND_API_KEY o SMTP_HOST/SMTP_USER/SMTP_PASS). Asunto: ${options.subject}\n${options.text}`,
    );
    return { messageId: info.messageId, simulated: true };
  }

  return { messageId: info.messageId };
}

export async function sendTwoFactorCodeEmail(
  to: string,
  userName: string,
  code: string,
  expiresMinutes = 10,
): Promise<{ messageId: string; simulated?: boolean }> {
  const safeName = escapeHtml(userName || 'Usuario');
  const safeCode = escapeHtml(code);

  return sendMail({
    to,
    subject: 'Código de verificación Chevymania (2FA)',
    text: `Hola ${userName || 'Usuario'}, tu código de verificación de dos factores es: ${code}. Expira en ${expiresMinutes} minutos.`,
    html: `
      <div style="font-family: Arial, sans-serif; color: #0f172a; max-width: 520px; margin: 0 auto;">
        <h2 style="color: #4f46e5;">Verificación de acceso · Chevymania</h2>
        <p>Hola <strong>${safeName}</strong>,</p>
        <p>Usa el siguiente código de verificación de dos factores para completar tu inicio de sesión:</p>
        <div style="font-size: 28px; font-weight: bold; letter-spacing: 6px; padding: 14px 20px; background: #f1f5f9; border-radius: 8px; display: inline-block; margin: 12px 0;">
          ${safeCode}
        </div>
        <p style="color: #475569; font-size: 13px;">Este código expira en ${expiresMinutes} minutos. Si no solicitaste este acceso, ignora este correo.</p>
      </div>
    `,
  });
}

export async function sendOrderNotificationEmail(params: {
  to: string;
  customerName: string;
  orderFolio: string;
  vehicleLabel: string;
  eventTitle: string;
  summary: string;
  highlights?: string[];
  pdfBuffer?: Buffer;
}): Promise<{ messageId: string; simulated?: boolean }> {
  const safeName = escapeHtml(params.customerName);
  const safeFolio = escapeHtml(params.orderFolio);
  const safeVehicle = escapeHtml(params.vehicleLabel);
  const safeTitle = escapeHtml(params.eventTitle);
  const safeSummary = escapeHtml(params.summary);
  const listItems = (params.highlights ?? [])
    .map(item => `<li>${escapeHtml(item)}</li>`)
    .join('');

  const textHighlights = (params.highlights ?? []).map(item => `- ${item}`).join('\n');

  return sendMail({
    to: params.to,
    subject: `[Chevymania ${params.orderFolio}] ${params.eventTitle}`,
    text: `Hola ${params.customerName},\n\nOrden: ${params.orderFolio}\nVehículo: ${params.vehicleLabel}\n\n${params.summary}\n${textHighlights ? `\n${textHighlights}\n` : ''}\nPuedes consultar el detalle y autorizar cotizaciones en el portal de Chevymania.`,
    html: `
      <div style="font-family: Arial, sans-serif; color: #0f172a; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #4f46e5; margin-bottom: 4px;">${safeTitle}</h2>
        <p style="color: #64748b; margin-top: 0;">Folio <strong>${safeFolio}</strong> · ${safeVehicle}</p>
        <p>Estimado(a) <strong>${safeName}</strong>,</p>
        <p>${safeSummary}</p>
        ${listItems ? `<ul style="padding-left: 18px; color: #334155;">${listItems}</ul>` : ''}
        <p style="color: #475569; font-size: 13px; margin-top: 16px;">
          Adjuntamos o mantenemos disponible el informe formal en PDF con tu orden de trabajo, checklist técnico y cotización.
        </p>
      </div>
    `,
    attachments: params.pdfBuffer
      ? [
          {
            filename: `orden-${params.orderFolio}.pdf`,
            content: params.pdfBuffer,
            contentType: 'application/pdf',
          },
        ]
      : undefined,
  });
}
