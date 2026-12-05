import React, { useState, useRef } from 'react';
import { 
  User as UserIcon, 
  Bell, 
  BellOff, 
  Volume2, 
  VolumeX,
  ShieldCheck, 
  Crown, 
  RefreshCw, 
  Glasses, 
  Smartphone, 
  LogOut, 
  Save, 
  CheckCircle2, 
  Sliders, 
  CreditCard,
  Building,
  Briefcase,
  Mail,
  Camera,
  Upload,
  Trash2,
  Image as ImageIcon,
  Send,
  BellRing,
  X
} from 'lucide-react';
import { User, NotificationSettings, FrameMode, SyncState } from '../types';
import { compressAvatarFile } from '../utils/galleryUtils';
import { playAlertSound, triggerPushNotification } from '../utils/soundUtils';
import { Logo } from './Logo';

interface SettingsTabProps {
  user: User;
  onUpdateUser: (updatedUser: Partial<User>) => void;
  notifications: NotificationSettings;
  onUpdateNotifications: (updatedNotifs: Partial<NotificationSettings>) => void;
  frameMode: FrameMode;
  onSetFrameMode: (mode: FrameMode) => void;
  onOpenPaywall: () => void;
  onTriggerSync: () => void;
  syncState: SyncState;
  onLogout: () => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  user,
  onUpdateUser,
  notifications,
  onUpdateNotifications,
  frameMode,
  onSetFrameMode,
  onOpenPaywall,
  onTriggerSync,
  syncState,
  onLogout,
}) => {
  // Editable profile state
  const [name, setName] = useState<string>(user.name);
  const [role, setRole] = useState<string>(user.role);
  const [company, setCompany] = useState<string>(user.company);
  const [avatarUrl, setAvatarUrl] = useState<string>(user.avatarUrl || '');
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sound & Push Notification Test State
  const [activePlayingSound, setActivePlayingSound] = useState<string | null>(null);
  const [geminiKeys, setGeminiKeys] = useState<string>(() => localStorage.getItem('gocsps_gemini_api_key') || '');
  const [apiKeySaved, setApiKeySaved] = useState<boolean>(false);

  const handleSaveApiKey = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('gocsps_gemini_api_key', geminiKeys.trim());
    setApiKeySaved(true);
    setTimeout(() => setApiKeySaved(false), 2500);
  };
  const [pushBanner, setPushBanner] = useState<{
    show: boolean;
    title: string;
    body: string;
    level: 'high' | 'medium' | 'low';
    time: string;
    nativeGranted?: boolean;
  } | null>(null);

  const handleSelectSensitivity = (sens: 'high' | 'medium' | 'low') => {
    onUpdateNotifications({ alertSensitivity: sens });
    playAlertSound(sens, {
      isSilenced: notifications.silenceNotifications,
      volume: notifications.soundVolume,
    });
    setActivePlayingSound(sens);
    setTimeout(() => setActivePlayingSound(null), 1000);
  };

  const handleReplaySound = (e: React.MouseEvent, sens: 'high' | 'medium' | 'low') => {
    e.stopPropagation();
    playAlertSound(sens, {
      isSilenced: notifications.silenceNotifications,
      volume: notifications.soundVolume,
    });
    setActivePlayingSound(sens);
    setTimeout(() => setActivePlayingSound(null), 1000);
  };

  const handleTriggerTestPush = async () => {
    const sens = notifications.alertSensitivity;
    const result = await triggerPushNotification(
      sens,
      undefined,
      undefined,
      {
        isSilenced: notifications.silenceNotifications,
        volume: notifications.soundVolume,
      }
    );

    setPushBanner({
      show: true,
      level: sens,
      title: `GoCSPS [${sens.toUpperCase()}] Safety Push Alert`,
      body:
        sens === 'high'
          ? 'CRITICAL ALERT: High hazard risk detected by AI AR Glasses in Machine Bay 3!'
          : sens === 'medium'
          ? 'WARNING: Proximity warning triggered on Forklift #12.'
          : 'INFO: Routine safety inspection checkpoint verified.',
      time: 'Just now',
      nativeGranted: result.nativeGranted,
    });

    // Auto-hide push banner after 6 seconds
    setTimeout(() => {
      setPushBanner((prev) => (prev ? { ...prev, show: false } : null));
    }, 6000);
  };

  React.useEffect(() => {
    setName(user.name);
    setRole(user.role);
    setCompany(user.company);
    setAvatarUrl(user.avatarUrl || '');
  }, [user.name, user.role, user.company, user.avatarUrl]);

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsUploading(true);
      try {
        const compressedDataUrl = await compressAvatarFile(file, 300);
        setAvatarUrl(compressedDataUrl);
      } catch (err) {
        console.warn('Avatar image compression error:', err);
      } finally {
        setIsUploading(false);
      }
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateUser({ name, role, company, avatarUrl });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  return (
    <div className="space-y-4 pb-8 animate-fade-in max-w-4xl mx-auto">
      {/* Header */}
      <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Sliders className="w-5 h-5 text-cyan-400" />
          Settings & Profile Management
        </h2>
        <p className="text-xs text-slate-400">
          Manage your account profile, subscription plan, silence notifications, AR glasses setup, and sync.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 1. Profile Management */}
        <div className="bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-800 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
            <UserIcon className="w-4 h-4" />
            Profile Management
          </h3>

          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Full Name</label>
              <div className="relative">
                <UserIcon className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Email (Read Only)</label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
                <input
                  type="email"
                  disabled
                  value={user.email}
                  className="w-full bg-slate-950/60 border border-slate-800/80 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-400 cursor-not-allowed"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">Safety Role</label>
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">Company / Facility</label>
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {/* Profile Avatar Picture Upload */}
            <div className="bg-slate-950/70 p-3.5 rounded-xl border border-slate-800 space-y-2.5">
              <label className="block text-[11px] font-semibold text-slate-300">Profile Picture</label>
              <div className="flex items-center gap-3">
                <div 
                  onClick={() => fileInputRef.current?.click()}
                  className="relative group w-14 h-14 rounded-full bg-slate-800 border-2 border-cyan-500/40 overflow-hidden flex items-center justify-center shrink-0 cursor-pointer shadow-md"
                  title="Click to upload picture from device"
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="Avatar Preview" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-xl font-bold text-cyan-400 uppercase">{name.charAt(0) || 'U'}</span>
                  )}
                  <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[10px]">
                    <Camera className="w-4 h-4 text-cyan-400" />
                    <span>Change</span>
                  </div>
                </div>

                <div className="flex-1 space-y-1.5 min-w-0">
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    onChange={handleAvatarFileChange}
                    className="hidden"
                  />
                  
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploading}
                      className="px-3 py-1.5 rounded-lg bg-cyan-600/90 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {isUploading ? 'Compressing...' : 'Upload Picture'}
                    </button>

                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setAvatarUrl('')}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-400 text-xs font-medium flex items-center gap-1 border border-slate-700 transition-colors cursor-pointer"
                        title="Remove custom photo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Upload JPEG or PNG from your computer or phone. Automatically formatted.
                  </p>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-cyan-600 hover:bg-cyan-500 text-white shadow-md transition-all flex items-center justify-center gap-1.5"
            >
              <Save className="w-4 h-4" />
              {savedSuccess ? 'Profile Updated!' : 'Save Profile Changes'}
            </button>
          </form>
        </div>

        {/* 2. Subscription & Billing Status */}
        <div className="bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-800 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
              <Crown className="w-4 h-4" />
              Subscription & Plan Details
            </h3>

            <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-white">{user.plan}</span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                  user.subscribed ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-red-500/20 text-red-300'
                }`}>
                  {user.subscribed ? 'ACTIVE' : 'UNPAID'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Full access to Gemini AI Hazard Inspector, AR Glasses 5.8GHz stream, and personal cloud vault.
              </p>
              {user.subscriptionExpires && (
                <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-800">
                  Renews on: {new Date(user.subscriptionExpires).toLocaleDateString()}
                </div>
              )}
            </div>
          </div>

          <button
            onClick={onOpenPaywall}
            className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-md transition-all flex items-center justify-center gap-1.5"
          >
            <CreditCard className="w-4 h-4" />
            Manage Plan & Billing
          </button>
        </div>

        {/* 3. Notification Controls (Silence Notifications) */}
        <div className="bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-800 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
            <Bell className="w-4 h-4" />
            Notification Controls
          </h3>

          <div className="space-y-3 text-xs">
            {/* Silence Notifications Toggle */}
            <div className="flex items-center justify-between p-3 bg-slate-950 rounded-xl border border-slate-800">
              <div className="flex items-center gap-2">
                {notifications.silenceNotifications ? (
                  <BellOff className="w-4 h-4 text-amber-400" />
                ) : (
                  <Bell className="w-4 h-4 text-cyan-400" />
                )}
                <div>
                  <span className="font-semibold text-white block">Silence All Notifications</span>
                  <span className="text-[10px] text-slate-400">Mutes non-emergency hazard alerts</span>
                </div>
              </div>
              <button
                onClick={() => onUpdateNotifications({ silenceNotifications: !notifications.silenceNotifications })}
                className={`w-11 h-6 rounded-full transition-all relative ${
                  notifications.silenceNotifications ? 'bg-amber-600' : 'bg-slate-800'
                }`}
              >
                <div className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-all ${
                  notifications.silenceNotifications ? 'right-1' : 'left-1'
                }`} />
              </button>
            </div>

            {/* Emergency Alerts Toggle */}
            <div className="flex items-center justify-between p-3 bg-slate-950 rounded-xl border border-slate-800">
              <div>
                <span className="font-semibold text-white block">Emergency Audio Siren</span>
                <span className="text-[10px] text-slate-400">Play high pitch siren on critical OSHA hazards</span>
              </div>
              <button
                onClick={() => onUpdateNotifications({ emergencyAlerts: !notifications.emergencyAlerts })}
                className={`w-11 h-6 rounded-full transition-all relative ${
                  notifications.emergencyAlerts ? 'bg-cyan-600' : 'bg-slate-800'
                }`}
              >
                <div className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-all ${
                  notifications.emergencyAlerts ? 'right-1' : 'left-1'
                }`} />
              </button>
            </div>

            {/* Alert Sensitivity Selector with Sound Previews */}
            <div className="space-y-2 pt-1 border-t border-slate-800">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold text-slate-300">
                  Alert Sensitivity Level & Audio Tone
                </label>
                <span className="text-[10px] text-cyan-400 font-bold uppercase tracking-wider bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/30">
                  Current: {notifications.alertSensitivity}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(['high', 'medium', 'low'] as const).map((sens) => {
                  const isSelected = notifications.alertSensitivity === sens;
                  const isPlaying = activePlayingSound === sens;

                  const soundLabel =
                    sens === 'high'
                      ? 'Urgent Triple Siren'
                      : sens === 'medium'
                      ? 'Crisp Double Beep'
                      : 'Gentle Dual Chime';

                  return (
                    <div
                      key={sens}
                      onClick={() => handleSelectSensitivity(sens)}
                      className={`p-2.5 rounded-xl border transition-all cursor-pointer relative overflow-hidden flex flex-col justify-between ${
                        isSelected
                          ? 'bg-gradient-to-b from-slate-900 to-slate-950 border-cyan-500 ring-1 ring-cyan-500/50 text-white shadow-lg shadow-cyan-950/40'
                          : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className={`text-xs font-bold capitalize ${
                          sens === 'high' ? 'text-red-400' : sens === 'medium' ? 'text-amber-400' : 'text-emerald-400'
                        }`}>
                          {sens}
                        </span>

                        <button
                          type="button"
                          onClick={(e) => handleReplaySound(e, sens)}
                          title={`Listen to ${sens} alert sound`}
                          className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                            isPlaying
                              ? 'bg-cyan-500 text-slate-950 border-cyan-400 animate-pulse'
                              : isSelected
                              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 hover:bg-cyan-500/30'
                              : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                          }`}
                        >
                          <Volume2 className={`w-3.5 h-3.5 ${isPlaying ? 'animate-bounce' : ''}`} />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          isPlaying
                            ? 'bg-cyan-400 animate-ping'
                            : isSelected
                            ? 'bg-cyan-400'
                            : 'bg-slate-600'
                        }`} />
                        <span>{soundLabel}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-[10px] text-slate-400 italic pt-0.5">
                💡 Tip: Click any level above to listen to its custom audio tone preview.
              </p>
            </div>

            {/* Push Notification Test Trigger Section */}
            <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-3 mt-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-white text-xs block flex items-center gap-1.5">
                    <BellRing className="w-3.5 h-3.5 text-cyan-400" />
                    Push Notification Test
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Triggers a live push alert banner & plays selected audio tone
                  </span>
                </div>
              </div>

              {/* Push Notification Trigger Button */}
              <button
                type="button"
                onClick={handleTriggerTestPush}
                className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-gradient-to-r from-cyan-600 via-blue-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer border border-cyan-400/30 group"
              >
                <Send className="w-3.5 h-3.5 text-cyan-300 group-hover:translate-x-0.5 transition-transform" />
                <span>Send Test Push Notification</span>
              </button>

              {/* Simulated Mobile Push Banner Display */}
              {pushBanner && pushBanner.show && (
                <div className="bg-slate-900/95 border-2 border-cyan-500/80 p-3 rounded-xl shadow-2xl shadow-cyan-950/60 animate-bounce-short space-y-1.5 relative mt-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Logo className="w-4 h-4" />
                      <span className="font-bold text-xs text-white">GoCSPS Mobile</span>
                      <span className="text-[9px] bg-slate-800 text-slate-400 px-1.5 py-0.2 rounded border border-slate-700">
                        {pushBanner.time}
                      </span>
                    </div>

                    <button
                      onClick={() => setPushBanner((prev) => (prev ? { ...prev, show: false } : null))}
                      className="text-slate-400 hover:text-white p-0.5 rounded cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${
                      pushBanner.level === 'high' ? 'bg-red-500' : pushBanner.level === 'medium' ? 'bg-amber-400' : 'bg-emerald-400'
                    }`} />
                    {pushBanner.title}
                  </div>

                  <p className="text-[11px] text-slate-300 leading-snug">
                    {pushBanner.body}
                  </p>

                  <div className="pt-1 flex items-center justify-between text-[9px] text-slate-400 border-t border-slate-800/80">
                    {notifications.silenceNotifications ? (
                      <span className="flex items-center gap-1 text-amber-400 font-medium">
                        <VolumeX className="w-3 h-3" /> Audio Tone Muted (Silenced)
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-emerald-400 font-medium">
                        <Volume2 className="w-3 h-3" /> Audio Tone Played
                      </span>
                    )}
                    <span>
                      {pushBanner.nativeGranted ? 'Native Push Delivered' : 'In-App Mobile Banner'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 4. Data Sync & System Preferences */}
        <div className="bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-800 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
            <RefreshCw className="w-4 h-4" />
            Personal Data Synchronization
          </h3>

          <div className="space-y-3 text-xs">
            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between">
              <div>
                <span className="font-semibold text-white block">Cloud Backup Status</span>
                <span className="text-[10px] text-slate-400">
                  Last synced: {new Date(user.lastSynced).toLocaleTimeString()}
                </span>
              </div>
              <button
                onClick={onTriggerSync}
                disabled={syncState.isSyncing}
                className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs flex items-center gap-1 transition-all"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncState.isSyncing ? 'animate-spin' : ''}`} />
                {syncState.isSyncing ? 'Syncing...' : 'Sync Now'}
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Mobile Frame Simulation</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => onSetFrameMode('ios')}
                  className={`py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                    frameMode === 'ios' ? 'bg-cyan-600 text-white border-cyan-500' : 'bg-slate-950 text-slate-400 border-slate-800'
                  }`}
                >
                  iPhone (iOS)
                </button>
                <button
                  onClick={() => onSetFrameMode('android')}
                  className={`py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                    frameMode === 'android' ? 'bg-emerald-600 text-white border-emerald-500' : 'bg-slate-950 text-slate-400 border-slate-800'
                  }`}
                >
                  Android
                </button>
                <button
                  onClick={() => onSetFrameMode('responsive')}
                  className={`py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                    frameMode === 'responsive' ? 'bg-slate-700 text-white border-slate-600' : 'bg-slate-950 text-slate-400 border-slate-800'
                  }`}
                >
                  Fluid
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 5. Gemini API Key Auto-Rotation / Custom Keys */}
        <div className="bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-800 space-y-4 md:col-span-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            Gemini API Key Auto-Rotation & Paid / Custom Keys
          </h3>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            To prevent Free Tier daily rate limits (20 requests/day on Gemini 4 Hydrogen), you can enter one or more API keys (comma-separated). The system automatically rotates keys upon quota exhaustion so your inspections run continuously 100% of the time.
          </p>
          <form onSubmit={handleSaveApiKey} className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Custom Gemini API Key(s)</label>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={geminiKeys}
                  onChange={(e) => setGeminiKeys(e.target.value)}
                  placeholder="AIzaSy... (or comma-separated keys for auto-rotation)"
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 font-mono"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 shrink-0 transition-all"
                >
                  <Save className="w-3.5 h-3.5" />
                  {apiKeySaved ? 'Saved!' : 'Save Keys'}
                </button>
              </div>
            </div>
            {apiKeySaved && (
              <p className="text-[11px] text-emerald-400 font-medium flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> API keys saved successfully and ready for auto-rotation!
              </p>
            )}
          </form>
        </div>
      </div>

      {/* Account Logout Action */}
      <div className="pt-4 border-t border-slate-800 flex justify-end">
        <button
          onClick={onLogout}
          className="px-5 py-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-300 border border-red-500/30 text-xs font-bold transition-all flex items-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          Log Out of GoCSPS Platform
        </button>
      </div>
    </div>
  );
};
