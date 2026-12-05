import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface ExportSubmissionRow {
  trackingCode: string;
  studentLastName: string;
  studentFirstName: string;
  className: string;
  schoolName: string;
  totalScore: number | null;
  maxScore: number;
  startedAt: string;
  submittedAt: string | null;
  elapsedSeconds: number;
  status: string;
}

export function formatDurationFrench(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins} min ${secs.toString().padStart(2, '0')} s`;
}

export function translateStatusFrench(status: string): string {
  switch (status) {
    case 'graded':
      return 'Corrigée';
    case 'auto_graded':
      return 'Pré-corrigée (manuel requis)';
    case 'submitted':
      return 'Remise';
    default:
      return 'En cours';
  }
}

export function exportExamResultsToExcel(examTitle: string, shareCode: string, rows: ExportSubmissionRow[]) {
  const sheetData = rows.map((r) => ({
    'Code Suivi': r.trackingCode,
    Nom: r.studentLastName,
    Prénom: r.studentFirstName,
    Classe: r.className,
    Établissement: r.schoolName,
    'Note obtenue': r.totalScore !== null ? r.totalScore : 'En attente',
    Barème: r.maxScore,
    'Heure participation': new Date(r.startedAt).toLocaleString('fr-FR'),
    'Heure remise': r.submittedAt ? new Date(r.submittedAt).toLocaleString('fr-FR') : '—',
    'Temps passé': formatDurationFrench(r.elapsedSeconds),
    Statut: translateStatusFrench(r.status),
  }));

  const worksheet = XLSX.utils.json_to_sheet(sheetData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Résultats OEM');
  XLSX.writeFile(workbook, `OEM_Resultats_${shareCode}.xlsx`);
}

async function fetchImageDataUrl(url: string): Promise<string | null> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function exportExamResultsToPdf(params: {
  platformName: string;
  examTitle: string;
  shareCode: string;
  subjectName: string;
  className: string;
  schoolName: string;
  logoUrl?: string | null;
  rows: ExportSubmissionRow[];
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFillColor(59, 15, 112); // #3B0F70
  doc.rect(0, 0, 297, 26, 'F');

  let textStartX = 14;
  if (params.logoUrl) {
    const dataUrl = await fetchImageDataUrl(params.logoUrl);
    if (dataUrl) {
      try {
        doc.addImage(dataUrl, 'PNG', 12, 4, 18, 18);
        textStartX = 34;
      } catch {
        // Skip unsupported image encoding gracefully
      }
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text(params.platformName || 'OEM — Objectif Examens Mali', textStartX, 11);
  doc.setFontSize(10);
  doc.setTextColor(212, 175, 55); // #D4AF37
  doc.text(
    `Procès-verbal des résultats · ${params.examTitle} (${params.shareCode})`,
    textStartX,
    18
  );

  doc.setTextColor(30, 27, 46);
  doc.setFontSize(9);
  doc.text(
    `Matière : ${params.subjectName}   |   Classe : ${params.className}   |   Établissement : ${params.schoolName}   |   Édité le ${new Date().toLocaleDateString('fr-FR')}`,
    14,
    34
  );

  autoTable(doc, {
    startY: 39,
    head: [
      [
        'Suivi',
        'Nom & Prénom',
        'Classe',
        'Établissement',
        'Note',
        'Participation',
        'Remise',
        'Durée',
        'Statut',
      ],
    ],
    body: params.rows.map((r) => [
      r.trackingCode,
      `${r.studentLastName} ${r.studentFirstName}`,
      r.className,
      r.schoolName,
      r.totalScore !== null ? `${r.totalScore} / ${r.maxScore}` : `— / ${r.maxScore}`,
      new Date(r.startedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      r.submittedAt
        ? new Date(r.submittedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
        : '—',
      formatDurationFrench(r.elapsedSeconds),
      translateStatusFrench(r.status),
    ]),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [59, 15, 112], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [248, 246, 252] },
  });

  doc.save(`OEM_PV_${params.shareCode}.pdf`);
}
