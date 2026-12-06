import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_CATEGORY_LABELS,
  ACTIVITY_OUTCOME_LABELS,
  CONTACT_METHOD_LABELS,
  MSCA_PDF_LIMITS,
} from '../domain/constants';
import type { ActivityCategory, AuditExportRequest, JobSearchEntry } from '../domain/types';
import { getTodayLocalDate } from '../domain/validation';
import { formatExportRangeFilename, sortEntriesChronologically } from './auditCsv';

export type PdfSizeStatus = 'ok' | 'caution' | 'over-limit';

export interface GeneratedAuditPdf {
  blob: Blob;
  arrayBuffer: ArrayBuffer;
  byteSize: number;
  filename: string;
  sizeStatus: PdfSizeStatus;
  entryCount: number;
}

export function classifyPdfSize(byteSize: number): PdfSizeStatus {
  if (byteSize > MSCA_PDF_LIMITS.maxBytes) {
    return 'over-limit';
  }
  if (byteSize >= MSCA_PDF_LIMITS.cautionBytes) {
    return 'caution';
  }
  return 'ok';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function generateAuditPdf(
  entries: JobSearchEntry[],
  request: AuditExportRequest,
): GeneratedAuditPdf {
  const sorted = sortEntriesChronologically(entries);
  if (sorted.length === 0) {
    throw new Error('Cannot generate an audit PDF with zero matching entries.');
  }

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'letter',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 36;

  const coveredStart = request.startDate ?? sorted[0].activityDate;
  const coveredEnd = request.endDate ?? sorted[sorted.length - 1].activityDate;
  const generatedDate = getTodayLocalDate();

  // Header Block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text('Employment Insurance (EI) Job Search Record', margin, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Record of Reasonable and Customary Efforts to Obtain Suitable Employment',
    margin,
    57,
  );

  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  const claimantDisplay = request.claimantName.trim() || '________________________________';
  doc.text(`Claimant Name: ${claimantDisplay}`, margin, 78);
  doc.text(`Covered Period: ${coveredStart} to ${coveredEnd}`, margin + 270, 78);
  doc.text(`Generated: ${generatedDate}`, margin + 500, 78);
  doc.text(`Total Activities: ${sorted.length}`, margin + 630, 78);

  // Blank handwritten SIN box (never pre-filled or stored)
  doc.setDrawColor(148, 163, 184);
  doc.setFillColor(248, 250, 252);
  doc.rect(margin, 88, pageWidth - margin * 2, 24, 'FD');
  doc.setFontSize(8.5);
  doc.text(
    'Social Insurance Number (SIN) — complete by hand ONLY if mailing to Service Canada:   [   ] [   ] [   ]  -  [   ] [   ] [   ]  -  [   ] [   ] [   ]',
    margin + 8,
    103,
  );

  // Category Breakdown Strip
  const counts = new Map<ActivityCategory, number>();
  for (const e of sorted) {
    counts.set(e.category, (counts.get(e.category) ?? 0) + 1);
  }
  const summaryParts = ACTIVITY_CATEGORIES.filter((c) => (counts.get(c) ?? 0) > 0).map(
    (c) => `${ACTIVITY_CATEGORY_LABELS[c]}: ${counts.get(c)}`,
  );
  const breakdownLine = `Category Breakdown: ${summaryParts.join('  |  ')}`;
  const splitBreakdown = doc.splitTextToSize(breakdownLine, pageWidth - margin * 2) as string[];
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(splitBreakdown, margin, 126);

  const tableStartY = 126 + splitBreakdown.length * 11 + 8;

  const bodyRows = sorted.map((entry) => {
    const methodLabel =
      entry.contactMethod === 'other' && entry.contactMethodDetail
        ? `Other: ${entry.contactMethodDetail}`
        : CONTACT_METHOD_LABELS[entry.contactMethod];
    const contactAndLink = [methodLabel, entry.contactInfo, entry.jobUrl]
      .filter((part) => part.length > 0)
      .join('\n');

    return [
      entry.activityDate,
      ACTIVITY_CATEGORY_LABELS[entry.category],
      entry.organization || '—',
      entry.position || '—',
      contactAndLink,
      ACTIVITY_OUTCOME_LABELS[entry.outcome],
      entry.notes || '—',
    ];
  });

  autoTable(doc, {
    startY: tableStartY,
    margin: { left: margin, right: margin, bottom: 44 },
    head: [
      [
        'Date',
        'Activity Category',
        'Employer / Organization',
        'Position / Work Sought',
        'Method & Contact / Link',
        'Outcome',
        'Notes',
      ],
    ],
    body: bodyRows,
    showHead: 'everyPage',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 4,
      overflow: 'linebreak',
      textColor: [15, 23, 42],
      valign: 'top',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 58 },
      1: { cellWidth: 105 },
      2: { cellWidth: 105 },
      3: { cellWidth: 100 },
      4: { cellWidth: 135 },
      5: { cellWidth: 78 },
      6: { cellWidth: 'auto' },
    },
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Self-maintained record generated with LogHunt (independent open-source tool; not affiliated with Service Canada). Retain for 6 years.',
      margin,
      pageHeight - 20,
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 20, {
      align: 'right',
    });
  }

  const arrayBuffer = doc.output('arraybuffer');
  const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
  const byteSize = arrayBuffer.byteLength;

  return {
    blob,
    arrayBuffer,
    byteSize,
    filename: formatExportRangeFilename(sorted, request.startDate, request.endDate, 'pdf'),
    sizeStatus: classifyPdfSize(byteSize),
    entryCount: sorted.length,
  };
}
