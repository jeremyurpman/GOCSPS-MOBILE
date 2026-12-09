import { GalleryItem, SubscriptionPlan, ARGlassesDevice, NotificationSettings, User } from '../types';

export const INITIAL_USER: User = {
  email: 'jeremy.urpman@gocsps.com',
  name: 'Jeremy Urpman',
  role: 'Lead Safety Inspector',
  company: 'Apex Industrial Safety',
  subscribed: true,
  plan: 'Pro Safety Pass',
  subscriptionExpires: '2027-08-15T00:00:00.000Z',
  avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=250&q=80',
  lastSynced: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
  credits: 999999,
};

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'pro-pass',
    name: 'Pro Safety Pass',
    price: 1.00,
    period: 'month',
    description: 'Full AI Safety Inspection engine, real-time AR Glasses HUD streaming, and unlimited cloud sync.',
    popular: true,
    features: [
      'Unlimited AI Hazard & Safety Analysis',
      'Full Bluetooth & 5.8GHz Wi-Fi AR Glasses Sync',
      'OSHA & ISO Compliance Automated Reports',
      'Encrypted Cloud Gallery & Personal Data Sync',
      'Export PDF/PNG Safety Breakdown Reports',
      'Priority Safety Sound & Visual HUD Alerts',
    ],
  },
  {
    id: 'enterprise-guard',
    name: 'Enterprise Site Guard',
    price: 2.99,
    period: 'month',
    description: 'Multi-device fleet management for team safety leads, advanced analytics, and custom site protocols.',
    features: [
      'Everything in Pro Safety Pass',
      'Multi-Glasses Fleet Management (up to 10 AR pairs)',
      'Custom Corporate Safety Rules & PPE Models',
      'Real-time Team Location & Emergency Broadcast',
      'Dedicated 24/7 Safety Inspector Hotline',
      'API Access for Site ERP Systems',
    ],
  },
];

export const INITIAL_AR_GLASSES: ARGlassesDevice = {
  id: 'gocsps-ar-v2',
  name: 'No Device Connected',
  connected: false,
  connectionType: 'disconnected',
  batteryLevel: 0,
  signalStrength: 0,
  ipAddress: '192.168.4.102',
  firmwareVersion: 'v2.4.1-build802',
  isStreaming: false,
  hudBrightness: 85,
  recordingActive: false,
  photoResolution: '4K',
};

export const INITIAL_NOTIFICATIONS: NotificationSettings = {
  silenceNotifications: false,
  emergencyAlerts: true,
  soundVolume: 80,
  alertSensitivity: 'high',
  arGlassesHUDAlerts: true,
  syncOverWifiOnly: false,
  autoConnectGlasses: true,
};

export const INITIAL_GALLERY: GalleryItem[] = [];
