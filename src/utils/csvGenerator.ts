import { GalleryItem, HazardItem } from '../types';

function escapeCsvCell(val: any): string {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""');
  return `"${str}"`;
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return '9-8-2025';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '9-8-2025';
    return `${d.getMonth() + 1}-${d.getDate()}-${d.getFullYear()}`;
  } catch (e) {
    return '9-8-2025';
  }
}

export function exportGalleryToCsv(items: GalleryItem[], activeFilterLabel: string = 'All') {
  if (!items || items.length === 0) {
    alert('No gallery items available to export in this section.');
    return;
  }

  // Header metadata block matching exact specification
  const topRows = [
    'Hazard and Mitigation Analyzer – One Rail,,,,,,,,,,,,,,,,,,',
    'Time Frame: (enter manually),,,,,,,,,,,,,,,,,,',
    ',,,,,,,,,,,,,,,,,,'
  ];

  const headers = [
    'Item #',
    'Image #',
    'Image Filename',
    'Hazard Description',
    'Applicable OSHA (1910/1926)',
    'Applicable FTA',
    'Applicable FRA',
    'Applicable DOT/FMCSA',
    'Other Regulatory Bodies (NFPA, EPA, State, Local, Company Policy)',
    'Suggested Mitigation',
    'Training Needed (Yes/No)',
    'Best Practices (Mitigator Assist)',
    'Hierarchy of Controls',
    'Observed Hazard Date',
    'Location',
    'Category',
    'Status',
    'Assigned To',
    'Notes / Comments'
  ];

  const assignees = ['James Fallis', 'David Schmude', 'Alex Rivera'];

  const rows = items.map((item, index) => {
    const itemNum = index + 1;
    const imgNum = index + 1;

    // Filename determination
    let filename = item.title || `Item_${itemNum}`;
    if (!filename.match(/\.(png|jpg|jpeg|mov|mp4|webm)$/i)) {
      filename += item.type === 'video' ? '.mp4' : '.jpg';
    }

    const hazards: HazardItem[] = item.analysisData?.detectedHazards || [];
    const summary = item.analysisData?.summary || '';

    // Hazard Description
    let hazardDesc = '';
    if (hazards.length > 0) {
      hazardDesc = hazards.map((h) => `${h.title}${h.description ? `: ${h.description}` : ''}`).join('; ');
    } else {
      hazardDesc = summary || item.title || 'General safety review item.';
    }

    // Categorize OSHA, FTA, FRA, DOT, Other regulations
    const oshaLines: string[] = [];
    const ftaLines: string[] = [];
    const fraLines: string[] = [];
    const dotLines: string[] = [];
    const otherLines: string[] = [];

    hazards.forEach((h) => {
      const ref = h.oshaReference || '';
      const cat = (h.category || '').toLowerCase();

      if (ref.includes('FTA') || (ref.includes('218') && cat.includes('transit'))) {
        ftaLines.push(`${ftaLines.length + 1}) ${ref} – ${h.title}`);
      } else if (ref.includes('FRA') || ref.includes('218') || cat.includes('rail')) {
        fraLines.push(`${fraLines.length + 1}) ${ref} – ${h.title}`);
      } else if (ref.includes('DOT') || ref.includes('FMCSA') || ref.includes('393') || ref.includes('396')) {
        dotLines.push(`${dotLines.length + 1}) ${ref} – ${h.title}`);
      } else if (ref.includes('NFPA') || ref.includes('EPA') || ref.includes('ANSI') || ref.includes('Fire Code')) {
        otherLines.push(`${otherLines.length + 1}) ${ref} – ${h.title}`);
      } else if (ref) {
        oshaLines.push(`${oshaLines.length + 1}) ${ref} – ${h.title}`);
      } else {
        oshaLines.push(`${oshaLines.length + 1}) OSHA General Duty Clause – ${h.title}`);
      }
    });

    const oshaStr = oshaLines.join('\n');
    const ftaStr = ftaLines.join('\n');
    const fraStr = fraLines.join('\n');
    const dotStr = dotLines.join('\n');
    const otherStr = otherLines.join('\n');

    // Suggested Mitigation
    let mitigationStr = '';
    if (hazards.length > 0) {
      mitigationStr = hazards.map((h, i) => `${i + 1}) ${h.correctiveAction || 'Verify and remediate onsite.'}`).join('\n');
    } else if (item.analysisData?.recommendedProtocol) {
      mitigationStr = `1) ${item.analysisData.recommendedProtocol}`;
    } else {
      mitigationStr = '1) Perform standard pre-task hazard inspection.';
    }

    // Training Needed
    const trainingNeeded = (
      item.riskLevel === 'CRITICAL' ||
      item.riskLevel === 'HIGH' ||
      mitigationStr.toLowerCase().includes('training') ||
      mitigationStr.toLowerCase().includes('certif')
    ) ? 'Yes' : 'No';

    // Best Practices
    const positives = item.analysisData?.positiveObservations || [];
    const bestPractices = positives.length > 0 
      ? positives.join('; ') 
      : 'Pre-task briefing; daily equipment verification; competent supervisor oversight.';

    // Hierarchy of Controls
    let hierarchy = 'Administrative/Engineering';
    const catStr = (hazards[0]?.category || item.tags?.[0] || '').toLowerCase();
    if (catStr.includes('ppe')) {
      hierarchy = 'PPE; Admin/Eng';
    } else if (catStr.includes('machinery') || catStr.includes('guard') || catStr.includes('scaffolding')) {
      hierarchy = 'Engineering/Admin';
    } else if (catStr.includes('access') || catStr.includes('egress') || catStr.includes('traffic')) {
      hierarchy = 'Administrative';
    }

    // Date
    const obsDate = formatDate(item.createdAt);

    // Location
    let location = 'One Rail – Work Zone';
    if (catStr.includes('shop') || catStr.includes('warehouse')) location = 'One Rail – Shop/Warehouse';
    else if (catStr.includes('yard')) location = 'One Rail – Yard';
    else if (catStr.includes('road')) location = 'One Rail – Roadway';

    // Primary Category
    let primaryCategory = hazards[0]?.category || item.tags?.[0] || 'PPE';
    if (primaryCategory.toLowerCase().includes('tripping') || primaryCategory.toLowerCase().includes('access')) {
      primaryCategory = 'Access / Egress';
    } else if (primaryCategory.toLowerCase().includes('ppe')) {
      primaryCategory = 'PPE';
    } else if (primaryCategory.toLowerCase().includes('crane') || primaryCategory.toLowerCase().includes('lifting')) {
      primaryCategory = 'Cranes / Lifting';
    } else if (primaryCategory.toLowerCase().includes('chem') || primaryCategory.toLowerCase().includes('hazard')) {
      primaryCategory = 'Hazardous Materials';
    } else if (primaryCategory.toLowerCase().includes('traffic')) {
      primaryCategory = 'Traffic Control / Work Zones';
    }

    // Status & Assignee
    const status = 'Open';
    const assignedTo = assignees[index % assignees.length];

    // Notes
    let notes = '';
    if (item.type === 'video' || item.duration) {
      notes = `Source: Video Stream | Duration: ${item.duration || 'N/A'} | Human Review: Yes`;
    }

    return [
      escapeCsvCell(itemNum),
      escapeCsvCell(imgNum),
      escapeCsvCell(filename),
      escapeCsvCell(hazardDesc),
      escapeCsvCell(oshaStr),
      escapeCsvCell(ftaStr),
      escapeCsvCell(fraStr),
      escapeCsvCell(dotStr),
      escapeCsvCell(otherStr),
      escapeCsvCell(mitigationStr),
      escapeCsvCell(trainingNeeded),
      escapeCsvCell(bestPractices),
      escapeCsvCell(hierarchy),
      escapeCsvCell(obsDate),
      escapeCsvCell(location),
      escapeCsvCell(primaryCategory),
      escapeCsvCell(status),
      escapeCsvCell(assignedTo),
      escapeCsvCell(notes)
    ];
  });

  const csvString = [
    ...topRows,
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.join(','))
  ].join('\r\n');

  // \uFEFF UTF-8 BOM ensures Excel and Google Sheets open text without character corruption
  const blob = new Blob(['\uFEFF' + csvString], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement('a');
  link.href = url;
  
  const dateStr = new Date().toISOString().slice(0, 10);
  link.setAttribute('download', `Hazard_and_Mitigation_Analyzer_One_Rail_${dateStr}.csv`);
  
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
