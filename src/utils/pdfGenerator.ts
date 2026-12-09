import { jsPDF } from 'jspdf';
import { GalleryItem, User, AISafetyAnalysis } from '../types';

export const downloadPdfReport = (item: GalleryItem, user?: User | null) => {
  const analysis: AISafetyAnalysis | undefined = item.analysisData;

  if (!analysis) {
    if (typeof window !== 'undefined') {
      alert('PDF export is only available for media items that have passed through the AI Safety Inspector.');
    }
    return;
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const now = new Date().toLocaleString();

  // Primary Theme Colors
  const primaryColor = '#0f172a'; // slate-900
  const cyanAccent = '#06b6d4'; // cyan-500
  const redAlert = '#ef4444'; // red-500
  const amberAlert = '#f59e0b'; // amber-500
  const greenPassed = '#10b981'; // emerald-500

  // 1. Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, 210, 32, 'F');

  // Title
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('GoCSPS MOBILE', 14, 15);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(6, 182, 212); // Cyan
  doc.text('OSHA & ISO AI VISUAL SAFETY INSPECTION CERTIFICATE', 14, 23);

  // Doc Metadata right side
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(`Doc ID: ${item.id}`, 145, 12);
  doc.text(`Generated: ${now}`, 145, 17);
  doc.text(`Platform: GoCSPS AR Vision Engine`, 145, 22);

  let y = 40;

  // 2. Inspection Overview Card
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, y, 182, 34, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Inspection Subject: ${item.title}`, 18, y + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Inspector: ${user?.name || 'Authorized Field Safety Inspector'} (${user?.email || 'N/A'})`, 18, y + 15);
  doc.text(`Role & Facility: ${user?.role || 'Safety Officer'} - ${user?.company || 'GoCSPS Industrial Site'}`, 18, y + 21);
  doc.text(`Media Source: ${item.source === 'ar_glasses' ? 'GoCSPS AR Glasses HUD (5.8GHz Live)' : 'Mobile Upload Vault'}`, 18, y + 27);

  // Score Box inside Card
  const score = item.safetyScore ?? analysis?.safetyScore ?? 85;
  const risk = item.riskLevel ?? analysis?.riskLevel ?? 'MODERATE';

  if (score >= 80) {
    doc.setFillColor(209, 250, 229);
    doc.setTextColor(6, 95, 70);
  } else if (score >= 60) {
    doc.setFillColor(254, 243, 199);
    doc.setTextColor(146, 64, 14);
  } else {
    doc.setFillColor(254, 226, 226);
    doc.setTextColor(153, 27, 27);
  }

  doc.roundedRect(145, y + 5, 45, 24, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`${score}%`, 160, y + 16, { align: 'center' });
  doc.setFontSize(8);
  doc.text(`${risk} RISK`, 160, y + 23, { align: 'center' });

  y += 42;

  // 3. AI Safety Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('EXECUTIVE SAFETY SUMMARY', 14, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  const summaryText = analysis?.summary || 'Visual media evaluated against OSHA 1910 and 1926 standards. Detailed hazard breakdown and required corrective actions logged below.';
  const splitSummary = doc.splitTextToSize(summaryText, 182);
  doc.text(splitSummary, 14, y);
  y += splitSummary.length * 5 + 6;

  // 4. Detected Hazards & Violations Section
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('KEY BREAKDOWN OF HAZARDS & OSHA VIOLATIONS', 14, y);
  y += 6;

  const hazards = Array.isArray(analysis?.detectedHazards) ? analysis.detectedHazards : [];

  hazards.forEach((hazard, idx) => {
    const titleStr = String(hazard?.title || 'Safety Observation');
    const sevStr = String(hazard?.severity || 'WARNING');
    const catStr = String(hazard?.category || 'General');
    const refStr = String(hazard?.oshaReference || 'OSHA 1910/1926');
    const actionStr = String(hazard?.correctiveAction || 'Verify and remediate onsite.');

    const titleLines = doc.splitTextToSize(`${idx + 1}. ${titleStr}`, 170);
    const actionLines = doc.splitTextToSize(`Corrective Action: ${actionStr}`, 170);
    const cardHeight = Math.max(24, 14 + titleLines.length * 4 + actionLines.length * 4);

    if (y + cardHeight > 275) {
      doc.addPage();
      y = 20;
    }

    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(14, y, 182, cardHeight, 2, 2, 'FD');

    // Severity indicator
    if (sevStr === 'CRITICAL') {
      doc.setFillColor(239, 68, 68);
    } else {
      doc.setFillColor(245, 158, 11);
    }
    doc.rect(14, y, 4, cardHeight, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(titleLines, 22, y + 6);

    const metaY = y + 6 + titleLines.length * 4;
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`Severity: ${sevStr} | Category: ${catStr} | Ref: ${refStr}`, 22, metaY);

    doc.setTextColor(15, 23, 42);
    doc.text(actionLines, 22, metaY + 5);

    y += cardHeight + 4;
  });

  y += 4;

  // 5. PPE Compliance Checklist
  if (y > 240) {
    doc.addPage();
    y = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('PPE COMPLIANCE AUDIT CHECKLIST', 14, y);
  y += 6;

  const ppeItems = Array.isArray(analysis?.ppeChecklist) ? analysis.ppeChecklist : [];

  if (ppeItems.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No separate PPE checklist entries provided for this inspection.', 14, y + 4);
    y += 10;
  }

  ppeItems.forEach((ppe) => {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }

    doc.setFillColor(248, 250, 252);
    doc.rect(14, y, 182, 8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`• ${String(ppe?.item || 'PPE')}:`, 18, y + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`${String(ppe?.notes || '')}`, 65, y + 5.5);

    if (ppe?.status === 'PASSED') {
      doc.setTextColor(16, 185, 129);
    } else {
      doc.setTextColor(239, 68, 68);
    }
    doc.setFont('helvetica', 'bold');
    doc.text(String(ppe?.status || 'CHECK'), 175, y + 5.5, { align: 'right' });

    y += 9;
  });

  // Footer Signature Block
  y = Math.max(y + 10, 260);
  if (y > 270) {
    doc.addPage();
    y = 250;
  }

  doc.setDrawColor(203, 213, 225);
  doc.line(14, y, 196, y);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Certified by GoCSPS Automated AI Hazard Engine. Strictly for industrial & safety compliance auditing.', 14, y + 6);
  doc.text(`Inspector Signature: _______________________  Date: ${new Date().toLocaleDateString()}`, 14, y + 12);

  // Save PDF
  const filename = `GoCSPS_Safety_Report_${item.title.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
  doc.save(filename);
};
