export type NavTab = 'home' | 'gallery' | 'ai' | 'settings';

export type FrameMode = 'ios' | 'android' | 'responsive';

export type RiskLevel = 'CRITICAL' | 'HIGH' | 'MODERATE' | 'LOW' | 'COMPLIANT';

export type Severity = 'CRITICAL' | 'WARNING' | 'MINOR';

export type MediaSource = 'upload' | 'ar_glasses' | 'ai_export';

export type MediaType = 'photo' | 'video' | 'ai_report';

export interface User {
  email: string;
  name: string;
  role: string;
  company: string;
  subscribed: boolean;
  plan: string; // e.g. 'Pro Safety Pass' | 'Enterprise Guard' | 'Free Trial'
  subscriptionExpires: string | null;
  avatarUrl?: string;
  lastSynced: string;
  gallery?: GalleryItem[];
  uid?: string;
  credits?: number;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  price: number;
  period: 'month' | 'year';
  description: string;
  features: string[];
  popular?: boolean;
}

export interface ARGlassesDevice {
  id: string;
  name: string;
  connected: boolean;
  connectionType: 'bluetooth' | 'wifi' | 'both' | 'disconnected';
  batteryLevel: number; // 0 - 100
  signalStrength: number; // RSSI or percentage
  ipAddress: string;
  firmwareVersion: string;
  isStreaming: boolean;
  hudBrightness: number;
  recordingActive: boolean;
  photoResolution: '4K' | '1080p' | '720p';
}

export interface AuthorityRefEntry {
  publisher: string;
  authorityType: string;
  citation: string;
  requirementGap: string;
  whyApplies: string;
  refAssessment: 'Applicable' | 'Potential - verify' | 'Not applicable';
  url?: string;
}

export interface HazardItem {
  title: string;
  severity: Severity;
  category: string;
  description: string;
  locationInMedia?: string;
  correctiveAction: string;
  oshaReference?: string;
  oshaMissingDetails?: string;
  otherAuthorities?: string;
  authorityRefs?: AuthorityRefEntry[];
  trainingNeeded?: boolean;
  trainingStatus?: 'Yes' | 'No' | 'To verify';
  trainingDetails?: string;
  bestPractices?: string;
  hierarchyOfControls?: string;
  assessmentType?:
    | 'Observed concern'
    | 'Potential - verify onsite'
    | 'Unable to assess'
    | 'Confirmed finding (onsite)'
    | 'Observed Condition'
    | 'Potential / Control Check';
  visualConfidence?: 'High' | 'Medium' | 'Low';
  regulatoryConfidence?: 'High' | 'Medium' | 'Low';
  humanReviewRequired?: boolean;
  verifyOnsite?: boolean;
  verificationNeeded?: string;
  verificationCriteria?: string;
  interimControls?: string;
  evidenceLimitations?: string;
  disposition?: 'Retain finding' | 'Pending verification' | 'Not a finding' | 'Duplicate' | 'Outside scope';
  dispositionReason?: string;
  relatedItemIndices?: number[];
  oshaSourceUrl?: string;
  notes?: string;
  timestampSeconds?: number;
  timestamp?: string; // e.g. "00:04" or "01:15"
  frameImageUrl?: string; // Captured snapshot image at this hazard's timestamp
}

export interface PPECheckItem {
  item: string;
  status: 'PASSED' | 'MISSING' | 'IMPROPER' | 'NOT_REQUIRED';
  notes: string;
}

export interface AISafetyAnalysis {
  safetyScore: number;
  riskLevel: RiskLevel;
  summary: string;
  siteContext?: string;
  selectedStandards?: string[];
  selectedFoodStandards?: string[];
  mediaDurationSeconds?: number;
  analysisScopeNote?: string;
  evidenceBoundaries?: string[];
  detectedHazards: HazardItem[];
  ppeChecklist: PPECheckItem[];
  positiveObservations: string[];
  recommendedProtocol: string;
}

export interface GalleryItem {
  id: string;
  title: string;
  type: MediaType;
  source: MediaSource;
  url: string;
  thumbnailUrl?: string;
  fallbackUrl?: string;
  createdAt: string;
  fileSize?: string;
  duration?: string; // For videos
  safetyScore?: number;
  riskLevel?: RiskLevel;
  analysisData?: AISafetyAnalysis;
  tags: string[];
}

export interface NotificationSettings {
  silenceNotifications: boolean;
  emergencyAlerts: boolean;
  soundVolume: number; // 0 - 100
  alertSensitivity: 'high' | 'medium' | 'low';
  arGlassesHUDAlerts: boolean;
  syncOverWifiOnly: boolean;
  autoConnectGlasses: boolean;
}

export interface SyncState {
  isSyncing: boolean;
  lastSyncedAt: string;
  pendingCount: number;
  statusText: string;
}
