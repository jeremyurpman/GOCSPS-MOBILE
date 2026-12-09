import ExcelJS from 'exceljs';
import { GalleryItem, HazardItem } from '../types';
import {
  formatSecondsToMMSS,
  isVideoGalleryItem,
  parseTimestampToSeconds,
  populateHazardFrameImages,
} from './galleryUtils';
import { getVideoBlob } from './mediaStorage';

function formatDate(dateStr?: string): string {
  if (!dateStr) return new Date().toLocaleDateString();
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return new Date().toLocaleDateString();
    return `${d.getMonth() + 1}-${d.getDate()}-${d.getFullYear()}`;
  } catch (e) {
    return new Date().toLocaleDateString();
  }
}

interface LoadedImageData {
  base64: string;
  extension: 'png' | 'jpeg';
  width: number;
  height: number;
}

function measureDataUrlDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve({ width: 1280, height: 720 });
      return;
    }
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width || 1280,
        height: img.naturalHeight || img.height || 720,
      });
    };
    img.onerror = () => resolve({ width: 1280, height: 720 });
    img.src = dataUrl;
  });
}

async function getImageBase64(url: string): Promise<LoadedImageData | null> {
  if (!url) return null;

  if (url.startsWith('data:image/')) {
    const ext = url.includes('png') ? 'png' : 'jpeg';
    const dims = await measureDataUrlDimensions(url);
    return { base64: url, extension: ext, width: dims.width, height: dims.height };
  }

  if (url.startsWith('blob:') && !url.includes('image')) {
    return null;
  }

  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return null;

    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        if (result && result.startsWith('data:image/')) {
          resolve(result);
        } else {
          resolve(null);
        }
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });

    if (!dataUrl) return null;
    const ext = dataUrl.includes('png') ? 'png' : 'jpeg';
    const dims = await measureDataUrlDimensions(dataUrl);
    return { base64: dataUrl, extension: ext, width: dims.width, height: dims.height };
  } catch (e) {
    return null;
  }
}

interface ExportRowEntry {
  item: GalleryItem;
  hazard: HazardItem | null;
  calloutNum: string;
  imageNum: number;
  isVideo: boolean;
  timestampLabel: string;
  timestampSeconds: number;
  imageSource: string;
  filename: string;
}

const SUMMARY_CATEGORIES = [
  'Access / Egress',
  'Housekeeping',
  'Material Storage',
  'Hazardous Materials',
  'Electrical',
  'Fire Protection',
  'Hot Work',
  'PPE',
  'Cranes / Lifting',
  'Traffic Control / Work Zones',
  'Machine Guarding',
  'Scaffolding / Work at Height',
  'Other',
  'Confined Spaces',
];

function normalizeCategory(rawCat?: string, title?: string): string {
  const s = `${rawCat || ''} ${title || ''}`.toLowerCase();
  if (s.includes('access') || s.includes('egress') || s.includes('trip') || s.includes('slip') || s.includes('walkway')) {
    return 'Access / Egress';
  }
  if (s.includes('housekeeping') || s.includes('debris') || s.includes('clutter') || s.includes('sanitation')) {
    return 'Housekeeping';
  }
  if (s.includes('storage') || s.includes('stack') || s.includes('pallet')) {
    return 'Material Storage';
  }
  if (s.includes('chem') || s.includes('hazmat') || s.includes('spill') || s.includes('contamin')) {
    return 'Hazardous Materials';
  }
  if (s.includes('electr') || s.includes('gfci') || s.includes('cord') || s.includes('voltage') || s.includes('loto') || s.includes('panel') || s.includes('arc')) {
    return 'Electrical';
  }
  if (s.includes('fire') || s.includes('extinguisher') || s.includes('flammable')) {
    return 'Fire Protection';
  }
  if (s.includes('hot work') || s.includes('weld') || s.includes('spatter') || s.includes('spark') || s.includes('torch')) {
    return 'Hot Work';
  }
  if (s.includes('ppe') || s.includes('glass') || s.includes('helmet') || s.includes('hard hat') || s.includes('glove') || s.includes('vest') || s.includes('boot') || s.includes('hairnet')) {
    return 'PPE';
  }
  if (s.includes('crane') || s.includes('lift') || s.includes('hoist') || s.includes('rigging') || s.includes('forklift')) {
    return 'Cranes / Lifting';
  }
  if (s.includes('traffic') || s.includes('work zone') || s.includes('rail') || s.includes('track') || s.includes('roadway')) {
    return 'Traffic Control / Work Zones';
  }
  if (s.includes('machine') || s.includes('guard') || s.includes('curtain') || s.includes('pinch') || s.includes('robot')) {
    return 'Machine Guarding';
  }
  if (s.includes('scaffold') || s.includes('height') || s.includes('fall') || s.includes('ladder') || s.includes('harness')) {
    return 'Scaffolding / Work at Height';
  }
  if (s.includes('confined')) {
    return 'Confined Spaces';
  }
  return 'Other';
}

function normalizeAssessment(hazard: HazardItem | null): string {
  if (!hazard) return 'Potential - verify onsite';
  const raw = (hazard.assessmentType || '').toLowerCase();
  if (raw.includes('potential') || raw.includes('control')) return 'Potential - verify onsite';
  if (raw.includes('unable')) return 'Unable to assess';
  if (raw.includes('confirmed')) return 'Confirmed finding (onsite)';
  if (raw.includes('observed')) return 'Observed concern';
  return hazard.verifyOnsite && hazard.disposition === 'Pending verification'
    ? 'Potential - verify onsite'
    : 'Observed concern';
}

function resolveTrainingFlag(hazard: HazardItem | null, mitigation = ''): 'Yes' | 'No' | 'To verify' {
  if (
    hazard?.trainingStatus === 'Yes' ||
    hazard?.trainingStatus === 'No' ||
    hazard?.trainingStatus === 'To verify'
  ) {
    return hazard.trainingStatus;
  }
  if (hazard?.trainingNeeded !== undefined) {
    return hazard.trainingNeeded ? 'Yes' : 'No';
  }
  if (
    hazard &&
    (hazard.severity === 'CRITICAL' ||
      hazard.severity === 'WARNING' ||
      (mitigation || '').toLowerCase().includes('train'))
  ) {
    return 'Yes';
  }
  return 'No';
}

function resolveDisposition(hazard: HazardItem | null): { disposition: string; reason: string } {
  if (!hazard) {
    return {
      disposition: 'Retain finding',
      reason: 'Clean visual frame; verify onsite with qualified HSE professional.',
    };
  }
  const assessment = normalizeAssessment(hazard);
  const isObserved =
    assessment === 'Observed concern' || assessment === 'Confirmed finding (onsite)';
  const disposition =
    hazard.disposition || (isObserved ? 'Retain finding' : 'Pending verification');
  const reason =
    hazard.dispositionReason ||
    (disposition === 'Retain finding'
      ? 'Visually confirmed condition in frame; retain corrective finding and verify remediation onsite before closure.'
      : 'No onsite result supplied. Record evidence/reviewer/date; reconcile Field Verification and Photo Evidence before closure.');
  return { disposition, reason };
}

const NAV_TABS: { label: string; sheet: string }[] = [
  { label: 'Tracker', sheet: 'Hazard Tracker' },
  { label: 'Photo Evidence', sheet: 'Photo Evidence' },
  { label: 'Field Verification', sheet: 'Field Verification' },
  { label: 'Other Regulatory Bodies', sheet: 'Other Regulatory Bodies' },
  { label: 'Analysis Context', sheet: 'Analysis Context' },
  { label: 'Summary', sheet: 'Summary' },
  { label: 'Draft Observations', sheet: 'Draft Observations' },
  { label: 'Read Me', sheet: 'Read Me' },
];

function styleNavRow(worksheet: ExcelJS.Worksheet, activeSheetName: string, totalCols: number, startRow = 3) {
  const navRow = worksheet.getRow(startRow);
  navRow.height = 24;

  for (let c = 1; c <= totalCols; c++) {
    const cell = navRow.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F8FC' } };
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  }

  NAV_TABS.forEach((tab, idx) => {
    const colIdx = idx + 1;
    if (colIdx > totalCols) return;
    const cell = navRow.getCell(colIdx);
    const isActive = tab.sheet === activeSheetName;
    cell.value = {
      formula: `HYPERLINK("#'${tab.sheet}'!A1", "${tab.label}")`,
      result: tab.label,
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.font = {
      name: 'Calibri',
      size: 10,
      bold: isActive,
      underline: true,
      color: { argb: isActive ? 'FF0F2744' : 'FF1D4ED8' },
    };
  });
}

function inferOshaSourceUrl(oshaRef?: string): string {
  if (!oshaRef) return 'https://www.osha.gov/laws-regs/regulations/standardnumber';
  const match1910 = oshaRef.match(/1910\.(\d+)/);
  if (match1910) {
    return `https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.${match1910[1]}`;
  }
  const match1926 = oshaRef.match(/1926\.(\d+)/);
  if (match1926) {
    return `https://www.osha.gov/laws-regs/regulations/standardnumber/1926/1926.${match1926[1]}`;
  }
  if (oshaRef.includes('49 CFR') || oshaRef.includes('FRA')) {
    return 'https://www.ecfr.gov/current/title-49';
  }
  if (oshaRef.includes('EM 385')) {
    return 'https://www.publications.usace.army.mil/Portals/76/EM%20385-1-1%20_EFFECTIVE%2015%20MARCH%202024.pdf';
  }
  if (oshaRef.includes('21 CFR')) {
    return 'https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-117';
  }
  if (oshaRef.includes('9 CFR')) {
    return 'https://www.ecfr.gov/current/title-9/chapter-III';
  }
  return 'https://www.osha.gov/laws-regs/regulations/standardnumber';
}

function deriveHierarchy(hazard: HazardItem | null, item: GalleryItem): string {
  if (hazard?.hierarchyOfControls) return hazard.hierarchyOfControls;
  const cat = (hazard?.category || item.tags?.[0] || '').toLowerCase();
  if (cat.includes('ppe')) return 'PPE; Administrative Controls';
  if (cat.includes('machinery') || cat.includes('guard') || cat.includes('electrical') || cat.includes('fall')) {
    return 'Engineering Controls; Administrative Controls';
  }
  if (cat.includes('tripping') || cat.includes('housekeeping')) return 'Elimination; Administrative Controls';
  return 'Administrative Controls; PPE';
}

interface AuthorityBreakdownRow {
  publisher: string;
  authorityType: string;
  citation: string;
  requirementGap: string;
  whyApplies: string;
  mitigation: string;
  trainingNeeded: string;
  trainingDetails: string;
  bestPractices: string;
  hierarchy: string;
  verificationNeeded: string;
  limitations: string;
  jurisdiction: string;
  regConfidence: string;
  url: string;
  refAssessment: 'Applicable' | 'Potential - verify' | 'Not applicable';
  notes: string;
}

function buildAuthorityEntries(hazard: HazardItem | null, item: GalleryItem): AuthorityBreakdownRow[] {
  const cat = (hazard?.category || item.tags?.[0] || '').toLowerCase();
  const stds = item.analysisData?.selectedStandards || [];
  const foodStds = item.analysisData?.selectedFoodStandards || [];
  const siteCtx = item.analysisData?.siteContext || 'Industrial / Field Operations';
  const title = hazard ? hazard.title : 'General Site Compliance';
  const mitigation = hazard?.correctiveAction || 'Confirm compliance controls onsite with qualified HSE professional.';
  const verNeeded = hazard?.verificationNeeded || `Verify ${title} compliance onsite.`;
  const trainingFlag = resolveTrainingFlag(hazard, mitigation);
  const trainingDetails =
    hazard?.trainingDetails ||
    (trainingFlag === 'Yes'
      ? `${hazard?.category || 'Safety'} hazard recognition & regulatory qualification`
      : trainingFlag === 'To verify'
      ? `Verify worker ${hazard?.category || 'safety'} qualification & job briefing records onsite`
      : 'Standard site orientation');
  const bestPractices =
    hazard?.bestPractices ||
    item.analysisData?.positiveObservations?.join('; ') ||
    'Pre-task safety briefing (JSA) and supervisor inspection.';
  const hierarchy = deriveHierarchy(hazard, item);
  const regConf = hazard?.regulatoryConfidence || 'High';

  if (hazard?.authorityRefs && hazard.authorityRefs.length > 0) {
    return hazard.authorityRefs.map((ref) => ({
      publisher: ref.publisher || 'Regulatory Authority',
      authorityType: ref.authorityType || 'Reference Standard',
      citation: ref.citation || 'Applicable Standard',
      requirementGap: ref.requirementGap || hazard.oshaMissingDetails || hazard.description,
      whyApplies: ref.whyApplies || `Cross-correlated for ${siteCtx}.`,
      mitigation,
      trainingNeeded: trainingFlag,
      trainingDetails,
      bestPractices,
      hierarchy,
      verificationNeeded: verNeeded,
      limitations:
        hazard.evidenceLimitations ||
        'Visual screening only; confirm contract applicability, labels, and measurements onsite.',
      jurisdiction: siteCtx,
      regConfidence: regConf,
      url: ref.url || inferOshaSourceUrl(ref.citation),
      refAssessment:
        ref.refAssessment === 'Applicable' ||
        ref.refAssessment === 'Not applicable' ||
        ref.refAssessment === 'Potential - verify'
          ? ref.refAssessment
          : 'Potential - verify',
      notes: hazard.otherAuthorities || ref.whyApplies || '',
    }));
  }

  const rows: AuthorityBreakdownRow[] = [];

  // 1. USACE EM 385-1-1 (2024)
  let emCite = 'USACE EM 385-1-1 (2024) – General Safety & Health Provisions';
  if (cat.includes('electr')) emCite = 'USACE EM 385-1-1 (2024) Ch. 11 – Electrical Safety & Hazardous Energy';
  else if (cat.includes('fall') || cat.includes('scaffold')) emCite = 'USACE EM 385-1-1 (2024) Ch. 21 – Fall Protection';
  else if (cat.includes('ppe')) emCite = 'USACE EM 385-1-1 (2024) Ch. 05 – Personal Protective & Safety Equipment';
  else if (cat.includes('machin') || cat.includes('guard')) emCite = 'USACE EM 385-1-1 (2024) Ch. 16 – Machinery & Guarding';

  rows.push({
    publisher: 'USACE',
    authorityType: 'Military / Federal Engineering Manual',
    citation: emCite,
    requirementGap: hazard?.oshaMissingDetails || `${title} requires documented engineering/administrative safeguards under EM 385-1-1.`,
    whyApplies: `Cross-correlated for ${siteCtx}${stds.some((s) => s.includes('385')) ? ' (Explicitly selected in checklist)' : ''}.`,
    mitigation,
    trainingNeeded: trainingFlag,
    trainingDetails,
    bestPractices,
    hierarchy,
    verificationNeeded: verNeeded,
    limitations: 'Visual screening only; confirm contract applicability and physical measurements onsite.',
    jurisdiction: siteCtx,
    regConfidence: stds.some((s) => s.includes('385')) ? 'High' : regConf,
    url: 'https://www.publications.usace.army.mil/Portals/76/EM%20385-1-1%20_EFFECTIVE%2015%20MARCH%202024.pdf',
    refAssessment: stds.some((s) => s.includes('385')) ? 'Applicable' : 'Potential - verify',
    notes: hazard?.otherAuthorities || 'EM 385-1-1 (2024) cross-correlation.',
  });

  // 2. Consensus Standard (NFPA / ANSI / ISEA)
  let consensusPub = 'ANSI / ISEA';
  let consensusCite = 'ANSI/ISEA Z87.1 / Z89.1 / ASTM F2413 (PPE Standards)';
  let consensusUrl = 'https://www.ansi.org/';
  if (cat.includes('electr')) {
    consensusPub = 'NFPA';
    consensusCite = 'NFPA 70E (2024) – Standard for Electrical Safety in the Workplace';
    consensusUrl = 'https://www.nfpa.org/codes-and-standards/nfpa-70e-standard-development/70e';
  } else if (cat.includes('hot') || cat.includes('weld') || cat.includes('fire')) {
    consensusPub = 'NFPA';
    consensusCite = 'NFPA 51B – Standard for Fire Prevention During Welding, Cutting, and Other Hot Work';
    consensusUrl = 'https://www.nfpa.org/codes-and-standards/nfpa-51b-standard-development/51b';
  }

  rows.push({
    publisher: consensusPub,
    authorityType: 'Consensus Standard',
    citation: consensusCite,
    requirementGap: `Verify ${title} equipment ratings, boundaries, and edition compliance.`,
    whyApplies: `Governs equipment ratings, safe work boundaries, and PPE specifications for ${hazard?.category || 'site operations'}.`,
    mitigation,
    trainingNeeded: trainingFlag,
    trainingDetails,
    bestPractices,
    hierarchy,
    verificationNeeded: `Verify physical label/rating and ${verNeeded}`,
    limitations: 'Edition scope and numerical rating stamps cannot be read from video/photo pixels.',
    jurisdiction: siteCtx,
    regConfidence: 'Medium',
    url: consensusUrl,
    refAssessment: 'Potential - verify',
    notes: 'Confirm active site edition and equipment markings onsite.',
  });

  // 3. Title 49 / FRA / FTA / DOT or FDA / USDA if applicable
  if (
    stds.some((s) => s.includes('49')) ||
    siteCtx.toLowerCase().includes('rail') ||
    cat.includes('rail') ||
    cat.includes('traffic')
  ) {
    rows.push({
      publisher: 'FRA / DOT',
      authorityType: 'Federal Regulation',
      citation: 'Title 49 CFR Parts 213 / 214 / 229 / 234 & Title 49 USC Ch. 201–213',
      requirementGap: `Verify roadway worker protection, track clearance, and rail yard safety rules for ${title}.`,
      whyApplies: `Rail Yard / Title 49 scope applies to ${siteCtx}.`,
      mitigation,
      trainingNeeded: 'Yes',
      trainingDetails: '49 CFR Part 214 Roadway Worker Protection (RWP) Annual Qualification',
      bestPractices,
      hierarchy,
      verificationNeeded: 'Confirm on-track safety briefing, foul-time clearance, and RWP job briefing.',
      limitations: 'Track authority limits and dispatcher clearance are not visible on camera.',
      jurisdiction: siteCtx,
      regConfidence: 'High',
      url: 'https://www.ecfr.gov/current/title-49',
      refAssessment: 'Applicable',
      notes: 'Rail safety cross-correlation.',
    });
  } else if (foodStds.length > 0 || siteCtx.toLowerCase().includes('food') || siteCtx.toLowerCase().includes('meat')) {
    rows.push({
      publisher: 'FDA / USDA FSIS',
      authorityType: 'Federal Food Safety Code',
      citation: foodStds.join('; ') || '21 CFR Part 117 / 9 CFR Parts 416–417',
      requirementGap: `Sanitation, CCP, and contamination controls for ${title}.`,
      whyApplies: `Food processing / sanitation standards selected for ${siteCtx}.`,
      mitigation,
      trainingNeeded: trainingFlag,
      trainingDetails: 'HACCP / SSOP & GMP Food Safety Hygiene Training',
      bestPractices,
      hierarchy,
      verificationNeeded: 'Verify SSOP sanitation log, CCP temperatures, and allergen/garment controls.',
      limitations: 'Microbial swabs and CCP logs cannot be read visually.',
      jurisdiction: siteCtx,
      regConfidence: 'High',
      url: 'https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-117',
      refAssessment: 'Applicable',
      notes: 'FDA / USDA food safety cross-correlation.',
    });
  }

  return rows;
}

export async function exportGalleryToExcel(
  items: GalleryItem[],
  activeFilterLabel: string = 'All',
  isSingleFile: boolean = false
) {
  if (!items || items.length === 0) {
    return;
  }

  // Ensure every video hazard has a captured frameImageUrl at its exact timestamp
  const preparedItems: GalleryItem[] = await Promise.all(
    items.map(async (item) => {
      const isVid = isVideoGalleryItem(item);
      const hazards = item.analysisData?.detectedHazards;
      if (isVid && hazards && hazards.length > 0 && hazards.some((h) => !h.frameImageUrl)) {
        try {
          const videoBlob = await getVideoBlob(item.id);
          const populatedHazards = await populateHazardFrameImages(hazards, {
            mediaUrl: item.url,
            videoBlob,
            itemId: item.id,
          });
          return {
            ...item,
            analysisData: {
              ...item.analysisData!,
              detectedHazards: populatedHazards,
            },
          };
        } catch (err) {
          console.warn('Could not populate missing video frames for Excel export:', err);
        }
      }
      return item;
    })
  );

  // Flatten items into hazard records; track unique frame image numbers cleanly
  const exportEntries: ExportRowEntry[] = [];
  const imageKeyToNum = new Map<string, number>();
  let nextImageNum = 1;

  for (let itemIdx = 0; itemIdx < preparedItems.length; itemIdx++) {
    const item = preparedItems[itemIdx];
    const isVid = isVideoGalleryItem(item);
    const hazards = item.analysisData?.detectedHazards || [];

    let filename = item.title || `Item_${itemIdx + 1}`;
    if (!filename.match(/\.(png|jpg|jpeg|mov|mp4|webm)$/i)) {
      filename += isVid ? '.mp4' : '.jpg';
    }

    if (hazards.length > 0) {
      hazards.forEach((hazard, hIdx) => {
        const sec =
          hazard.timestampSeconds !== undefined && !isNaN(Number(hazard.timestampSeconds))
            ? Math.max(0, Number(hazard.timestampSeconds))
            : parseTimestampToSeconds(hazard.timestamp, 0);
        const tsLabel = isVid ? hazard.timestamp || formatSecondsToMMSS(sec) : 'Photo Frame';
        const imgSource = isVid
          ? hazard.frameImageUrl || item.thumbnailUrl || item.url
          : hazard.frameImageUrl || item.url || item.thumbnailUrl || '';

        const imgKey = `${item.id}::${tsLabel}::${imgSource}`;
        if (!imageKeyToNum.has(imgKey)) {
          imageKeyToNum.set(imgKey, nextImageNum++);
        }

        exportEntries.push({
          item,
          hazard,
          calloutNum: `C-${hIdx + 1}`,
          imageNum: imageKeyToNum.get(imgKey)!,
          isVideo: isVid,
          timestampLabel: tsLabel,
          timestampSeconds: sec,
          imageSource: imgSource,
          filename,
        });
      });
    } else {
      const tsLabel = isVid ? '00:00 (Overview)' : 'Photo Frame';
      const imgSource = isVid ? item.thumbnailUrl || item.url : item.url || item.thumbnailUrl || '';
      const imgKey = `${item.id}::${tsLabel}::${imgSource}`;
      if (!imageKeyToNum.has(imgKey)) {
        imageKeyToNum.set(imgKey, nextImageNum++);
      }

      exportEntries.push({
        item,
        hazard: null,
        calloutNum: 'C-1',
        imageNum: imageKeyToNum.get(imgKey)!,
        isVideo: isVid,
        timestampLabel: tsLabel,
        timestampSeconds: 0,
        imageSource: imgSource,
        filename,
      });
    }
  }

  const uniqueImageCount = imageKeyToNum.size;
  const primaryItem = preparedItems[0];
  const primaryTitle = isSingleFile && preparedItems.length === 1 ? primaryItem.title : `${activeFilterLabel} Inspection`;
  const durationLabel = primaryItem.analysisData?.mediaDurationSeconds
    ? `${primaryItem.analysisData.mediaDurationSeconds}-second visual review`
    : isVideoGalleryItem(primaryItem)
    ? 'Video frame review'
    : 'Visual photo review';

  const observedCount = exportEntries.filter(
    (e) => e.hazard && normalizeAssessment(e.hazard) === 'Observed concern'
  ).length;
  const potentialCount = exportEntries.length - observedCount;

  // Precompute Other Regulatory Bodies entries and ORB-001..ORB-XXX IDs upfront
  // so Hazard Tracker links and Summary counts remain 100% consistent.
  let globalOrbCounter = 1;
  const entryOrbRows = exportEntries.map((entry) => {
    const authRows = buildAuthorityEntries(entry.hazard, entry.item);
    return authRows.map((auth) => ({
      refId: `ORB-${String(globalOrbCounter++).padStart(3, '0')}`,
      auth,
    }));
  });

  const getRelatedItemsString = (entryIdx: number): string => {
    const entry = exportEntries[entryIdx];
    const selfItemNum = entryIdx + 1;
    const rawIndices = entry.hazard?.relatedItemIndices;
    if (Array.isArray(rawIndices) && rawIndices.length > 0) {
      const valid = rawIndices
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= exportEntries.length && n !== selfItemNum);
      if (valid.length > 0) {
        return Array.from(new Set(valid)).join(', ');
      }
    }
    return exportEntries
      .map((other, oIdx) => (oIdx !== entryIdx && other.imageNum === entry.imageNum ? oIdx + 1 : null))
      .filter((v): v is number => v !== null)
      .join(', ');
  };

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'GoCSPS Safety System';
  workbook.lastModifiedBy = 'GoCSPS Platform';
  workbook.created = new Date();

  // Create exact 8 worksheets in order with exact freeze panes requested
  const trackerWs = workbook.addWorksheet('Hazard Tracker', {
    pageSetup: { paperSize: 9, orientation: 'landscape' },
    views: [{ showGridLines: true, state: 'frozen', xSplit: 5, ySplit: 6 }],
  });
  const photoWs = workbook.addWorksheet('Photo Evidence', {
    pageSetup: { paperSize: 9, orientation: 'landscape' },
    views: [{ showGridLines: true, state: 'frozen', xSplit: 9, ySplit: 4 }],
  });
  const fieldWs = workbook.addWorksheet('Field Verification', {
    pageSetup: { paperSize: 9, orientation: 'landscape' },
    views: [{ showGridLines: true, state: 'frozen', xSplit: 3, ySplit: 6 }],
  });
  const otherRegsWs = workbook.addWorksheet('Other Regulatory Bodies', {
    pageSetup: { paperSize: 9, orientation: 'landscape' },
    views: [{ showGridLines: true, state: 'frozen', xSplit: 5, ySplit: 6 }],
  });
  const contextWs = workbook.addWorksheet('Analysis Context', {
    pageSetup: { paperSize: 9, orientation: 'landscape' },
    views: [{ showGridLines: true, state: 'frozen', ySplit: 4 }],
  });
  const summaryWs = workbook.addWorksheet('Summary', {
    pageSetup: { paperSize: 9, orientation: 'landscape' },
    views: [{ showGridLines: true, state: 'frozen', ySplit: 9 }],
  });
  const draftWs = workbook.addWorksheet('Draft Observations', {
    pageSetup: { paperSize: 9, orientation: 'landscape' },
    views: [{ showGridLines: true, state: 'frozen', xSplit: 5, ySplit: 6 }],
  });
  const readMeWs = workbook.addWorksheet('Read Me', {
    pageSetup: { paperSize: 9, orientation: 'portrait' },
    views: [{ showGridLines: true, state: 'frozen', ySplit: 5 }],
  });

  // Pre-compute row mappings between Hazard Tracker, Photo Evidence, Field Verification, Other Regulatory Bodies
  // Photo Evidence uses 19-row blocks per entry so left image (A:I) & right finding detail blocks (J:Q) align cleanly!
  const PHOTO_BLOCK_HEIGHT = 18;
  const getPhotoBlockStartRow = (entryIdx: number) => 7 + entryIdx * (PHOTO_BLOCK_HEIGHT + 1);

  // ============================================================================
  // TAB 1: Hazard Tracker (Frozen before Hazard / Observation -> xSplit: 5, ySplit: 6)
  // ============================================================================
  trackerWs.mergeCells('A1:AJ1');
  const tTitle = trackerWs.getCell('A1');
  tTitle.value = `HAZARD ANALYSIS | ${primaryTitle}`;
  tTitle.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  tTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2744' } };
  tTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  trackerWs.getRow(1).height = 34;

  trackerWs.mergeCells('A2:AJ2');
  const tSub = trackerWs.getCell('A2');
  tSub.value = `GoCSPS Universal | ${primaryTitle} | ${durationLabel} | ${exportEntries.length} records`;
  tSub.font = { name: 'Calibri', size: 11, color: { argb: 'FF334155' } };
  tSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDF2F7' } };
  tSub.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  trackerWs.getRow(2).height = 22;

  styleNavRow(trackerWs, 'Hazard Tracker', 36);

  trackerWs.mergeCells('A4:AJ4');
  const tScope = trackerWs.getCell('A4');
  tScope.value =
    primaryItem.analysisData?.analysisScopeNote ||
    `${exportEntries.length} records: ${observedCount} observed conditions and ${potentialCount} potential/control checks. Multiple callouts share real frames. Electrical safe state, PPE rating and dimensions are not inferred. OSHA first; EM 385-1-1 cross-correlated.`;
  tScope.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF334155' } };
  tScope.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  tScope.alignment = { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true };
  trackerWs.getRow(4).height = 24;

  // Row 5: Exact 7 Group Headers
  const trackerGroups = [
    { start: 1, end: 6, label: '01  EVIDENCE & OBSERVATION' },
    { start: 7, end: 9, label: '02  REGULATORY BASIS' },
    { start: 10, end: 14, label: '03  MITIGATION & TRAINING' },
    { start: 15, end: 16, label: '04  TRACKING' },
    { start: 17, end: 21, label: '05  ASSESSMENT & CONFIDENCE' },
    { start: 22, end: 29, label: '06  ONSITE VERIFICATION' },
    { start: 30, end: 36, label: '07  DISPOSITION & SOURCES' },
  ];

  const tGroupRow = trackerWs.getRow(5);
  tGroupRow.height = 24;
  trackerGroups.forEach((grp) => {
    trackerWs.mergeCells(5, grp.start, 5, grp.end);
    for (let c = grp.start; c <= grp.end; c++) {
      const cell = tGroupRow.getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E5B88' } };
      cell.border = {
        right: { style: 'thin', color: { argb: 'FFFFFFFF' } },
      };
    }
    const lead = tGroupRow.getCell(grp.start);
    lead.value = grp.label;
    lead.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    lead.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  });

  // Row 6: Exact 36 Column Headers
  const trackerHeaders = [
    'Item #',
    'Image #',
    'Image Filename',
    'Callout #',
    'Timestamp',
    'Hazard / Observation',
    'Applicable OSHA (1910/1926)',
    "OSHA Citation(s) / What's Missing",
    'Other Authorities / Reference Links',
    'Suggested Mitigation',
    'Training Needed (Yes/No)',
    'Training / Qualification Details',
    'Best Practices (Mitigator Assist)',
    'Hierarchy of Controls',
    'Category',
    'Status',
    'Assessment',
    'Visual Confidence',
    'Regulatory Confidence',
    'Human Review Required',
    'Verify Onsite',
    'Verification Needed',
    'How to Verify / Decision Criteria',
    'Interim Controls',
    'Evidence Limitations',
    'Verification Due',
    'Verification Result',
    'Reviewed By',
    'Review Date',
    'Disposition',
    'Disposition / Reason',
    'Related Item #',
    'Date Resolved',
    'Closure Evidence',
    'OSHA Source URLs',
    'Notes / Comments',
  ];

  const tHeaderRow = trackerWs.getRow(6);
  tHeaderRow.height = 34;
  trackerHeaders.forEach((hdr, i) => {
    const cell = tHeaderRow.getCell(i + 1);
    cell.value = hdr;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F2744' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDE6F5' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF94A3B8' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF0F2744' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });
  trackerWs.autoFilter = 'A6:AJ6';

  const lastTrackerRow = 6 + Math.max(1, exportEntries.length);

  exportEntries.forEach((entry, idx) => {
    const rowNum = 7 + idx;
    const photoStartRow = getPhotoBlockStartRow(idx);
    const itemNum = idx + 1;
    const { item, hazard } = entry;

    const orbList = entryOrbRows[idx] || [];
    const otherAuthSummary =
      orbList.map((o) => `${o.refId}: ${o.auth.citation}`).join(' | ') ||
      hazard?.otherAuthorities ||
      '';
    const oshaRef = hazard?.oshaReference || (hazard ? '29 CFR 1910 / 1926 General Duty Clause' : 'N/A – Compliant');
    const oshaMissing = hazard
      ? hazard.oshaMissingDetails || `${oshaRef} – ${hazard.description || hazard.title}`
      : 'No non-compliance identified in visual frame.';
    const mitigation = hazard
      ? (hazard.correctiveAction || 'Verify safe conditions onsite with qualified HSE professional.')
      : (item.analysisData?.recommendedProtocol || 'Continue standard pre-task inspection and verify conditions onsite with HSE.');
    const trainingFlag = resolveTrainingFlag(hazard, mitigation);
    const trainingDetails =
      hazard?.trainingDetails ||
      (trainingFlag === 'Yes'
        ? `Task-specific ${hazard?.category || 'Safety'} hazard recognition & regulatory qualification`
        : trainingFlag === 'To verify'
        ? `Verify worker ${hazard?.category || 'safety'} qualification & job briefing records onsite`
        : 'Standard site orientation');
    const bestPractices =
      hazard?.bestPractices ||
      item.analysisData?.positiveObservations?.join('; ') ||
      'Pre-job briefing (JSA), supervisor verification, and stop-work authority.';
    const hierarchy = deriveHierarchy(hazard, item);
    const category = normalizeCategory(hazard?.category || item.tags?.[0], hazard?.title);
    const status = hazard ? 'Open' : 'Resolved';
    const assessment = normalizeAssessment(hazard);
    const visualConf = hazard?.visualConfidence || (hazard ? 'High' : 'Medium');
    const regConf = hazard?.regulatoryConfidence || (assessment === 'Potential - verify onsite' ? 'Medium' : 'High');
    const humanReview = hazard ? (hazard.humanReviewRequired ?? true ? 'Yes' : 'No') : 'Yes';
    const verifyOnsite = hazard ? (hazard.verifyOnsite ?? true ? 'Yes' : 'No') : 'Yes';
    const verNeeded =
      hazard?.verificationNeeded ||
      (hazard ? `Physically inspect ${hazard.locationInMedia || 'work area'} to confirm ${hazard.title} controls.` : 'Verify onsite with HSE professional.');
    const verCriteria =
      hazard?.verificationCriteria ||
      (hazard ? `Confirm ${mitigation} is fully implemented and meets ${oshaRef}.` : 'Confirmed clean/safe by qualified HSE representative.');
    const interimControls =
      hazard?.interimControls ||
      (hazard?.severity === 'CRITICAL' ? 'Pause task in immediate zone until hazard is controlled.' : 'Maintain perimeter awareness and supervisor oversight.');
    const evidenceLimits =
      hazard?.evidenceLimitations ||
      'Visual media only; electrical de-energized state, PPE certification/rating, and exact clearances cannot be confirmed from pixels.';
    const oshaUrl = hazard?.oshaSourceUrl || inferOshaSourceUrl(oshaRef);
    const obsText = hazard
      ? `[${hazard.severity}] ${hazard.title}${hazard.description ? ` — ${hazard.description}` : ''}`
      : item.analysisData?.summary || 'No safety hazards detected. Please verify conditions with a qualified HSE professional.';
    const { disposition, reason: dispositionReason } = resolveDisposition(hazard);
    const relatedItemsStr = getRelatedItemsString(idx);

    const rowValues: any[] = [
      itemNum,
      entry.imageNum,
      entry.filename,
      entry.calloutNum,
      entry.timestampLabel,
      obsText,
      oshaRef,
      oshaMissing,
      otherAuthSummary,
      mitigation,
      trainingFlag,
      trainingDetails,
      bestPractices,
      hierarchy,
      category,
      status,
      assessment,
      visualConf,
      regConf,
      humanReview,
      verifyOnsite,
      verNeeded,
      verCriteria,
      interimControls,
      evidenceLimits,
      'Before Next Shift',
      'Pending',
      '',
      '',
      disposition,
      dispositionReason,
      relatedItemsStr,
      '',
      '',
      oshaUrl,
      hazard?.notes || (hazard?.locationInMedia ? `Location in media: ${hazard.locationInMedia}` : ''),
    ];

    const row = trackerWs.getRow(rowNum);
    row.values = rowValues;

    const bg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    for (let c = 1; c <= 36; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      const centeredCols = [1, 2, 4, 5, 11, 16, 17, 18, 19, 20, 21, 26, 27, 29, 30, 32, 33];
      cell.alignment = {
        vertical: 'top',
        horizontal: centeredCols.includes(c) ? 'center' : 'left',
        wrapText: true,
      };
    }

    const statusCell = row.getCell(16);
    if (status === 'Open') {
      statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      statusCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF991B1B' } };
    } else {
      statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
      statusCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF065F46' } };
    }

    // Clickable Timestamp hyperlink -> Photo Evidence block!
    const tsCell = row.getCell(5);
    tsCell.value = {
      formula: `HYPERLINK("#'Photo Evidence'!J${photoStartRow}", "${entry.timestampLabel.replace(/"/g, '""')}")`,
      result: entry.timestampLabel,
    };
    tsCell.font = { name: 'Calibri', size: 10.5, bold: true, underline: true, color: { argb: 'FF1D4ED8' } };

    // Clickable OSHA Source URL
    const urlCell = row.getCell(35);
    urlCell.value = {
      formula: `HYPERLINK("${oshaUrl.replace(/"/g, '""')}", "${oshaUrl.replace(/"/g, '""')}")`,
      result: oshaUrl,
    };
    urlCell.font = { name: 'Calibri', size: 9.5, underline: true, color: { argb: 'FF1D4ED8' } };

    const estLines = Math.max(
      2,
      Math.ceil(obsText.length / 40),
      Math.ceil(mitigation.length / 38),
      Math.ceil(oshaMissing.length / 36)
    );
    row.height = Math.max(36, estLines * 15);
  });

  [
    8, 9, 22, 10, 14, 42, 26, 36, 34, 40, 14, 30, 32, 24, 22, 12, 22, 16, 18, 16,
    13, 34, 36, 30, 34, 16, 16, 16, 14, 18, 30, 13, 14, 24, 36, 30,
  ].forEach((w, i) => {
    trackerWs.getColumn(i + 1).width = w;
  });

  // ============================================================================
  // TAB 2: Photo Evidence (Matches Photo_Evidence_bc203ee1.jpeg two-pane layout!)
  // ============================================================================
  photoWs.mergeCells('A1:Q1');
  const pTitle = photoWs.getCell('A1');
  pTitle.value = 'PHOTO EVIDENCE | Shared image & finding detail';
  pTitle.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  pTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2744' } };
  pTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  photoWs.getRow(1).height = 34;

  photoWs.mergeCells('A2:Q2');
  const pSub = photoWs.getCell('A2');
  pSub.value = `GoCSPS Universal | ${primaryTitle} | ${durationLabel} | ${exportEntries.length} records`;
  pSub.font = { name: 'Calibri', size: 11, color: { argb: 'FF334155' } };
  pSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDF2F7' } };
  pSub.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  photoWs.getRow(2).height = 22;

  styleNavRow(photoWs, 'Photo Evidence', 17);

  photoWs.mergeCells('A4:Q4');
  photoWs.getCell('A4').value = 'Left frozen pane (A:I) displays the large captured image at each timestamp; right pane (J:Q) displays finding confidence, citations, mitigation, and verification details.';
  photoWs.getCell('A4').font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } };
  photoWs.getCell('A4').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F8FC' } };
  photoWs.getRow(4).height = 20;

  // Row 5 subtle index strip matching screenshot (cols A:H left, col I blank white gutter, cols J:Q right)
  const pRow5 = photoWs.getRow(5);
  pRow5.height = 18;
  for (let c = 1; c <= 17; c++) {
    if (c === 9) continue;
    pRow5.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c <= 8 ? 'FFDDE6F5' : 'FFEDF2F7' } };
  }
  photoWs.mergeCells('A5:H5');
  pRow5.getCell(1).value = 'SHARED IMAGE / TIMESTAMPED FRAME STAGE';
  pRow5.getCell(1).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F2744' } };
  photoWs.mergeCells('J5:Q5');
  pRow5.getCell(10).value = 'FINDING & CALLOUT DETAIL BLOCKS';
  pRow5.getCell(10).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F2744' } };

  for (let idx = 0; idx < exportEntries.length; idx++) {
    const entry = exportEntries[idx];
    const { item, hazard } = entry;
    const startR = getPhotoBlockStartRow(idx); // e.g., 7, 26, 45...
    const trackerRowNum = 7 + idx;

    // Set explicit row heights for the 18-row visual block
    for (let offset = 0; offset < PHOTO_BLOCK_HEIGHT; offset++) {
      const r = photoWs.getRow(startR + offset);
      if (offset === 0 || offset === 4 || offset === 12) {
        r.height = 24; // #1E5B88 dark teal section headers
      } else {
        r.height = 22;
      }
      for (let c = 1; c <= 17; c++) {
        if (c === 9) continue; // Keep Column I as crisp white spacer gutter
        r.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F8FC' } };
      }
    }

    // Left Image Header Bar (A..H, leaving Col I as white gutter)
    photoWs.mergeCells(startR, 1, startR, 8);
    for (let c = 1; c <= 8; c++) {
      photoWs.getCell(startR, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E5B88' } };
    }
    const leftHdr = photoWs.getCell(startR, 1);
    leftHdr.value = `IMAGE #${entry.imageNum}  |  ${entry.timestampLabel}  |  ${entry.filename}`;
    leftHdr.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    leftHdr.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    // Left Image Display Box (Rows startR+1 .. startR+17, Cols A..H)
    photoWs.mergeCells(startR + 1, 1, startR + PHOTO_BLOCK_HEIGHT - 1, 8);
    const imgBoxCell = photoWs.getCell(startR + 1, 1);
    imgBoxCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    imgBoxCell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };

    // Embed HUGE image inside A(startR+1):H(startR+17) (~610 x 355 px area)
    if (entry.imageSource) {
      const imgData = await getImageBase64(entry.imageSource);
      if (imgData) {
        try {
          const maxBoxW = 610;
          const maxBoxH = 355;
          const aspect = imgData.width / Math.max(1, imgData.height);
          let drawW = maxBoxW;
          let drawH = Math.round(drawW / aspect);
          if (drawH > maxBoxH) {
            drawH = maxBoxH;
            drawW = Math.round(drawH * aspect);
          }
          const imageId = workbook.addImage({
            base64: imgData.base64,
            extension: imgData.extension,
          });
          photoWs.addImage(imageId, {
            tl: { col: 0.15, row: startR + 0.2 },
            ext: { width: drawW, height: drawH },
          });
        } catch (err) {
          console.warn('Photo Evidence embed error:', err);
        }
      }
    }

    // Right Detail Block 1 Header (startR, Cols J..Q)
    photoWs.mergeCells(startR, 10, startR, 17);
    for (let c = 10; c <= 17; c++) {
      photoWs.getCell(startR, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E5B88' } };
    }
    const rightHdr1 = photoWs.getCell(startR, 10);
    rightHdr1.value = `ITEM #${idx + 1} (${entry.calloutNum})  |  TIMESTAMP: ${entry.timestampLabel}  |  ${hazard ? hazard.severity : 'COMPLIANT'}`;
    rightHdr1.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    rightHdr1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    const detailLines1: [string, string][] = [
      ['Hazard / Observation', hazard ? `${hazard.title} — ${hazard.description}` : item.analysisData?.summary || 'No hazards detected.'],
      ['Assessment & Confidence', `${normalizeAssessment(hazard)} | Visual: ${hazard?.visualConfidence || 'High'} | Regulatory: ${hazard?.regulatoryConfidence || 'High'}`],
      ['Jump to Tracker', `Return to Item #${idx + 1} in Hazard Tracker`],
    ];

    detailLines1.forEach(([lbl, val], lIdx) => {
      const r = startR + 1 + lIdx;
      photoWs.mergeCells(r, 10, r, 11);
      photoWs.mergeCells(r, 12, r, 17);
      photoWs.getCell(r, 10).value = lbl;
      photoWs.getCell(r, 10).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F2744' } };
      photoWs.getCell(r, 10).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDF2F7' } };
      if (lIdx === 2) {
        photoWs.getCell(r, 12).value = {
          formula: `HYPERLINK("#'Hazard Tracker'!E${trackerRowNum}", "${val}")`,
          result: val,
        };
        photoWs.getCell(r, 12).font = { name: 'Calibri', size: 9.5, bold: true, underline: true, color: { argb: 'FF1D4ED8' } };
      } else {
        photoWs.getCell(r, 12).value = val;
        photoWs.getCell(r, 12).font = { name: 'Calibri', size: 9.5, color: { argb: 'FF0F172A' } };
      }
      photoWs.getCell(r, 12).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
      photoWs.getRow(r).height = lIdx === 0 ? 36 : 22;
    });

    // Right Detail Block 2 Header (startR + 4, Cols J..Q)
    const rHdr2 = startR + 4;
    photoWs.mergeCells(rHdr2, 10, rHdr2, 17);
    for (let c = 10; c <= 17; c++) {
      photoWs.getCell(rHdr2, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E5B88' } };
    }
    photoWs.getCell(rHdr2, 10).value = 'REGULATORY BASIS, MITIGATION & TRAINING';
    photoWs.getCell(rHdr2, 10).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    photoWs.getCell(rHdr2, 10).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    const orbList = entryOrbRows[idx] || [];
    const detailLines2: [string, string][] = [
      ['OSHA Reference', hazard?.oshaReference || '29 CFR 1910 / 1926 General Duty Clause'],
      ["Citation / What's Missing", hazard?.oshaMissingDetails || hazard?.description || 'Verify compliance onsite.'],
      ['Other Authorities', orbList.map((o) => `${o.refId}: ${o.auth.citation}`).join(' | ') || hazard?.otherAuthorities || 'None'],
      ['Suggested Mitigation', hazard?.correctiveAction || 'Verify safe conditions onsite with qualified HSE professional.'],
      ['Training & Best Practices', `${hazard?.trainingDetails || 'Task safety briefing'} | ${hazard?.bestPractices || 'JSA & stop-work authority'}`],
      ['Hierarchy / Category', `${deriveHierarchy(hazard, item)} | ${normalizeCategory(hazard?.category, hazard?.title)}`],
      ['Location in Frame', hazard?.locationInMedia || 'Full frame'],
    ];

    detailLines2.forEach(([lbl, val], lIdx) => {
      const r = rHdr2 + 1 + lIdx;
      photoWs.mergeCells(r, 10, r, 11);
      photoWs.mergeCells(r, 12, r, 17);
      photoWs.getCell(r, 10).value = lbl;
      photoWs.getCell(r, 10).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F2744' } };
      photoWs.getCell(r, 10).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDF2F7' } };
      photoWs.getCell(r, 12).value = val;
      photoWs.getCell(r, 12).font = { name: 'Calibri', size: 9.5, color: { argb: 'FF0F172A' } };
      photoWs.getCell(r, 12).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
      photoWs.getRow(r).height = Math.max(22, Math.ceil(val.length / 75) * 14);
    });

    // Right Detail Block 3 Header (startR + 12, Cols J..Q)
    const rHdr3 = startR + 12;
    photoWs.mergeCells(rHdr3, 10, rHdr3, 17);
    for (let c = 10; c <= 17; c++) {
      photoWs.getCell(rHdr3, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E5B88' } };
    }
    photoWs.getCell(rHdr3, 10).value = 'ONSITE VERIFICATION & EVIDENCE LIMITATIONS';
    photoWs.getCell(rHdr3, 10).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    photoWs.getCell(rHdr3, 10).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    const detailLines3: [string, string][] = [
      ['Verification Needed', hazard?.verificationNeeded || 'Physically verify hazard controls onsite.'],
      ['Decision Criteria', hazard?.verificationCriteria || 'Confirm mitigation satisfies applicable standard.'],
      ['Interim Controls', hazard?.interimControls || 'Maintain perimeter awareness and supervisor oversight.'],
      ['Evidence Limitations', hazard?.evidenceLimitations || 'Electrical safe state, PPE ratings & dimensions are not inferred visually.'],
      ['Source / Reference', entry.imageSource || item.url || 'Internal Media Store'],
    ];

    detailLines3.forEach(([lbl, val], lIdx) => {
      const r = rHdr3 + 1 + lIdx;
      const safeVal = String(val || '');
      photoWs.mergeCells(r, 10, r, 11);
      photoWs.mergeCells(r, 12, r, 17);
      photoWs.getCell(r, 10).value = lbl;
      photoWs.getCell(r, 10).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F2744' } };
      photoWs.getCell(r, 10).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDF2F7' } };
      photoWs.getCell(r, 12).value = safeVal;
      photoWs.getCell(r, 12).font = { name: 'Calibri', size: 9.5, color: { argb: 'FF0F172A' } };
      photoWs.getCell(r, 12).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
      photoWs.getRow(r).height = Math.max(22, Math.ceil(safeVal.length / 75) * 14);
    });
  }

  // Column widths for Photo Evidence (A..I wide enough for ~680px image, J..Q for crisp finding details)
  [11, 11, 11, 11, 11, 11, 11, 11, 4, 14, 14, 16, 16, 16, 16, 16, 16].forEach((w, i) => {
    photoWs.getColumn(i + 1).width = w;
  });

  // ============================================================================
  // TAB 3: Field Verification (Exact 17 cols from prompt + Field_Verification_Image_1/2/3)
  // Freeze anything before & including Image # / Callout # (xSplit: 3, ySplit: 6)
  // ============================================================================
  fieldWs.mergeCells('A1:Q1');
  const fTitle = fieldWs.getCell('A1');
  fTitle.value = 'FIELD VERIFICATION | Action queue';
  fTitle.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  fTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2744' } };
  fTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  fieldWs.getRow(1).height = 34;

  fieldWs.mergeCells('A2:Q2');
  const fSub = fieldWs.getCell('A2');
  fSub.value = `GoCSPS Universal | ${primaryTitle} | ${durationLabel} | ${exportEntries.length} records`;
  fSub.font = { name: 'Calibri', size: 11, color: { argb: 'FF334155' } };
  fSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDF2F7' } };
  fSub.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  fieldWs.getRow(2).height = 22;

  styleNavRow(fieldWs, 'Field Verification', 17);

  fieldWs.mergeCells('A4:Q4');
  const fNote = fieldWs.getCell('A4');
  fNote.value = `${exportEntries.length} actionable checks for ${exportEntries.length} finding records. No findings are assigned to named persons. Verify before relevant exposure/release; record results and review. A completed check does not itself close corrective action.`;
  fNote.font = { name: 'Calibri', size: 10, color: { argb: 'FF334155' } };
  fNote.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
  fNote.alignment = { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true };
  fieldWs.getRow(4).height = 28;

  // Row 5: Exact 4 Section Group Headers
  const fieldGroups = [
    { start: 1, end: 3, label: '01 TRACEABILITY' },
    { start: 4, end: 8, label: '02 WHAT TO CHECK & HOW' },
    { start: 9, end: 13, label: '03 RESULTS & REVIEW' },
    { start: 14, end: 17, label: '04 DECISION & RETURN LINK' },
  ];
  const fGroupRow = fieldWs.getRow(5);
  fGroupRow.height = 24;
  fieldGroups.forEach((grp) => {
    fieldWs.mergeCells(5, grp.start, 5, grp.end);
    for (let c = grp.start; c <= grp.end; c++) {
      fGroupRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E5B88' } };
      fGroupRow.getCell(c).border = { right: { style: 'thin', color: { argb: 'FFFFFFFF' } } };
    }
    const lead = fGroupRow.getCell(grp.start);
    lead.value = grp.label;
    lead.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    lead.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  });

  // Row 6: Exact 17 Column Headers from prompt
  const fieldHeaders = [
    'Task ID',
    'Item #',
    'Image # / Callout #',
    'Photo Evidence',
    'Observation',
    'Verification Needed',
    'How to Verify / Decision Criteria',
    'Interim Controls',
    'Due Date',
    'Task State',
    'Verification Result / Evidence',
    'Reviewed By',
    'Review Date',
    'Disposition',
    'Disposition / Reason',
    'Related Item #',
    'Tracker Record',
  ];

  const fHeaderRow = fieldWs.getRow(6);
  fHeaderRow.height = 34;
  fieldHeaders.forEach((hdr, i) => {
    const cell = fHeaderRow.getCell(i + 1);
    cell.value = hdr;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F2744' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDE6F5' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF94A3B8' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF0F2744' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });
  fieldWs.autoFilter = 'A6:Q6';

  const lastFieldRow = 6 + Math.max(1, exportEntries.length);

  exportEntries.forEach((entry, idx) => {
    const rowNum = 7 + idx;
    const photoStartRow = getPhotoBlockStartRow(idx);
    const trackerRowNum = 7 + idx;
    const { hazard } = entry;

    const taskId = `FV-${String(idx + 1).padStart(3, '0')}`;
    const imgCallout = `Img ${entry.imageNum} / ${entry.calloutNum}`;
    const photoLinkLabel = `Image #${entry.imageNum} @ ${entry.timestampLabel}`;
    const obs = hazard
      ? `[${hazard.severity}] ${hazard.title}${hazard.description ? ` — ${hazard.description}` : ''}`
      : 'Clean Visual Inspection – Confirm Site Conditions';
    const verNeeded =
      hazard?.verificationNeeded ||
      (hazard ? `Inspect ${hazard.locationInMedia || 'area'} for ${hazard.title}.` : 'Confirm clean conditions with qualified HSE professional.');
    const verCriteria =
      hazard?.verificationCriteria ||
      (hazard ? `Verify "${hazard.correctiveAction}" is complete and compliant.` : 'Supervisor sign-off confirming zero active hazards.');
    const interim =
      hazard?.interimControls ||
      (hazard?.severity === 'CRITICAL' ? 'Stop work / isolate zone until corrected.' : 'Monitor work zone and enforce PPE.');
    const relatedItems = getRelatedItemsString(idx);
    const { disposition, reason: dispositionReason } = resolveDisposition(hazard);

    const rowValues: any[] = [
      taskId,
      idx + 1,
      imgCallout,
      photoLinkLabel,
      obs,
      verNeeded,
      verCriteria,
      interim,
      'Before Next Shift',
      'Pending',
      '',
      '',
      '',
      disposition,
      dispositionReason,
      relatedItems,
      `Item ${idx + 1}`,
    ];

    const row = fieldWs.getRow(rowNum);
    row.values = rowValues;

    const bg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    for (let c = 1; c <= 17; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      cell.alignment = {
        vertical: 'top',
        horizontal: [1, 2, 3, 9, 10, 13, 14, 16, 17].includes(c) ? 'center' : 'left',
        wrapText: true,
      };
    }

    // Hyperlink Photo Evidence -> Photo Evidence block
    row.getCell(4).value = {
      formula: `HYPERLINK("#'Photo Evidence'!J${photoStartRow}", "${photoLinkLabel.replace(/"/g, '""')}")`,
      result: photoLinkLabel,
    };
    row.getCell(4).font = { name: 'Calibri', size: 10, bold: true, underline: true, color: { argb: 'FF1D4ED8' } };

    // Hyperlink Tracker Record -> Hazard Tracker row
    row.getCell(17).value = {
      formula: `HYPERLINK("#'Hazard Tracker'!A${trackerRowNum}", "Item ${idx + 1}")`,
      result: `Item ${idx + 1}`,
    };
    row.getCell(17).font = { name: 'Calibri', size: 10, bold: true, underline: true, color: { argb: 'FF1D4ED8' } };

    row.height = Math.max(42, Math.ceil(Math.max(obs.length, verNeeded.length, verCriteria.length) / 36) * 15);
  });

  [11, 8, 18, 22, 34, 34, 36, 30, 16, 14, 32, 16, 14, 18, 38, 14, 15].forEach((w, i) => {
    fieldWs.getColumn(i + 1).width = w;
  });

  // ============================================================================
  // TAB 4: Other Regulatory Bodies (Exact 24 cols; frozen before & including Authority Type -> xSplit: 5, ySplit: 6)
  // ============================================================================
  otherRegsWs.mergeCells('A1:X1');
  const rTitle = otherRegsWs.getCell('A1');
  rTitle.value = `OTHER REGULATORY BODIES | Cross-correlated authorities & citations`;
  rTitle.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  rTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2744' } };
  rTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  otherRegsWs.getRow(1).height = 34;

  otherRegsWs.mergeCells('A2:X2');
  const rSub = otherRegsWs.getCell('A2');
  rSub.value = `GoCSPS Universal | ${primaryTitle} | ${durationLabel} | Authority references mapped to findings`;
  rSub.font = { name: 'Calibri', size: 11, color: { argb: 'FF334155' } };
  rSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDF2F7' } };
  rSub.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  otherRegsWs.getRow(2).height = 22;

  styleNavRow(otherRegsWs, 'Other Regulatory Bodies', 24);

  otherRegsWs.mergeCells('A4:X4');
  otherRegsWs.getCell('A4').value = 'References below are cross-correlated non-OSHA authorities (EM 385-1-1, NFPA, ANSI/ISEA, FRA/Title 49, FDA/USDA). References support findings; they are not standalone violation counts.';
  otherRegsWs.getCell('A4').font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF334155' } };
  otherRegsWs.getRow(4).height = 22;

  const orbGroups = [
    { start: 1, end: 5, label: '01 AUTHORITY & TRACEABILITY' },
    { start: 6, end: 8, label: '02 CITATION & APPLICABILITY' },
    { start: 9, end: 13, label: '03 MITIGATION & CONTROLS' },
    { start: 14, end: 19, label: '04 VERIFICATION & SOURCES' },
    { start: 20, end: 24, label: '05 ASSESSMENT & RETURN LINKS' },
  ];
  const rGroupRow = otherRegsWs.getRow(5);
  rGroupRow.height = 24;
  orbGroups.forEach((grp) => {
    otherRegsWs.mergeCells(5, grp.start, 5, grp.end);
    for (let c = grp.start; c <= grp.end; c++) {
      rGroupRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E5B88' } };
      rGroupRow.getCell(c).border = { right: { style: 'thin', color: { argb: 'FFFFFFFF' } } };
    }
    const lead = rGroupRow.getCell(grp.start);
    lead.value = grp.label;
    lead.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    lead.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  });

  const otherHeaders = [
    'Reference ID',
    'Linked Item #',
    'Linked Image #',
    'Regulatory Body / Publisher',
    'Authority Type',
    'Exact Citation / Edition',
    "Requirement / What's Missing",
    'Why It Applies',
    'Suggested Mitigation',
    'Training Needed (Yes/No)',
    'Training / Qualification Details',
    'Best Practices / Additional Controls',
    'Hierarchy of Controls',
    'Verification Needed',
    'Applicability Conditions / Limitations',
    'Jurisdiction / Work Type',
    'Regulatory Confidence',
    'Source URL(s)',
    'Source Checked Date',
    'Main Mitigation #',
    'Reference Assessment',
    'Tracker Record',
    'Photo Evidence',
    'Notes / Comments',
  ];

  const rHeaderRow = otherRegsWs.getRow(6);
  rHeaderRow.height = 34;
  otherHeaders.forEach((hdr, i) => {
    const cell = rHeaderRow.getCell(i + 1);
    cell.value = hdr;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F2744' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDE6F5' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF94A3B8' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF0F2744' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });
  otherRegsWs.autoFilter = 'A6:X6';

  let orbRowCursor = 7;
  const checkedDateStr = formatDate(new Date().toISOString());

  exportEntries.forEach((entry, idx) => {
    const trackerRowNum = 7 + idx;
    const photoStartRow = getPhotoBlockStartRow(idx);
    const orbRows = entryOrbRows[idx] || [];

    orbRows.forEach(({ refId, auth }) => {
      const rowNum = orbRowCursor++;
      const photoLinkLabel = `Image #${entry.imageNum} @ ${entry.timestampLabel}`;

      const rowValues: any[] = [
        refId,
        idx + 1,
        entry.imageNum,
        auth.publisher,
        auth.authorityType,
        auth.citation,
        auth.requirementGap,
        auth.whyApplies,
        auth.mitigation,
        auth.trainingNeeded,
        auth.trainingDetails,
        auth.bestPractices,
        auth.hierarchy,
        auth.verificationNeeded,
        auth.limitations,
        auth.jurisdiction,
        auth.regConfidence,
        auth.url,
        checkedDateStr,
        `M-${idx + 1}`,
        auth.refAssessment,
        `Item ${idx + 1}`,
        photoLinkLabel,
        auth.notes,
      ];

      const row = otherRegsWs.getRow(rowNum);
      row.values = rowValues;

      const bg = rowNum % 2 === 1 ? 'FFFFFFFF' : 'FFF8FAFC';
      for (let c = 1; c <= 24; c++) {
        const cell = row.getCell(c);
        cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        };
        const centeredCols = [1, 2, 3, 10, 17, 19, 20, 21, 22, 23];
        cell.alignment = {
          vertical: 'top',
          horizontal: centeredCols.includes(c) ? 'center' : 'left',
          wrapText: true,
        };
      }

      row.getCell(18).value = {
        formula: `HYPERLINK("${auth.url.replace(/"/g, '""')}", "${auth.url.replace(/"/g, '""')}")`,
        result: auth.url,
      };
      row.getCell(18).font = { name: 'Calibri', size: 9.5, underline: true, color: { argb: 'FF1D4ED8' } };

      row.getCell(22).value = {
        formula: `HYPERLINK("#'Hazard Tracker'!A${trackerRowNum}", "Item ${idx + 1}")`,
        result: `Item ${idx + 1}`,
      };
      row.getCell(22).font = { name: 'Calibri', size: 10, bold: true, underline: true, color: { argb: 'FF1D4ED8' } };

      row.getCell(23).value = {
        formula: `HYPERLINK("#'Photo Evidence'!J${photoStartRow}", "${photoLinkLabel.replace(/"/g, '""')}")`,
        result: photoLinkLabel,
      };
      row.getCell(23).font = { name: 'Calibri', size: 10, bold: true, underline: true, color: { argb: 'FF1D4ED8' } };

      row.height = Math.max(36, Math.ceil(Math.max(auth.requirementGap.length, auth.mitigation.length) / 36) * 15);
    });
  });

  const lastOrbRow = Math.max(7, orbRowCursor - 1);

  [
    12, 12, 12, 22, 22, 34, 36, 30, 36, 14, 30, 32, 24, 32, 34, 24, 16, 36, 16, 14, 18, 14, 20, 28,
  ].forEach((w, i) => {
    otherRegsWs.getColumn(i + 1).width = w;
  });

  // ============================================================================
  // TAB 5: Analysis Context (AI-populated inspection metadata, PPE & boundaries)
  // ============================================================================
  contextWs.mergeCells('A1:H1');
  const cTitle = contextWs.getCell('A1');
  cTitle.value = `ANALYSIS CONTEXT | ${primaryTitle}`;
  cTitle.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  cTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2744' } };
  cTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  contextWs.getRow(1).height = 34;

  contextWs.mergeCells('A2:H2');
  const cSub = contextWs.getCell('A2');
  cSub.value = `GoCSPS Universal | Work Environment, Selected Standards, PPE Matrix & Visual Evidence Boundaries`;
  cSub.font = { name: 'Calibri', size: 11, color: { argb: 'FF334155' } };
  cSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDF2F7' } };
  cSub.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  contextWs.getRow(2).height = 22;

  styleNavRow(contextWs, 'Analysis Context', 8);

  const selectedStds =
    primaryItem.analysisData?.selectedStandards?.join(', ') ||
    '29 CFR 1910 General Industry, 29 CFR 1926 Construction';
  const selectedFood =
    primaryItem.analysisData?.selectedFoodStandards?.length
      ? primaryItem.analysisData.selectedFoodStandards.join(', ')
      : 'None selected';
  const siteCtx =
    primaryItem.analysisData?.siteContext ||
    primaryItem.tags?.filter((t) => !['AI Safety Export', 'Video Stream', 'Photo Inspection'].includes(t)).join(', ') ||
    'General Industrial Workplace';

  const contextPairs: [string, string][] = [
    ['Inspection / File Title', primaryTitle],
    ['Media Type & Source', `${isVideoGalleryItem(primaryItem) ? 'Video Stream' : 'Photo'} (${primaryItem.source})`],
    ['Inspection Date', formatDate(primaryItem.createdAt)],
    ['Work Environment(s)', siteCtx],
    ['Selected General / Industry Standards', selectedStds],
    ['Selected Food Specific Standards', selectedFood],
    ['Overall Safety Score', `${primaryItem.safetyScore ?? primaryItem.analysisData?.safetyScore ?? 'N/A'}%`],
    ['Overall Risk Level', primaryItem.riskLevel || primaryItem.analysisData?.riskLevel || 'N/A'],
    ['Total Tracker Records', `${exportEntries.length} (${observedCount} Observed, ${potentialCount} Potential/Control)`],
    ['AI Executive Summary', primaryItem.analysisData?.summary || 'No AI summary available.'],
    ['Recommended Safety Protocol', primaryItem.analysisData?.recommendedProtocol || 'Follow standard OSHA & site safety verification protocol.'],
    [
      'Positive Observations',
      primaryItem.analysisData?.positiveObservations?.join('; ') || 'Verify compliant site controls with HSE onsite.',
    ],
  ];

  let cRowIdx = 5;
  const ctxSectionHdr = contextWs.getRow(cRowIdx++);
  ctxSectionHdr.height = 24;
  contextWs.mergeCells(ctxSectionHdr.number, 1, ctxSectionHdr.number, 8);
  ctxSectionHdr.getCell(1).value = '1. INSPECTION SCOPE & PARAMETERS';
  ctxSectionHdr.getCell(1).font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  ctxSectionHdr.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E5B88' } };
  ctxSectionHdr.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  contextPairs.forEach(([k, v], i) => {
    const row = contextWs.getRow(cRowIdx++);
    contextWs.mergeCells(row.number, 1, row.number, 2);
    contextWs.mergeCells(row.number, 3, row.number, 8);
    row.getCell(1).value = k;
    row.getCell(3).value = v;
    row.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F2744' } };
    row.getCell(3).font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
    const bg = i % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    for (let c = 1; c <= 8; c++) {
      const cell = row.getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c <= 2 ? 'FFDDE6F5' : bg } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    }
    row.height = Math.max(22, Math.ceil(v.length / 80) * 16);
  });

  cRowIdx++;
  const ppeHdr = contextWs.getRow(cRowIdx++);
  ppeHdr.height = 24;
  contextWs.mergeCells(ppeHdr.number, 1, ppeHdr.number, 8);
  ppeHdr.getCell(1).value = '2. PPE & EQUIPMENT COMPLIANCE CHECKLIST';
  ppeHdr.getCell(1).font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  ppeHdr.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E5B88' } };
  ppeHdr.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  const ppeColHdr = contextWs.getRow(cRowIdx++);
  ppeColHdr.height = 22;
  contextWs.mergeCells(ppeColHdr.number, 1, ppeColHdr.number, 2);
  contextWs.mergeCells(ppeColHdr.number, 4, ppeColHdr.number, 8);
  ppeColHdr.getCell(1).value = 'PPE / Control Item';
  ppeColHdr.getCell(3).value = 'Status';
  ppeColHdr.getCell(4).value = 'Inspector Notes';
  for (let c = 1; c <= 8; c++) {
    const cell = ppeColHdr.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F2744' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDE6F5' } };
    cell.alignment = { vertical: 'middle', horizontal: c === 3 ? 'center' : 'left' };
  }

  const ppeList = primaryItem.analysisData?.ppeChecklist || [
    { item: 'General PPE Check', status: 'NOT_REQUIRED', notes: 'Run AI Safety Inspector for detailed PPE breakdown.' },
  ];
  ppeList.forEach((ppe, idx) => {
    const row = contextWs.getRow(cRowIdx++);
    row.height = 22;
    contextWs.mergeCells(row.number, 1, row.number, 2);
    contextWs.mergeCells(row.number, 4, row.number, 8);
    row.getCell(1).value = ppe.item;
    row.getCell(3).value = ppe.status;
    row.getCell(4).value = ppe.notes;
    const bg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    for (let c = 1; c <= 8; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      cell.alignment = { vertical: 'middle', horizontal: c === 3 ? 'center' : 'left', wrapText: true };
    }
    if (ppe.status === 'PASSED') {
      row.getCell(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
      row.getCell(3).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF065F46' } };
    } else if (ppe.status === 'MISSING' || ppe.status === 'IMPROPER') {
      row.getCell(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      row.getCell(3).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF991B1B' } };
    }
  });

  cRowIdx++;
  const boundHdr = contextWs.getRow(cRowIdx++);
  boundHdr.height = 24;
  contextWs.mergeCells(boundHdr.number, 1, boundHdr.number, 8);
  boundHdr.getCell(1).value = '3. EVIDENCE BOUNDARIES & AI LIMITATIONS';
  boundHdr.getCell(1).font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  boundHdr.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E5B88' } };
  boundHdr.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  const boundaries = primaryItem.analysisData?.evidenceBoundaries?.length
    ? primaryItem.analysisData.evidenceBoundaries
    : [
        'Electrical safe state, zero-energy verification (LOTO), and voltage levels are NEVER inferred from pixels alone.',
        'PPE dielectric class, ANSI impact ratings, and harness inspection tags must be verified physically onsite.',
        'Exact clearance distances, trench depths, and load capacities require field measurement.',
        'All AI findings must be reviewed and confirmed by a qualified HSE professional onsite.',
      ];

  boundaries.forEach((b) => {
    const row = contextWs.getRow(cRowIdx++);
    row.height = 22;
    contextWs.mergeCells(row.number, 1, row.number, 8);
    row.getCell(1).value = `• ${b}`;
    row.getCell(1).font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } };
    row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF9C3' } };
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
  });

  [18, 22, 18, 22, 22, 22, 22, 22].forEach((w, i) => {
    contextWs.getColumn(i + 1).width = w;
  });

  // ============================================================================
  // TAB 6: Summary (Exact mimic of Summary_Image_1/2/3/4.jpeg!)
  // ============================================================================
  summaryWs.mergeCells('A1:L1');
  const sTitle = summaryWs.getCell('A1');
  sTitle.value = 'HAZARD ANALYSIS | Summary';
  sTitle.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  sTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2744' } };
  sTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  summaryWs.getRow(1).height = 34;

  summaryWs.mergeCells('A2:L2');
  const sSub = summaryWs.getCell('A2');
  sSub.value = `GoCSPS Universal | ${primaryTitle} | ${durationLabel} | ${exportEntries.length} records`;
  sSub.font = { name: 'Calibri', size: 11, color: { argb: 'FF334155' } };
  sSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDF2F7' } };
  sSub.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  summaryWs.getRow(2).height = 22;

  styleNavRow(summaryWs, 'Summary', 12);
  summaryWs.getRow(4).height = 18;
  summaryWs.getRow(5).height = 12;

  // Row 6-8: 4 Large KPI Cards across A:L
  const openCount = exportEntries.filter((e) => Boolean(e.hazard)).length;
  const resolvedCount = exportEntries.filter((e) => !e.hazard).length;
  const kpiCards = [
    {
      startCol: 1,
      endCol: 3,
      title: 'Finding records',
      formula: `COUNTA('Hazard Tracker'!A7:A${lastTrackerRow})`,
      result: exportEntries.length,
    },
    {
      startCol: 4,
      endCol: 6,
      title: 'Active records',
      formula: `COUNTIF('Hazard Tracker'!P7:P${lastTrackerRow}, "Open")`,
      result: openCount,
    },
    {
      startCol: 7,
      endCol: 9,
      title: 'Pending field tasks',
      formula: `COUNTIF('Field Verification'!J7:J${lastFieldRow}, "Pending")`,
      result: exportEntries.length,
    },
    {
      startCol: 10,
      endCol: 12,
      title: 'Source images',
      result: uniqueImageCount,
    },
  ];

  summaryWs.getRow(6).height = 24;
  summaryWs.getRow(7).height = 22;
  summaryWs.getRow(8).height = 22;
  summaryWs.getRow(9).height = 12;

  kpiCards.forEach((card) => {
    summaryWs.mergeCells(6, card.startCol, 6, card.endCol);
    for (let c = card.startCol; c <= card.endCol; c++) {
      summaryWs.getCell(6, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDE6F5' } };
    }
    const hdr = summaryWs.getCell(6, card.startCol);
    hdr.value = card.title;
    hdr.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F2744' } };
    hdr.alignment = { vertical: 'middle', horizontal: 'center' };

    summaryWs.mergeCells(7, card.startCol, 8, card.endCol);
    const valCell = summaryWs.getCell(7, card.startCol);
    valCell.value = card.formula ? { formula: card.formula, result: card.result } : card.result;
    valCell.font = { name: 'Calibri', size: 22, bold: true, color: { argb: 'FF1E5B88' } };
    valCell.alignment = { vertical: 'middle', horizontal: 'center' };
    for (let r = 7; r <= 8; r++) {
      for (let c = card.startCol; c <= card.endCol; c++) {
        summaryWs.getCell(r, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
        summaryWs.getCell(r, c).border = { bottom: { style: 'dotted', color: { argb: 'FFCBD5E1' } } };
      }
    }
  });

  const styleSummaryBand = (rowNum: number, startCol: number, endCol: number, label: string) => {
    const r = summaryWs.getRow(rowNum);
    r.height = 24;
    summaryWs.mergeCells(rowNum, startCol, rowNum, endCol);
    for (let c = startCol; c <= endCol; c++) {
      r.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E5B88' } };
    }
    r.getCell(startCol).value = label;
    r.getCell(startCol).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    r.getCell(startCol).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  };

  const styleSummaryKvRow = (
    rowNum: number,
    labelStart: number,
    labelEnd: number,
    valCol: number,
    label: string,
    formulaOrVal: string | number,
    cachedResult?: number,
    bold = false
  ) => {
    const r = summaryWs.getRow(rowNum);
    if (!r.height) r.height = 21;
    summaryWs.mergeCells(rowNum, labelStart, rowNum, labelEnd);
    const lCell = r.getCell(labelStart);
    lCell.value = label;
    lCell.font = { name: 'Calibri', size: 10, bold, color: { argb: 'FF0F172A' } };
    lCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    const vCell = r.getCell(valCol);
    vCell.value =
      typeof formulaOrVal === 'string' && cachedResult !== undefined
        ? { formula: formulaOrVal, result: cachedResult }
        : formulaOrVal;
    vCell.font = { name: 'Calibri', size: 10, bold, color: { argb: 'FF0F172A' } };
    vCell.alignment = { vertical: 'middle', horizontal: 'center' };

    const bg = bold ? 'FFE2E8F0' : rowNum % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    for (let c = labelStart; c <= valCol; c++) {
      r.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      r.getCell(c).border = { bottom: { style: 'dotted', color: { argb: 'FFE2E8F0' } } };
    }
  };

  // Left Column (A:E)
  styleSummaryBand(10, 1, 5, 'OPEN / RESOLVED | active records');
  styleSummaryKvRow(11, 1, 4, 5, 'Open', `COUNTIF('Hazard Tracker'!P7:P${lastTrackerRow}, "Open")`, openCount);
  styleSummaryKvRow(12, 1, 4, 5, 'Resolved', `COUNTIF('Hazard Tracker'!P7:P${lastTrackerRow}, "Resolved")`, resolvedCount);
  styleSummaryKvRow(
    13,
    1,
    4,
    5,
    'Status not entered / unlisted',
    `MAX(0, COUNTA('Hazard Tracker'!A7:A${lastTrackerRow})-E11-E12)`,
    0
  );

  styleSummaryBand(15, 1, 5, 'FREQUENCY BY CATEGORY | active records');
  SUMMARY_CATEGORIES.forEach((cat, idx) => {
    const rNum = 16 + idx;
    const count = exportEntries.filter((e) => normalizeCategory(e.hazard?.category, e.hazard?.title) === cat).length;
    styleSummaryKvRow(
      rNum,
      1,
      4,
      5,
      cat,
      `COUNTIF('Hazard Tracker'!O7:O${lastTrackerRow}, "${cat}")`,
      count
    );
  });
  styleSummaryKvRow(
    30,
    1,
    4,
    5,
    'Uncategorized / unlisted',
    `MAX(0, COUNTA('Hazard Tracker'!A7:A${lastTrackerRow})-SUM(E16:E29))`,
    0
  );

  styleSummaryBand(31, 1, 5, 'TRAINING | action or verification needed');
  const trainYes = exportEntries.filter((e) => resolveTrainingFlag(e.hazard, e.hazard?.correctiveAction || '') === 'Yes').length;
  const trainNo = exportEntries.filter((e) => resolveTrainingFlag(e.hazard, e.hazard?.correctiveAction || '') === 'No').length;
  const trainToVerify = exportEntries.filter((e) => resolveTrainingFlag(e.hazard, e.hazard?.correctiveAction || '') === 'To verify').length;
  styleSummaryKvRow(32, 1, 4, 5, 'Yes', `COUNTIF('Hazard Tracker'!K7:K${lastTrackerRow}, "Yes")`, trainYes);
  styleSummaryKvRow(33, 1, 4, 5, 'No', `COUNTIF('Hazard Tracker'!K7:K${lastTrackerRow}, "No")`, trainNo);
  styleSummaryKvRow(34, 1, 4, 5, 'To verify', `COUNTIF('Hazard Tracker'!K7:K${lastTrackerRow}, "To verify")`, trainToVerify);
  styleSummaryKvRow(
    35,
    1,
    4,
    5,
    'Not assessed / unlisted',
    `MAX(0, COUNTA('Hazard Tracker'!A7:A${lastTrackerRow})-SUM(E32:E34))`,
    0,
    true
  );

  // Right Column (G:L)
  styleSummaryBand(10, 7, 12, 'ASSESSMENT | active records');
  const obsConcerns = exportEntries.filter((e) => normalizeAssessment(e.hazard) === 'Observed concern').length;
  const potVerify = exportEntries.filter((e) => normalizeAssessment(e.hazard) === 'Potential - verify onsite').length;
  const unableAssess = exportEntries.filter((e) => normalizeAssessment(e.hazard) === 'Unable to assess').length;
  const confirmedOnsite = exportEntries.filter((e) => normalizeAssessment(e.hazard) === 'Confirmed finding (onsite)').length;
  styleSummaryKvRow(11, 7, 11, 12, 'Observed concern', `COUNTIF('Hazard Tracker'!Q7:Q${lastTrackerRow}, "Observed concern")`, obsConcerns);
  styleSummaryKvRow(
    12,
    7,
    11,
    12,
    'Potential - verify onsite',
    `COUNTIF('Hazard Tracker'!Q7:Q${lastTrackerRow}, "Potential - verify onsite")`,
    potVerify
  );
  styleSummaryKvRow(13, 7, 11, 12, 'Unable to assess', `COUNTIF('Hazard Tracker'!Q7:Q${lastTrackerRow}, "Unable to assess")`, unableAssess);
  styleSummaryKvRow(
    14,
    7,
    11,
    12,
    'Confirmed finding (onsite)',
    `COUNTIF('Hazard Tracker'!Q7:Q${lastTrackerRow}, "Confirmed finding (onsite)")`,
    confirmedOnsite
  );

  styleSummaryBand(15, 7, 12, 'DISPOSITION | all finding records');
  const dispRetain = exportEntries.filter((e) => resolveDisposition(e.hazard).disposition === 'Retain finding').length;
  const dispPend = exportEntries.filter((e) => resolveDisposition(e.hazard).disposition === 'Pending verification').length;
  const dispNotFinding = exportEntries.filter((e) => resolveDisposition(e.hazard).disposition === 'Not a finding').length;
  const dispDup = exportEntries.filter((e) => resolveDisposition(e.hazard).disposition === 'Duplicate').length;
  const dispOutside = exportEntries.filter((e) => resolveDisposition(e.hazard).disposition === 'Outside scope').length;
  styleSummaryKvRow(16, 7, 11, 12, 'Retain finding', `COUNTIF('Hazard Tracker'!AD7:AD${lastTrackerRow}, "Retain finding")`, dispRetain);
  styleSummaryKvRow(
    17,
    7,
    11,
    12,
    'Pending verification',
    `COUNTIF('Hazard Tracker'!AD7:AD${lastTrackerRow}, "Pending verification")`,
    dispPend
  );
  styleSummaryKvRow(18, 7, 11, 12, 'Not a finding', `COUNTIF('Hazard Tracker'!AD7:AD${lastTrackerRow}, "Not a finding")`, dispNotFinding);
  styleSummaryKvRow(19, 7, 11, 12, 'Duplicate', `COUNTIF('Hazard Tracker'!AD7:AD${lastTrackerRow}, "Duplicate")`, dispDup);
  styleSummaryKvRow(20, 7, 11, 12, 'Outside scope', `COUNTIF('Hazard Tracker'!AD7:AD${lastTrackerRow}, "Outside scope")`, dispOutside);
  styleSummaryKvRow(
    21,
    7,
    11,
    12,
    'Not decided / unlisted disposition',
    `MAX(0, COUNTA('Hazard Tracker'!A7:A${lastTrackerRow})-SUM(L16:L20))`,
    0,
    true
  );

  styleSummaryBand(24, 7, 12, 'OTHER AUTHORITIES | references, not findings');
  const flatOrbRows = entryOrbRows.flat();
  const appAuthExact = flatOrbRows.filter((o) => o.auth.refAssessment === 'Applicable').length;
  const potAuthExact = flatOrbRows.filter((o) => o.auth.refAssessment === 'Potential - verify').length;
  const naAuthExact = flatOrbRows.filter((o) => o.auth.refAssessment === 'Not applicable').length;
  styleSummaryKvRow(
    25,
    7,
    11,
    12,
    'Applicable',
    `COUNTIF('Other Regulatory Bodies'!U7:U${lastOrbRow}, "Applicable")`,
    appAuthExact
  );
  styleSummaryKvRow(
    26,
    7,
    11,
    12,
    'Potential - verify',
    `COUNTIF('Other Regulatory Bodies'!U7:U${lastOrbRow}, "Potential - verify")`,
    potAuthExact
  );
  styleSummaryKvRow(
    27,
    7,
    11,
    12,
    'Not applicable',
    `COUNTIF('Other Regulatory Bodies'!U7:U${lastOrbRow}, "Not applicable")`,
    naAuthExact
  );

  styleSummaryBand(29, 7, 12, 'REVIEW / REFERENCE CHECKS');
  styleSummaryKvRow(30, 7, 11, 12, 'Human reviews outstanding', `COUNTIF('Hazard Tracker'!T7:T${lastTrackerRow}, "Yes")`, exportEntries.length);
  styleSummaryKvRow(31, 7, 11, 12, 'Onsite verification requested', `COUNTIF('Hazard Tracker'!U7:U${lastTrackerRow}, "Yes")`, exportEntries.length);
  styleSummaryKvRow(32, 7, 11, 12, 'Excluded records missing a reason', 0);

  // Row 36-40: EVIDENCE LEGEND
  styleSummaryBand(36, 1, 12, 'EVIDENCE LEGEND | confidence is separate from corrective status');
  summaryWs.mergeCells('A37:E40');
  const redLegend = summaryWs.getCell('A37');
  redLegend.value = 'RED DASHED\nObserved concern or onsite-confirmed condition. Visible evidence is not automatically a proven violation.';
  redLegend.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF991B1B' } };
  redLegend.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF2F2' } };
  redLegend.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };

  summaryWs.mergeCells('F37:L40');
  const yelLegend = summaryWs.getCell('F37');
  yelLegend.value = 'YELLOW DASHED\nPotential concern. State the missing fact, the onsite check and how the result changes the finding.';
  yelLegend.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF854D0E' } };
  yelLegend.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF9C3' } };
  yelLegend.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
  for (let r = 37; r <= 40; r++) summaryWs.getRow(r).height = 20;

  summaryWs.mergeCells('A42:L44');
  const footerNote = summaryWs.getCell('A42');
  footerNote.value = `User context: ${siteCtx}; ${selectedStds}. Safeguards (tags, barriers, PPE, lighting) are acknowledged. Electrical safe state & numerical criteria require physical verification. Only Summary contains formulas. Source: ${primaryItem.title}`;
  footerNote.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF334155' } };
  footerNote.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F8FC' } };
  footerNote.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
  for (let r = 42; r <= 44; r++) summaryWs.getRow(r).height = 20;

  [16, 14, 14, 14, 12, 4, 16, 14, 14, 14, 14, 12].forEach((w, i) => {
    summaryWs.getColumn(i + 1).width = w;
  });

  // ============================================================================
  // TAB 7: Draft Observations (100% STATIC, BLANK DATA ROWS, EXACT 6 GROUP HEADERS + 36 COLS)
  // Freeze anything including and before Timestamp (xSplit: 5, ySplit: 6)
  // ============================================================================
  draftWs.mergeCells('A1:AJ1');
  const dTitle = draftWs.getCell('A1');
  dTitle.value = 'HAZARD ANALYSIS | DRAFT OBSERVATIONS (BLANK STAGING TEMPLATE)';
  dTitle.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  dTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2744' } };
  dTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  draftWs.getRow(1).height = 34;

  draftWs.mergeCells('A2:AJ2');
  const dSub = draftWs.getCell('A2');
  dSub.value = 'Standardized Manual Staging Worksheet – Leave blank until field observations are drafted and promoted to Hazard Tracker.';
  dSub.font = { name: 'Calibri', size: 11, color: { argb: 'FF334155' } };
  dSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDF2F7' } };
  dSub.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  draftWs.getRow(2).height = 22;

  styleNavRow(draftWs, 'Draft Observations', 36);

  draftWs.mergeCells('A4:AJ4');
  const dScope = draftWs.getCell('A4');
  dScope.value = 'Optional manual staging area. Drafts entered here do not enter Summary or Hazard Tracker totals until reviewed and promoted.';
  dScope.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF334155' } };
  dScope.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  dScope.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  draftWs.getRow(4).height = 22;

  // Exact 6 group headers from prompt
  const draftGroups = [
    { start: 1, end: 6, label: '01  DRAFT & EVIDENCE' },
    { start: 7, end: 9, label: '02  REGULATORY BASIS' },
    { start: 10, end: 14, label: '03  MITIGATION & TRAINING' },
    { start: 15, end: 21, label: '04  TRACKING & REVIEW' },
    { start: 22, end: 29, label: '05  VERIFICATION' },
    { start: 30, end: 36, label: '06  DISPOSITION & SOURCES' },
  ];

  const dGroupRow = draftWs.getRow(5);
  dGroupRow.height = 24;
  draftGroups.forEach((grp) => {
    draftWs.mergeCells(5, grp.start, 5, grp.end);
    for (let c = grp.start; c <= grp.end; c++) {
      dGroupRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E5B88' } };
      dGroupRow.getCell(c).border = { right: { style: 'thin', color: { argb: 'FFFFFFFF' } } };
    }
    const lead = dGroupRow.getCell(grp.start);
    lead.value = grp.label;
    lead.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    lead.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  });

  // Exact 36 column headers from prompt
  const draftHeaders = [
    'Draft ID',
    'Image #',
    'Image Filename',
    'Callout #',
    'Timestamp',
    'Hazard / Observation',
    'Applicable OSHA (1910/1926)',
    "OSHA Citation(s) / What's Missing",
    'Other Authorities / Reference Links',
    'Suggested Mitigation',
    'Training Needed (Yes/No)',
    'Training / Qualification Details',
    'Best Practices (Mitigator Assist)',
    'Hierarchy of Controls',
    'Category',
    'Status',
    'Assessment',
    'Visual Confidence',
    'Regulatory Confidence',
    'Human Review Required',
    'Verify Onsite',
    'Verification Needed',
    'How to Verify / Decision Criteria',
    'Interim Controls',
    'Evidence Limitations',
    'Verification Due',
    'Verification Result',
    'Reviewed By',
    'Review Date',
    'Disposition',
    'Disposition / Reason',
    'Related Item #',
    'Date Resolved',
    'Closure Evidence',
    'OSHA Source URLs',
    'Notes / Comments',
  ];

  const dHeaderRow = draftWs.getRow(6);
  dHeaderRow.height = 34;
  draftHeaders.forEach((hdr, i) => {
    const cell = dHeaderRow.getCell(i + 1);
    cell.value = hdr;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F2744' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDE6F5' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF94A3B8' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF0F2744' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });
  draftWs.autoFilter = 'A6:AJ6';

  // Leave data rows completely blank!
  for (let i = 0; i < 25; i++) {
    const r = draftWs.getRow(7 + i);
    r.height = 24;
    const bg = i % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    for (let c = 1; c <= 36; c++) {
      const cell = r.getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    }
  }

  [
    12, 9, 22, 10, 14, 42, 26, 36, 34, 40, 14, 30, 32, 24, 22, 12, 22, 16, 18, 16,
    13, 34, 36, 30, 34, 16, 16, 16, 14, 18, 30, 13, 14, 24, 36, 30,
  ].forEach((w, i) => {
    draftWs.getColumn(i + 1).width = w;
  });

  // ============================================================================
  // TAB 8: Read Me (100% STATIC — EXACT MATCH TO Read_Me_Image_1..5.jpeg)
  // ============================================================================
  readMeWs.mergeCells('A1:K1');
  const rmTitle = readMeWs.getCell('A1');
  rmTitle.value = 'READ ME | Simplified output & review workflow';
  rmTitle.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  rmTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2744' } };
  rmTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  readMeWs.getRow(1).height = 34;

  readMeWs.mergeCells('A2:K2');
  const rmSub = readMeWs.getCell('A2');
  rmSub.value = 'V15 | Keep the presentation; simplify the mechanics';
  rmSub.font = { name: 'Calibri', size: 11, color: { argb: 'FF475569' } };
  rmSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDF2F7' } };
  rmSub.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  readMeWs.getRow(2).height = 22;

  styleNavRow(readMeWs, 'Read Me', 11);

  readMeWs.mergeCells('A4:K4');
  const rmIntro = readMeWs.getCell('A4');
  rmIntro.value = 'Populated V15 Universal report. Start in Hazard Tracker, then Photo Evidence. Findings, references and evidence are directly populated values; Summary alone recalculates. Original template and earlier reports remain unchanged.';
  rmIntro.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
  rmIntro.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
  rmIntro.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
  readMeWs.getRow(4).height = 32;

  const addReadMeBand = (rowNum: number, title: string) => {
    const r = readMeWs.getRow(rowNum);
    r.height = 24;
    readMeWs.mergeCells(rowNum, 1, rowNum, 11);
    for (let c = 1; c <= 11; c++) {
      r.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E5B88' } };
    }
    r.getCell(1).value = title;
    r.getCell(1).font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    r.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  };

  addReadMeBand(5, 'HUMAN VIEWING ORDER | matches the workbook tabs');

  const viewingOrderEntries: { label: string; sheet: string; desc: string }[] = [
    {
      label: '1  Hazard Tracker',
      sheet: 'Hazard Tracker',
      desc: 'Read the complete findings and combined mitigation plan first. One stable Item # per distinct concern; any number of findings may share an Image #.',
    },
    {
      label: '2  Photo Evidence',
      sheet: 'Photo Evidence',
      desc: 'Shared annotated image, callout index and directly populated finding blocks. Each block includes confidence, limitations, citations, mitigation, training and verification.',
    },
    {
      label: '3  Field Verification',
      sheet: 'Field Verification',
      desc: 'Actionable onsite questions with methods, interim controls, dates and results. Completed verification is not the same as a resolved hazard.',
    },
    {
      label: '4  Other Regulatory Bodies',
      sheet: 'Other Regulatory Bodies',
      desc: 'Authority-specific citations, gaps, mitigations, training and best practices. Each reference links to the main finding and corresponding mitigation action(s).',
    },
    {
      label: '5  Analysis Context',
      sheet: 'Analysis Context',
      desc: 'User-confirmed work environment, selected regulatory standards, PPE compliance matrix, and unresolved verification boundaries recorded where applicable.',
    },
    {
      label: '6  Summary',
      sheet: 'Summary',
      desc: 'Only simple calculations live here. Counts separate finding records, active concerns, images, verification tasks and authority references.',
    },
    {
      label: '7  Draft Observations',
      sheet: 'Draft Observations',
      desc: 'Optional manual staging. Drafts do not enter finding totals until reviewed and promoted to Hazard Tracker.',
    },
    {
      label: '8  Read Me',
      sheet: 'Read Me',
      desc: 'This guide explains the workflow and what is static versus calculated.',
    },
  ];

  let rmCursor = 6;
  viewingOrderEntries.forEach((entry, idx) => {
    const startR = rmCursor;
    const endR = startR + 2;
    readMeWs.mergeCells(startR, 1, endR, 3);
    readMeWs.mergeCells(startR, 4, endR, 11);

    const linkCell = readMeWs.getCell(startR, 1);
    linkCell.value = {
      formula: `HYPERLINK("#'${entry.sheet}'!A1", "${entry.label}")`,
      result: entry.label,
    };
    linkCell.font = { name: 'Calibri', size: 10, bold: true, underline: true, color: { argb: 'FF1D4ED8' } };
    linkCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    const descCell = readMeWs.getCell(startR, 4);
    descCell.value = entry.desc;
    descCell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
    descCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };

    const rightBg = idx % 2 === 0 ? 'FFF4F8FC' : 'FFFFFFFF';
    for (let r = startR; r <= endR; r++) {
      readMeWs.getRow(r).height = 17;
      for (let c = 1; c <= 11; c++) {
        readMeWs.getCell(r, c).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: c <= 3 ? 'FFDDE6F5' : rightBg },
        };
      }
    }
    rmCursor += 3;
  });

  rmCursor++;
  addReadMeBand(rmCursor++, 'ANALYZER WORKFLOW | different from the human viewing order');
  rmCursor++;
  [
    '1. Register originals and sample video at the agreed interval.',
    '2. Examine the full image for every supported concern, not just the most prominent one.',
    '3. Create unique findings, traceable citations, confidence and useful onsite checks.',
    '4. Add all numbered red/yellow callouts to each shared annotated image.',
    '5. Populate Tracker, evidence blocks, verification tasks and authority-specific actions as values.',
    '6. Check links, image identity, complete text, calculations and workbook structure before export.',
  ].forEach((line) => {
    const r = readMeWs.getRow(rmCursor++);
    r.height = 20;
    readMeWs.mergeCells(r.number, 1, r.number, 11);
    r.getCell(1).value = line;
    r.getCell(1).font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
    r.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
  });

  rmCursor++;
  addReadMeBand(rmCursor++, 'CITATIONS & MITIGATIONS | evidence-driven, never a fixed count');
  rmCursor++;
  [
    'Use zero, one or as many applicable citations as the facts support. Do not pad to two or stop at two. Each numbered citation contains its reference, a short requirement description and the observed gap or verification limit.',
    'Actions are independently numbered and mapped to their basis: for example, 1) [OSHA-1; ORB-001] followed by the complete corrective instruction. This notation is a linking example, not a preset citation. Several citations may support one action, or one citation may support several actions. Do not duplicate a control merely to match counts. Mitigation detail has no word-count target.',
    'The analyzer expands narrative rows and evidence blocks to fit the actual content. Use continuation blocks when needed; do not shrink the text or clip it.',
  ].forEach((para) => {
    const r = readMeWs.getRow(rmCursor++);
    r.height = Math.max(24, Math.ceil(para.length / 105) * 16);
    readMeWs.mergeCells(r.number, 1, r.number, 11);
    r.getCell(1).value = para;
    r.getCell(1).font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
    r.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
  });

  rmCursor++;
  addReadMeBand(rmCursor++, 'STATIC REPORT / LIVE SUMMARY | important when editing later');
  rmCursor++;
  [
    'Hazard Tracker, Photo Evidence, Field Verification and Other Regulatory Bodies contain populated values and normal hyperlinks. There are no hidden helper formulas, dynamic image selectors, macros, external data connections or Excel Table objects.',
    'Summary is the only tab with cell formulas. Edits to Tracker status, category, assessment and disposition update its counts. Edits do not rewrite the static photo narrative or automatically create/remove verification tasks. After review, the analyzer reconciles those sections during the next export; a human editor must update related records when making changes directly.',
  ].forEach((para) => {
    const r = readMeWs.getRow(rmCursor++);
    r.height = Math.max(24, Math.ceil(para.length / 105) * 16);
    readMeWs.mergeCells(r.number, 1, r.number, 11);
    r.getCell(1).value = para;
    r.getCell(1).font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
    r.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
  });

  rmCursor++;
  addReadMeBand(rmCursor++, 'FIELD VERIFICATION / EXCLUSIONS | make the next action explicit');
  rmCursor++;
  [
    'A potential concern states what is unknown, how to check it and how the answer changes the conclusion. Each task records a due date, interim control, result/evidence and review decision. Reviewer and review date document completed review, not assigned responsibility.',
    'Not a finding, Duplicate and Outside scope are documented dispositions, not deleted records. Give a reason and reviewer/date; link duplicates to their retained Item #. Once reviewed, update the main Tracker and regenerate affected evidence pages. A verified issue stays Open until corrective actions and closure evidence justify Resolved.',
  ].forEach((para) => {
    const r = readMeWs.getRow(rmCursor++);
    r.height = Math.max(24, Math.ceil(para.length / 105) * 16);
    readMeWs.mergeCells(r.number, 1, r.number, 11);
    r.getCell(1).value = para;
    r.getCell(1).font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
    r.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
  });

  rmCursor++;
  addReadMeBand(rmCursor++, 'MEDIA & LAYOUT RULES | stable beyond the first few findings');
  rmCursor++;
  [
    'One unmarked original and one annotated version per relevant source image are enough. Several finding rows can reuse that Image # with different callouts; do not duplicate the source or invent replacement images. All annotations retain the actual scene.',
    'During export, finish text sizing before positioning images, preserve aspect ratio and leave clear space before the next block. Measure required block heights instead of relying on identical fixed offsets. A normal internal hyperlink connects each row to its actual image/finding anchor. Red/yellow is paired with a written assessment, not used alone.',
  ].forEach((para) => {
    const r = readMeWs.getRow(rmCursor++);
    r.height = Math.max(24, Math.ceil(para.length / 105) * 16);
    readMeWs.mergeCells(r.number, 1, r.number, 11);
    r.getCell(1).value = para;
    r.getCell(1).font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
    r.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
  });

  rmCursor++;
  addReadMeBand(rmCursor++, 'CAPACITY / EXPORT CHECKS');
  rmCursor++;
  [
    'Starter ranges: 200 findings, 100 source-image records, 200 verification tasks, 400 authority references and 50 drafts. These are starter capacities, not limits on analysis. The analyzer extends all affected filters, validation ranges and Summary references before adding more. Photo Evidence blocks expand with the actual report.',
    'Before release: reconcile IDs and callouts; verify photo identity and links; check all supported citations/actions; inspect text and image boundaries, including later records; recalculate Summary; validate the saved workbook package. The original template is not overwritten by a new report.',
  ].forEach((para) => {
    const r = readMeWs.getRow(rmCursor++);
    r.height = Math.max(24, Math.ceil(para.length / 105) * 16);
    readMeWs.mergeCells(r.number, 1, r.number, 11);
    r.getCell(1).value = para;
    r.getCell(1).font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
    r.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
  });

  [14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14].forEach((w, i) => {
    readMeWs.getColumn(i + 1).width = w;
  });

  // Final export to file download
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  const dateStr = new Date().toISOString().slice(0, 10);
  if (isSingleFile && preparedItems.length === 1) {
    const cleanTitle = (preparedItems[0].title || 'Safety_Report')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60);
    a.download = `${cleanTitle || 'Safety_Report'}_${dateStr}.xlsx`;
  } else {
    a.download = `Hazard_Analysis_${dateStr}.xlsx`;
  }
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
