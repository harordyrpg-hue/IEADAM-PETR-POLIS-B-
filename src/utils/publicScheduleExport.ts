import { jsPDF } from 'jspdf';

export interface PublicScheduleItem {
  role: string;
  name: string;
}

export interface PublicScheduleService {
  date: string; // YYYY-MM-DD
  eventName: string;
  time: string; // HH:MM or ''
  arriveTime: string; // HH:MM or ''
  items: PublicScheduleItem[];
}

function formatServiceMeta(service: PublicScheduleService, weekdayShort: string): string {
  const [, mm, dd] = service.date.split('-');
  const parts: string[] = [`${weekdayShort}, ${dd}/${mm}`];
  if (service.time) parts.push(service.time);
  if (service.arriveTime) parts.push(`chegar ${service.arriveTime}`);
  return parts.join(' · ');
}

const WEEKDAYS_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function getWeekdayShort(dateStr: string): string {
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return WEEKDAYS_SHORT_PT[new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay()] || '';
}

function safeSlug(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'escala';
}

export function exportPublicDaySchedulePDF(
  dateStr: string,
  services: PublicScheduleService[]
) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;
  let y = 18;

  // Top gold accent bar
  doc.setFillColor(245, 181, 10);
  doc.rect(0, 0, pageWidth, 4, 'F');

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(25, 27, 32);
  doc.text('Escala de mídia', margin, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(138, 98, 0);
  doc.text('PTB', pageWidth - margin, y, { align: 'right' });

  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(107, 111, 122);
  doc.text('IEADAM Petrópolis B', margin, y);

  y += 10;
  const weekdayShort = getWeekdayShort(dateStr);

  for (const service of services) {
    const rowHeight = 11;
    const cardHeight = 24 + service.items.length * rowHeight + 8;

    if (y + cardHeight > 275) {
      doc.addPage();
      y = 20;
      doc.setFillColor(245, 181, 10);
      doc.rect(0, 0, pageWidth, 4, 'F');
    }

    doc.setFillColor(26, 28, 33);
    doc.roundedRect(margin, y, contentWidth, cardHeight, 4, 4, 'F');
    doc.setFillColor(245, 181, 10);
    doc.roundedRect(margin, y, contentWidth, 1.5, 1, 1, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(244, 242, 238);
    doc.text(service.eventName, margin + 8, y + 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(152, 154, 163);
    doc.text(formatServiceMeta(service, weekdayShort), margin + 8, y + 17.5);

    let rowY = y + 26;
    service.items.forEach((item, idx) => {
      if (idx > 0) {
        doc.setDrawColor(39, 42, 49);
        doc.setLineWidth(0.3);
        doc.line(margin + 8, rowY - 4, margin + contentWidth - 8, rowY - 4);
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(152, 154, 163);
      doc.text(item.role, margin + 8, rowY + 1.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(244, 242, 238);
      doc.text(item.name, margin + contentWidth - 8, rowY + 1.5, { align: 'right' });

      rowY += rowHeight;
    });

    y += cardHeight + 8;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(140, 140, 140);
  doc.text('Escala pública · PT-B Mídia · IEADAM Petrópolis B', pageWidth / 2, 287, {
    align: 'center',
  });

  const label = services[0]?.eventName || 'dia';
  doc.save(`escala_${dateStr}_${safeSlug(label)}.pdf`);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function exportPublicDayScheduleImage(
  dateStr: string,
  services: PublicScheduleService[]
) {
  const width = 1080;
  const padding = 64;
  const innerWidth = width - padding * 2;
  const rowH = 74;

  const cardsHeight = services.reduce(
    (sum, s) => sum + 148 + s.items.length * rowH + 32,
    0
  );
  const height = Math.max(960, 230 + cardsHeight + 90);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Dark background matching approved style
  ctx.fillStyle = '#121317';
  ctx.fillRect(0, 0, width, height);

  // Header
  ctx.fillStyle = '#f4f2ee';
  ctx.font = '700 46px Poppins, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Escala de mídia', padding, 108);

  ctx.fillStyle = '#989aa3';
  ctx.font = '500 24px Poppins, system-ui, sans-serif';
  ctx.fillText('IEADAM Petrópolis B', padding, 148);

  ctx.fillStyle = '#f5b50a';
  ctx.font = '800 34px Poppins, system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('PTB', width - padding, 114);
  ctx.textAlign = 'left';

  let y = 200;
  const weekdayShort = getWeekdayShort(dateStr);

  for (const service of services) {
    const cardH = 148 + service.items.length * rowH;

    // Card surface
    drawRoundedRect(ctx, padding, y, innerWidth, cardH, 32);
    ctx.fillStyle = '#1a1c21';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#272a31';
    ctx.stroke();

    // Gold top line
    ctx.save();
    drawRoundedRect(ctx, padding, y, innerWidth, cardH, 32);
    ctx.clip();
    ctx.fillStyle = '#f5b50a';
    ctx.fillRect(padding, y, innerWidth, 8);
    ctx.restore();

    // Service title & meta
    ctx.fillStyle = '#f4f2ee';
    ctx.font = '700 36px Poppins, system-ui, sans-serif';
    ctx.fillText(service.eventName, padding + 44, y + 72);

    ctx.fillStyle = '#989aa3';
    ctx.font = '500 24px Poppins, system-ui, sans-serif';
    ctx.fillText(formatServiceMeta(service, weekdayShort), padding + 44, y + 112);

    // Rows
    let rowY = y + 150;
    service.items.forEach((item, idx) => {
      if (idx > 0) {
        ctx.strokeStyle = '#272a31';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(padding + 44, rowY - 12);
        ctx.lineTo(width - padding - 44, rowY - 12);
        ctx.stroke();
      }

      ctx.fillStyle = '#989aa3';
      ctx.font = '500 28px Poppins, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(item.role, padding + 44, rowY + 34);

      ctx.fillStyle = '#f4f2ee';
      ctx.font = '700 28px Poppins, system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(item.name, width - padding - 44, rowY + 34);
      ctx.textAlign = 'left';

      rowY += rowH;
    });

    y += cardH + 32;
  }

  // Footer
  ctx.fillStyle = '#6b6f7a';
  ctx.font = '500 20px Poppins, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IEADAM Petrópolis B · PT-B Mídia', width / 2, height - 42);

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const label = services[0]?.eventName || 'dia';
    link.download = `escala_${dateStr}_${safeSlug(label)}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, 'image/png');
}
