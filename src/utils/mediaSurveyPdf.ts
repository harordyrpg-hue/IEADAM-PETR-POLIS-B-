import { jsPDF } from 'jspdf';
import { MediaSurveyResponse } from '../types.js';

export function exportMediaSurveyReportPDF(responses: MediaSurveyResponse[]): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  const total = responses.length;
  const avgPerf =
    total > 0
      ? responses.reduce((acc, r) => acc + (Number(r.performanceScore) || 0), 0) / total
      : 0;
  const avgImprove =
    total > 0
      ? responses.reduce((acc, r) => acc + (Number(r.improvementNeedScore) || 0), 0) / total
      : 0;

  // Header Accent Bar (Indigo + Studio Amber)
  doc.setFillColor(79, 70, 229);
  doc.rect(0, 0, pageWidth * 0.68, 5, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(pageWidth * 0.68, 0, pageWidth * 0.32, 5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  doc.text('PESQUISA · MINISTÉRIO DE MÍDIA E CRIATIVIDADE', margin, y);

  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `IEADAM Petrópolis B · Relatório de Sugestões e Métricas · Emitido em ${new Date().toLocaleString('pt-BR')}`,
    margin,
    y
  );

  y += 7;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, contentWidth, 15, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Total de Respostas: ${total}    |    Média Desempenho (P1): ${avgPerf.toFixed(
      1
    )} / 10    |    Média Necessidade de Melhoria (P2): ${avgImprove.toFixed(1)} / 10`,
    margin + 5,
    y + 9.2
  );

  y += 22;

  const ensureSpace = (needed: number) => {
    if (y + needed > 282) {
      doc.addPage();
      y = 16;
    }
  };

  responses.forEach((r, idx) => {
    ensureSpace(48);

    // Respondent Banner
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(margin, y, contentWidth, 9.5, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(
      `#${idx + 1} · ${r.respondentName}  (${r.whatsapp})`,
      margin + 4,
      y + 6.2
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(252, 211, 77);
    doc.text(
      `Desempenho: ${r.performanceScore}/10   |   Melhoria: ${r.improvementNeedScore}/10   |   ${r.responseCode}`,
      pageWidth - margin - 4,
      y + 6.2,
      { align: 'right' }
    );
    y += 12.5;

    const qaList: [string, string][] = [
      ['3. Trabalho que gostou:', r.likedWork || '—'],
      ['4. Trabalhos/atividades sugeridas:', r.suggestedActivities || '—'],
      ['5. O que acrescentar na equipe:', r.whatToAdd || '—'],
      ['6. O que pode melhorar:', r.whatToImprove || '—'],
      ['7. Sugestões e ideias livres:', r.suggestionsAndIdeas || '—'],
    ];

    qaList.forEach(([label, answer]) => {
      const wrapped = doc.splitTextToSize(answer, contentWidth - 8);
      const blockHeight = 5 + wrapped.length * 4;
      ensureSpace(blockHeight + 2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(79, 70, 229);
      doc.text(label, margin + 2, y);
      y += 4;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      doc.text(wrapped, margin + 2, y);
      y += wrapped.length * 4 + 2;
    });

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;
  });

  doc.save(`pesquisa_midia_criatividade_${new Date().toISOString().slice(0, 10)}.pdf`);
}
