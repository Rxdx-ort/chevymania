import PDFDocument from 'pdfkit';

export type OrderPdfActor = {
  name: string;
  email?: string;
};

export type OrderPdfInput = {
  folio: string;
  statusLabel: string;
  createdAt: Date | string;
  workshop?: {
    name: string;
    rfc: string;
    email: string;
    street: string;
    number: string;
    colony: string;
    postalCode: string;
    municipality: string;
    state: string;
  } | null;
  customer: {
    name: string;
    phone: string;
    email: string;
  };
  vehicle: {
    plate: string;
    vin: string;
    brand: string;
    model: string;
    year: number;
    color: string;
  };
  complaint: string;
  diagnosis?: string;
  reception?: {
    serviceTypeLabel: string;
    mileage: number;
    fuelLevelLabel: string;
    vehicleCondition?: string;
    accessories?: string;
    notes?: string;
    receivedAt?: Date | string;
    billing?: {
      required?: boolean;
      rfc?: string;
      businessName?: string;
      cfdiUse?: string;
      reference?: string;
    };
  };
  actors: {
    receivedBy?: OrderPdfActor | null;
    assignedAdvisor?: OrderPdfActor | null;
    assignedTechnician?: OrderPdfActor | null;
    handoverAt?: Date | string | null;
    handoverBy?: OrderPdfActor | null;
    handoverNotes?: string;
  };
  checklist: Array<{
    category: string;
    item: string;
    status: string;
    finding: string;
    recommendedService: string;
    quantity: number;
    laborCost: number;
    partsCost: number;
  }>;
  quoteVersions: Array<{
    version: number;
    status: string;
    subtotal?: number;
    taxRate?: number;
    taxAmount?: number;
    total: number;
    notes: string;
    changesSummary: string;
    createdAt: Date | string;
    createdByName?: string;
    items: Array<{
      description: string;
      category?: string;
      quantity: number;
      unitLaborCost: number;
      unitPartsCost: number;
      subtotal: number;
    }>;
    decision?: {
      status?: string;
      at?: Date | string;
      decidedByName?: string;
      decidedByRole?: string;
      source?: string;
      reason?: string;
    };
  }>;
  authorization: {
    status: string;
    version?: number;
    at?: Date | string;
    reason?: string;
  };
};

const money = (value: number): string =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

const fmtDate = (value?: Date | string | null): string => {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('es-MX', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const checklistStatusText: Record<string, string> = {
  OK: 'Correcto',
  OBSERVATION: 'Observación',
  ATTENTION: 'Requiere atención',
  CRITICAL: 'Crítico',
};

const quoteStatusText: Record<string, string> = {
  PENDING: 'Pendiente de autorización',
  APPROVED: 'Autorizada',
  REJECTED: 'Rechazada',
  SUPERSEDED: 'Reemplazada por nueva versión',
};

function ensureSpace(doc: PDFKit.PDFDocument, neededHeight = 80): void {
  if (doc.y + neededHeight > doc.page.height - doc.page.margins.bottom) {
    doc.addPage();
  }
}

function sectionTitle(doc: PDFKit.PDFDocument, title: string): void {
  ensureSpace(doc, 46);
  doc.moveDown(0.6);
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#1e293b').text(title);
  doc
    .moveTo(doc.page.margins.left, doc.y + 2)
    .lineTo(doc.page.width - doc.page.margins.right, doc.y + 2)
    .strokeColor('#cbd5e1')
    .lineWidth(0.75)
    .stroke();
  doc.moveDown(0.5);
}

export async function generateOrderPdf(input: OrderPdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'LETTER', margin: 44 });
    const chunks: Buffer[] = [];

    doc.on('data', chunk => chunks.push(Buffer.from(chunk)));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header
    doc.font('Helvetica-Bold').fontSize(16).fillColor('#0f172a').text(
      input.workshop?.name || 'CHEVYMANIA · TALLER AUTOMOTRIZ',
    );
    doc.font('Helvetica').fontSize(9).fillColor('#475569');
    if (input.workshop) {
      doc.text(
        `RFC: ${input.workshop.rfc} · ${input.workshop.street} ${input.workshop.number}, ${input.workshop.colony}, CP ${input.workshop.postalCode}, ${input.workshop.municipality}, ${input.workshop.state}`,
      );
      doc.text(`Contacto taller: ${input.workshop.email}`);
    } else {
      doc.text('Informe formal de Orden de Trabajo, Checklist Técnico y Cotización');
    }

    doc.moveDown(0.4);
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor('#312e81')
      .text(`Folio: ${input.folio}   |   Estado: ${input.statusLabel}   |   Fecha: ${fmtDate(input.createdAt)}`);

    // Customer & Vehicle
    sectionTitle(doc, '1. Cliente y Vehículo');
    doc.font('Helvetica').fontSize(9.5).fillColor('#1e293b');
    doc.text(`Cliente: ${input.customer.name}   ·   Teléfono: ${input.customer.phone}   ·   Correo: ${input.customer.email}`);
    doc.text(
      `Vehículo: ${input.vehicle.brand} ${input.vehicle.model} ${input.vehicle.year}   ·   Color: ${input.vehicle.color}   ·   Placas: ${input.vehicle.plate}`,
    );
    doc.text(`VIN / Serie: ${input.vehicle.vin}`);

    // Reception & Actors
    sectionTitle(doc, '2. Recepción, Responsables y Entrega Interna');
    if (input.reception) {
      doc.text(
        `Tipo de servicio: ${input.reception.serviceTypeLabel}   ·   Kilometraje: ${input.reception.mileage.toLocaleString('es-MX')} km   ·   Combustible: ${input.reception.fuelLevelLabel}`,
      );
      doc.text(`Fecha de ingreso: ${fmtDate(input.reception.receivedAt)}`);
      doc.text(`Motivo de ingreso: ${input.complaint}`);
      if (input.reception.vehicleCondition) {
        doc.text(`Estado actual del vehículo: ${input.reception.vehicleCondition}`);
      }
      if (input.reception.accessories) {
        doc.text(`Accesorios / Pertenencias: ${input.reception.accessories}`);
      }
      if (input.reception.notes) {
        doc.text(`Observaciones de recepción: ${input.reception.notes}`);
      }
      if (input.reception.billing?.required) {
        doc.text(
          `Facturación solicitada: RFC ${input.reception.billing.rfc || '—'} · Razón social: ${input.reception.billing.businessName || '—'} · Uso: ${input.reception.billing.cfdiUse || '—'}`,
        );
      }
    } else {
      doc.text(`Motivo de ingreso: ${input.complaint}`);
    }

    doc.moveDown(0.25);
    doc.text(
      `Recepcionista: ${input.actors.receivedBy?.name || '—'}   ·   Asesor de servicio: ${input.actors.assignedAdvisor?.name || '—'}   ·   Técnico responsable: ${input.actors.assignedTechnician?.name || 'Sin asignar'}`,
    );
    if (input.actors.handoverAt) {
      doc.text(
        `Entrega interna a diagnóstico: ${fmtDate(input.actors.handoverAt)} (entregó: ${input.actors.handoverBy?.name || '—'})${input.actors.handoverNotes ? ` · Nota: ${input.actors.handoverNotes}` : ''}`,
      );
    }

    // Checklist
    sectionTitle(doc, '3. Diagnóstico y Checklist Técnico de Inspección');
    if (input.diagnosis) {
      doc.font('Helvetica-Bold').fontSize(9.5).text('Resumen técnico: ', { continued: true });
      doc.font('Helvetica').text(input.diagnosis);
      doc.moveDown(0.3);
    }

    if (!input.checklist.length) {
      doc.font('Helvetica-Oblique').fontSize(9).fillColor('#64748b').text('Sin puntos de checklist registrados aún.');
    } else {
      input.checklist.forEach((entry, index) => {
        ensureSpace(doc, 52);
        const subtotal = entry.quantity * (entry.laborCost + entry.partsCost);
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#0f172a').text(
          `${index + 1}. [${entry.category}] ${entry.item} — ${checklistStatusText[entry.status] ?? entry.status}`,
        );
        doc.font('Helvetica').fontSize(8.8).fillColor('#334155');
        if (entry.finding) doc.text(`   Hallazgo: ${entry.finding}`);
        if (entry.recommendedService) {
          doc.text(
            `   Servicio recomendado: ${entry.recommendedService} (Cant: ${entry.quantity}, M.O.: ${money(entry.laborCost)}, Refacc.: ${money(entry.partsCost)}, Subtotal: ${money(subtotal)})`,
          );
        }
        doc.moveDown(0.2);
      });
    }

    // Versioned Quotes
    sectionTitle(doc, '4. Cotizaciones Versionadas, Costos y Autorización');
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#0f172a').text(
      `Estado de autorización actual: ${quoteStatusText[input.authorization.status] ?? input.authorization.status}${input.authorization.version ? ` (Versión v${input.authorization.version})` : ''}${input.authorization.at ? ` · ${fmtDate(input.authorization.at)}` : ''}`,
    );
    if (input.authorization.reason) {
      doc.font('Helvetica').fontSize(9).fillColor('#991b1b').text(`Motivo de rechazo: ${input.authorization.reason}`);
    }

    if (!input.quoteVersions.length) {
      doc.moveDown(0.2);
      doc.font('Helvetica-Oblique').fontSize(9).fillColor('#64748b').text('Aún no se ha emitido una cotización formal.');
    } else {
      const sorted = [...input.quoteVersions].sort((a, b) => b.version - a.version);
      for (const quote of sorted) {
        ensureSpace(doc, 72);
        doc.moveDown(0.35);
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#1e1b4b').text(
          `Cotización v${quote.version} — ${quoteStatusText[quote.status] ?? quote.status} — Total: ${money(quote.total)}`,
        );
        if (quote.subtotal !== undefined || quote.taxAmount !== undefined) {
          const vatPct = Math.round((quote.taxRate ?? 0.16) * 100);
          doc.font('Helvetica').fontSize(8.5).fillColor('#1e293b').text(
            `Subtotal: ${money(quote.subtotal ?? quote.total)}   |   IVA (${vatPct}%): ${money(quote.taxAmount ?? 0)}   |   Total con IVA: ${money(quote.total)}`,
          );
        }
        doc.font('Helvetica').fontSize(8.5).fillColor('#475569').text(
          `Emitida: ${fmtDate(quote.createdAt)}${quote.createdByName ? ` por ${quote.createdByName}` : ''}`,
        );
        if (quote.changesSummary) {
          doc.font('Helvetica-Oblique').fontSize(8.5).fillColor('#334155').text(`Cambios respecto a versión previa: ${quote.changesSummary}`);
        }
        if (quote.notes) {
          doc.font('Helvetica').fontSize(8.5).fillColor('#334155').text(`Notas: ${quote.notes}`);
        }
        quote.items.forEach(item => {
          ensureSpace(doc, 22);
          doc.font('Helvetica').fontSize(8.5).fillColor('#0f172a').text(
            `   • ${item.description} (Cant: ${item.quantity} | M.O.: ${money(item.unitLaborCost)} | Refacc.: ${money(item.unitPartsCost)}) = ${money(item.subtotal)}`,
          );
        });
        if (quote.decision?.status) {
          doc.font('Helvetica-Bold').fontSize(8.5).fillColor(quote.decision.status === 'APPROVED' ? '#065f46' : '#991b1b').text(
            `   Respuesta v${quote.version}: ${quote.decision.status === 'APPROVED' ? 'AUTORIZADA' : 'RECHAZADA'} el ${fmtDate(quote.decision.at)}${quote.decision.decidedByName ? ` (${quote.decision.decidedByName})` : ''}${quote.decision.reason ? ` — Motivo: ${quote.decision.reason}` : ''}`,
          );
        }
      }
    }

    doc.end();
  });
}
