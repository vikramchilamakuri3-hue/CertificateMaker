// ============================================================
// PDF generation
// ------------------------------------------------------------
// The certificate is rendered as real DOM (see
// components/certificate/CertificateDocument.jsx) so the preview
// and the PDF are pixel-identical: the node is rasterised with
// html2canvas at 2x and placed on an A4 page with jsPDF.
// ============================================================
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { slugify } from './format';

export async function nodeToCanvas(node, scale = 2) {
  if (!node) throw new Error('Nothing to export: the certificate is not on screen yet.');
  return html2canvas(node, {
    scale,
    backgroundColor: '#ffffff',
    logging: false,
    useCORS: true,
    allowTaint: false,
    windowWidth: node.scrollWidth,
    windowHeight: node.scrollHeight,
  });
}

export async function exportNodeToPdf(node, filename, orientation = 'landscape') {
  let canvas;
  try {
    canvas = await nodeToCanvas(node, 2);
  } catch (error) {
    throw new Error(
      `Could not render the certificate. ${error?.message || 'Try again, or reload the page.'}`
    );
  }
  const pdf = new jsPDF({ orientation, unit: 'pt', format: 'a4', compress: true });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const image = canvas.toDataURL('image/jpeg', 0.95);
  pdf.addImage(image, 'JPEG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');
  pdf.save(`${slugify(filename || 'certificate')}.pdf`);
}

export async function nodeToPdfBlob(node, orientation = 'landscape') {
  const canvas = await nodeToCanvas(node, 2);
  const pdf = new jsPDF({ orientation, unit: 'pt', format: 'a4', compress: true });
  const w = pdf.internal.pageSize.getWidth();
  const h = pdf.internal.pageSize.getHeight();
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, w, h, undefined, 'FAST');
  return pdf.output('blob');
}

/** A simple tabular PDF used by the reports section. */
export function tablePdf({ title, subtitle, columns, rows, filename }) {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const margin = 40;
  let y = margin;

  pdf.setFontSize(18);
  pdf.setTextColor(20, 35, 63);
  pdf.text(title, margin, y);
  y += 18;
  pdf.setFontSize(10);
  pdf.setTextColor(110, 120, 135);
  pdf.text(subtitle || '', margin, y);
  y += 20;

  const usable = pdf.internal.pageSize.getWidth() - margin * 2;
  const colWidth = usable / columns.length;

  const header = () => {
    pdf.setFillColor(240, 243, 249);
    pdf.rect(margin, y - 12, usable, 20, 'F');
    pdf.setFontSize(9);
    pdf.setTextColor(60, 72, 90);
    columns.forEach((c, i) => pdf.text(String(c.label), margin + 6 + i * colWidth, y + 2));
    y += 16;
  };

  header();
  pdf.setTextColor(30, 41, 59);
  pdf.setFontSize(9);

  rows.forEach((row) => {
    if (y > pdf.internal.pageSize.getHeight() - margin) {
      pdf.addPage();
      y = margin;
      header();
      pdf.setTextColor(30, 41, 59);
    }
    columns.forEach((c, i) => {
      const value = String(row[c.key] ?? '—');
      pdf.text(value.slice(0, 34), margin + 6 + i * colWidth, y);
    });
    y += 15;
  });

  pdf.save(`${slugify(filename || title)}.pdf`);
}
