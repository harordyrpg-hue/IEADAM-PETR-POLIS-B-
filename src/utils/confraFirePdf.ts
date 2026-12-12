import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { ConfraFireRegistration, ConfraFireSettings } from '../types.js';
import { buildPublicUrl } from './publicUrl.js';

export function formatConfraDateBR(dateStr?: string | null): string {
  if (!dateStr) return 'Não informada';
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return dateStr;
}

export function buildConfraVoucherUrl(registrationCode: string): string {
  return buildPublicUrl(
    `/?confrafire=comprovante&codigo=${encodeURIComponent(registrationCode.trim())}`
  );
}

export function normalizeConfraWhatsAppDigits(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits || digits.length < 8) return '';
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  return `55${digits}`;
}

export function buildConfraWhatsAppReceiptUrl(
  registration: ConfraFireRegistration,
  settings?: ConfraFireSettings | null
): string | null {
  const targetPhone = registration.phone || registration.guardianPhone || '';
  const waDigits = normalizeConfraWhatsAppDigits(targetPhone);
  if (!waDigits) return null;

  const voucherUrl = buildConfraVoucherUrl(registration.registrationCode);
  const isPaid = registration.paymentStatus === 'paid';
  const pixKey = settings?.pixKey || 'fireegeracao@gmail.com';

  const lines = [
    `Olá, *${registration.fullName}*!`,
    ``,
    `Aqui está o seu *Comprovante de Inscrição + QR Code* do *CONFRA FIRE · Geração Fire*!`,
    ``,
    `*Código:* ${registration.registrationCode}`,
    `*Evento:* Dia 12/12, Sábado às 15h`,
    settings?.eventLocation ? `*Local:* ${settings.eventLocation}` : null,
    registration.cellName ? `*Célula:* ${registration.cellName}` : null,
    `*Status:* ${
      isPaid
        ? `Contribuição Paga${
            registration.paidAmount > 0 ? ` (R$ ${registration.paidAmount.toFixed(2)})` : ''
          }`
        : 'Contribuição Pendente'
    }`,
    !isPaid ? `*Chave Pix:* ${pixKey}` : null,
    ``,
    `*Acesse seu comprovante com QR Code aqui:*`,
    voucherUrl,
    ``,
    `Apresente esse QR Code na entrada do evento para confirmar sua presença!`,
  ].filter((line): line is string => line !== null);

  return `https://wa.me/${waDigits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export async function generateConfraQRCode(
  registration: ConfraFireRegistration
): Promise<string> {
  const payload =
    registration.qrCodeData ||
    JSON.stringify({
      codigo: registration.registrationCode,
      evento: 'CONFRA FIRE',
      nome: registration.fullName,
      telefone: registration.phone,
      nascimento: registration.birthDate,
      idade: registration.age,
      celula: registration.cellName || '',
      menor: registration.isMinor,
      responsavel: registration.guardianName || '',
      telResponsavel: registration.guardianPhone || '',
    });

  try {
    return await QRCode.toDataURL(payload, {
      width: 420,
      margin: 1.5,
      color: { dark: '#0f172a', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    });
  } catch {
    return await QRCode.toDataURL(
      `CONFRA-FIRE:${registration.registrationCode}:${registration.fullName}`,
      { width: 420, margin: 1 }
    );
  }
}

export async function exportConfraFireReceiptPDF(
  registration: ConfraFireRegistration,
  settings?: ConfraFireSettings | null
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  const isPaid = registration.paymentStatus === 'paid';
  const contributionLabel = isPaid ? 'Contribuição Paga' : 'Contribuição Pendente';
  const pixKey = settings?.pixKey || 'fireegeracao@gmail.com';
  const leaderName = settings?.leaderName || 'Líder Rayssa';
  const waNumberDisplay = '+55 92 9447-2324';

  // 1. Vibrant Youth Header Bar (Fire Orange + Pool Cyan Accent Strip)
  doc.setFillColor(255, 107, 26); // Fire Orange
  doc.rect(0, 0, pageWidth * 0.65, 5, 'F');
  doc.setFillColor(6, 182, 212); // Pool Cyan
  doc.rect(pageWidth * 0.65, 0, pageWidth * 0.35, 5, 'F');

  let y = 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text('CONFRA FIRE · GERAÇÃO FIRE', margin, y);

  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('IEADAM PETRÓPOLIS B · DIA 12/12, SÁBADO ÀS 15H', margin, y);

  const now = new Date();
  doc.setFontSize(7.5);
  doc.text(
    `Emitido em ${now.toLocaleDateString('pt-BR')} às ${now.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    })}`,
    pageWidth - margin,
    y,
    { align: 'right' }
  );

  y += 5;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(margin, y, pageWidth - margin, y);

  // 2. Hero Dark Banner + Payment Status Pill inside PDF
  y += 6;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(margin, y, contentWidth, 16, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text('VOCÊ ESTÁ INSCRITO NO EVENTO CONFRA FIRE', margin + 6, y + 7.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(`Código: ${registration.registrationCode}  ·  Dia 12/12, Sábado às 15h`, margin + 6, y + 12.5);

  // Status badge right-aligned inside hero banner
  if (isPaid) {
    doc.setFillColor(16, 185, 129); // Emerald 500
    doc.roundedRect(pageWidth - margin - 52, y + 3.5, 47, 9, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(contributionLabel.toUpperCase(), pageWidth - margin - 28.5, y + 9.2, {
      align: 'center',
    });
  } else {
    doc.setFillColor(245, 158, 11); // Amber 500
    doc.roundedRect(pageWidth - margin - 56, y + 3.5, 51, 9, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(contributionLabel.toUpperCase(), pageWidth - margin - 30.5, y + 9.2, {
      align: 'center',
    });
  }

  y += 22;

  // 3. Two-Column Section: Participant Info (Left) & QR Code (Right)
  const qrDataUrl = await generateConfraQRCode(registration);
  const rightColWidth = 54;
  const leftColWidth = contentWidth - rightColWidth - 5;
  const boxHeight = registration.isMinor ? 98 : 80;

  // Left Card
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, leftColWidth, boxHeight, 2, 2, 'FD');

  // Accent bar left
  doc.setFillColor(255, 107, 26);
  doc.rect(margin, y, 2.5, boxHeight, 'F');

  let py = y + 8;
  const x1 = margin + 7;
  const x2 = margin + leftColWidth * 0.54;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('NOME COMPLETO:', x1, py);
  py += 5;
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(registration.fullName, x1, py, { maxWidth: leftColWidth - 12 });

  py += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('NÚMERO DE TELEFONE:', x1, py);
  doc.text('STATUS DA CONTRIBUIÇÃO:', x2, py);

  py += 5;
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(registration.phone, x1, py);

  doc.setFont('helvetica', 'bold');
  if (isPaid) {
    doc.setTextColor(5, 150, 105);
  } else {
    doc.setTextColor(217, 119, 6);
  }
  doc.text(contributionLabel, x2, py);

  py += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('DATA DE NASCIMENTO:', x1, py);
  doc.text('IDADE:', x2, py);

  py += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(formatConfraDateBR(registration.birthDate), x1, py);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `${registration.age} anos${registration.isMinor ? ' (Menor de 18)' : ''}`,
    x2,
    py
  );

  py += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('CÉLULA:', x1, py);
  py += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(14, 116, 144);
  doc.text(registration.cellName || 'Não informada', x1, py, { maxWidth: leftColWidth - 12 });

  if (registration.isMinor) {
    py += 10;
    doc.setDrawColor(226, 232, 240);
    doc.line(x1, py - 4, margin + leftColWidth - 5, py - 4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(234, 88, 12);
    doc.text('NOME DO RESPONSÁVEL:', x1, py);
    doc.text('TELEFONE DO RESPONSÁVEL:', x2, py);

    py += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(registration.guardianName || 'Não informado', x1, py, {
      maxWidth: leftColWidth * 0.48,
    });
    doc.text(registration.guardianPhone || 'Não informado', x2, py);
  }

  // Right Card: QR Code
  const qrX = margin + leftColWidth + 5;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(qrX, y, rightColWidth, boxHeight, 2, 2, 'FD');

  doc.addImage(qrDataUrl, 'PNG', qrX + 5, y + 7, 44, 44);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text(registration.registrationCode, qrX + rightColWidth / 2, y + 57, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Apresente este QR Code', qrX + rightColWidth / 2, y + 63, {
    align: 'center',
  });
  doc.text('na entrada do CONFRA FIRE.', qrX + rightColWidth / 2, y + 67, {
    align: 'center',
  });

  y += boxHeight + 8;

  // 4. Pix & WhatsApp Info Box
  doc.setFillColor(236, 254, 255); // Cyan 50
  doc.setDrawColor(6, 182, 212);
  doc.roundedRect(margin, y, contentWidth, 32, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(14, 116, 144);
  doc.text('CONTRIBUIÇÃO VIA PIX & ENVIO DE COMPROVANTE', margin + 6, y + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`Chave Pix para contribuição: ${pixKey}`, margin + 6, y + 15);
  doc.text(
    `Enviar comprovante no WhatsApp: ${waNumberDisplay} (${leaderName})`,
    margin + 6,
    y + 21
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  if (isPaid) {
    doc.setTextColor(5, 150, 105);
    doc.text(
      `Situação no momento da emissão: ${contributionLabel}${
        registration.paidAmount > 0 ? ` (R$ ${registration.paidAmount.toFixed(2)})` : ''
      }`,
      margin + 6,
      y + 27.5
    );
  } else {
    doc.setTextColor(180, 83, 9);
    doc.text(
      `Situação no momento da emissão: ${contributionLabel}`,
      margin + 6,
      y + 27.5
    );
  }

  y += 40;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 14, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const infoParts = [
    'Confra FIRE · Dia 12/12, Sábado às 15h',
    settings?.eventLocation ? `Local: ${settings.eventLocation}` : '',
  ].filter(Boolean);
  doc.text(infoParts.join('  ·  '), margin + 6, y + 8.5);

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `CONFRA FIRE · IEADAM Petrópolis B · Código ${registration.registrationCode}`,
    pageWidth / 2,
    286,
    { align: 'center' }
  );

  const safeName = registration.fullName.toLowerCase().replace(/[^a-z0-9]/g, '_');
  doc.save(`comprovante_confra_fire_${registration.registrationCode}_${safeName}.pdf`);
}

export function exportConfraFireAdminListPDF(
  registrations: ConfraFireRegistration[],
  settings?: ConfraFireSettings | null
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const margin = 14;
  let y = 16;

  const paidList = registrations.filter((r) => r.paymentStatus === 'paid');
  const pendingList = registrations.filter((r) => r.paymentStatus !== 'paid');
  const minorsCount = registrations.filter((r) => r.isMinor).length;
  const totalCashbox = paidList.reduce((acc, r) => acc + (Number(r.paidAmount) || 0), 0);

  doc.setFillColor(255, 107, 26);
  doc.rect(0, 0, pageWidth, 5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('CONFRA FIRE · RELATÓRIO GERAL & CAIXA', margin, y);

  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Dia 12/12, Sábado às 15h · Pix: ${settings?.pixKey || 'fireegeracao@gmail.com'} · Emitido em ${new Date().toLocaleString('pt-BR')}`,
    margin,
    y
  );

  y += 7;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 16, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Total Inscritos: ${registrations.length}   |   Contribuição Paga: ${paidList.length}   |   Pendentes: ${pendingList.length}   |   Menores (<18): ${minorsCount}`,
    margin + 5,
    y + 6.5
  );
  doc.setTextColor(5, 150, 105);
  doc.text(
    `Caixa Confirmado: R$ ${totalCashbox.toFixed(2)}`,
    margin + 5,
    y + 12.5
  );

  y += 22;

  // Table header
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, pageWidth - margin * 2, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(255, 255, 255);
  doc.text('#', margin + 2.5, y + 4.8);
  doc.text('CÓDIGO', margin + 9, y + 4.8);
  doc.text('NOME COMPLETO', margin + 32, y + 4.8);
  doc.text('CÉLULA', margin + 78, y + 4.8);
  doc.text('TELEFONE', margin + 114, y + 4.8);
  doc.text('IDADE', margin + 143, y + 4.8);
  doc.text('RESPONSÁVEL', margin + 154, y + 4.8);
  doc.text('STATUS', margin + 178, y + 4.8);
  y += 9;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.0);

  registrations.forEach((r, idx) => {
    if (y > 280) {
      doc.addPage();
      y = 18;
    }

    const isPaid = r.paymentStatus === 'paid';
    doc.setTextColor(30, 41, 59);
    doc.text(`${idx + 1}`, margin + 2.5, y);
    doc.text(r.registrationCode, margin + 9, y);
    doc.text(r.fullName.substring(0, 22), margin + 32, y);
    doc.text((r.cellName || '-').substring(0, 19), margin + 78, y);
    doc.text(r.phone || '-', margin + 114, y);
    doc.text(`${r.age}a`, margin + 143, y);
    doc.text(r.isMinor ? (r.guardianName || '-').substring(0, 12) : 'Maior 18', margin + 154, y);

    if (isPaid) {
      doc.setTextColor(5, 150, 105);
      doc.text(
        r.paidAmount > 0 ? `Paga (${r.paidAmount.toFixed(0)})` : 'Paga',
        margin + 178,
        y
      );
    } else {
      doc.setTextColor(217, 119, 6);
      doc.text('Pendente', margin + 178, y);
    }
    y += 6;
  });

  doc.save(`confra_fire_inscritos_${new Date().toISOString().slice(0, 10)}.pdf`);
}
