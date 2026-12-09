import React from 'react';
import { 
  Glasses, 
  Scan, 
  Upload, 
  ShieldCheck, 
  AlertTriangle, 
  CheckCircle2, 
  ArrowRight, 
  Sparkles, 
  Camera, 
  RefreshCw, 
  Battery, 
  Bluetooth, 
  Wifi, 
  Activity,
  Layers,
  FileCheck
} from 'lucide-react';
import { User, ARGlassesDevice, GalleryItem, NavTab } from '../types';
import { isVideoGalleryItem, SAFE_PHOTO_URL } from '../utils/galleryUtils';

interface HomeTabProps {
  user: User;
  glasses: ARGlassesDevice;
  gallery: GalleryItem[];
  onNavigateTab: (tab: NavTab) => void;
  onOpenGlassesManager: () => void;
  onOpenPaywall: () => void;
  onQuickCaptureFromGlasses: () => void;
}

export const HomeTab: React.FC<HomeTabProps> = ({
  user,
  glasses,
  gallery,
  onNavigateTab,
  onOpenGlassesManager,
  onOpenPaywall,
  onQuickCaptureFromGlasses,
}) => {
  // Compute overall safety metrics from gallery
  const itemsWithScore = gallery.filter((i) => i.safetyScore !== undefined);
  const avgSafetyScore = itemsWithScore.length > 0
    ? Math.round(itemsWithScore.reduce((acc, i) => acc + (i.safetyScore || 0), 0) / itemsWithScore.length)
    : 92;

  const totalHazardsFound = gallery.reduce(
    (acc, item) => acc + (item.analysisData?.detectedHazards?.length || 0),
    0
  );

  const criticalViolations = gallery.reduce(
    (acc, item) =>
      acc +
      (item.analysisData?.detectedHazards?.filter((h) => h.severity === 'CRITICAL').length || 0),
    0
  );

  return (
    <div className="space-y-4 sm:space-y-5 pb-6 animate-fade-in">
      {/* AR Glasses Connection Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950/80 p-4 rounded-2xl border border-cyan-500/30 shadow-lg relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/10 rounded-full blur-2xl pointer-events-none" />
        
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 relative z-10">
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-2xl border flex items-center justify-center shadow-md ${
              glasses.connected
                ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-300'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}>
              <Glasses className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-extrabold text-base text-white">
                  {glasses.connected ? glasses.name : 'No Devices Connected'}
                </h2>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1 border ${
                  glasses.connected
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                }`}>
                  {glasses.connected ? (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                      Active HUD
                    </>
                  ) : (
                    'Disconnected'
                  )}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-400 mt-0.5">
                {glasses.connected ? (
                  <>
                    <span className="flex items-center gap-1 text-slate-300">
                      <Bluetooth className="w-3.5 h-3.5 text-blue-400" /> BLE 5.3
                    </span>
                    <span className="flex items-center gap-1 text-slate-300">
                      <Wifi className="w-3.5 h-3.5 text-cyan-400" /> 5.8GHz Direct
                    </span>
                    <span className="flex items-center gap-1 text-emerald-400 font-medium">
                      <Battery className="w-3.5 h-3.5" /> {glasses.batteryLevel}%
                    </span>
                  </>
                ) : (
                  <span className="text-slate-400 text-xs">
                    Search vicinity for GoCSPS Vision Pro or smart eyewear via Bluetooth
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {glasses.connected ? (
              <>
                <button
                  onClick={onQuickCaptureFromGlasses}
                  className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold shadow-md shadow-cyan-500/20 transition-all flex items-center justify-center gap-1.5 active:scale-95"
                >
                  <Camera className="w-4 h-4" />
                  Snap AR Frame
                </button>
                <button
                  onClick={onOpenGlassesManager}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-all"
                >
                  Controls
                </button>
              </>
            ) : (
              <button
                onClick={onOpenGlassesManager}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-slate-950 text-xs font-extrabold shadow-lg shadow-cyan-500/20 transition-all flex items-center justify-center gap-2 active:scale-95"
              >
                <Bluetooth className="w-4 h-4" />
                <span>Search Bluetooth Devices</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Safety Inspector Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Safety Score Metric */}
        <div className="bg-slate-900/90 p-3.5 rounded-2xl border border-slate-800 relative overflow-hidden">
          <div className="text-[11px] font-semibold text-slate-400 flex items-center justify-between">
            <span>Overall Site Safety</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-white mt-1 flex items-baseline gap-1">
            <span className={avgSafetyScore >= 85 ? 'text-emerald-400' : 'text-amber-400'}>
              {avgSafetyScore}%
            </span>
            <span className="text-[10px] font-normal text-slate-400">OSHA Rating</span>
          </div>
          <div className="text-[10px] text-emerald-300/80 mt-1 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Passing Standards
          </div>
        </div>

        {/* Total Scans Metric */}
        <div className="bg-slate-900/90 p-3.5 rounded-2xl border border-slate-800">
          <div className="text-[11px] font-semibold text-slate-400 flex items-center justify-between">
            <span>Total AI Inspections</span>
            <Layers className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
            {gallery.length}
          </div>
          <div className="text-[10px] text-cyan-300/80 mt-1">
            Photos & AI Reports
          </div>
        </div>

        {/* Total Hazards Identified */}
        <div className="bg-slate-900/90 p-3.5 rounded-2xl border border-slate-800">
          <div className="text-[11px] font-semibold text-slate-400 flex items-center justify-between">
            <span>Detected Hazards</span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-amber-400 mt-1">
            {totalHazardsFound}
          </div>
          <div className="text-[10px] text-amber-300/80 mt-1">
            {criticalViolations > 0 ? `${criticalViolations} Critical Violations` : 'All Hazards Logged'}
          </div>
        </div>

        {/* Sync Status */}
        <div className="bg-slate-900/90 p-3.5 rounded-2xl border border-slate-800">
          <div className="text-[11px] font-semibold text-slate-400 flex items-center justify-between">
            <span>Personal Data Sync</span>
            <RefreshCw className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-xs font-bold text-slate-200 mt-2 truncate">
            {user.company}
          </div>
          <div className="text-[10px] text-indigo-300 mt-1">
            Cloud Backup Active
          </div>
        </div>
      </div>

      {/* Main AI Inspector Banner / Launch Action */}
      <div className="bg-gradient-to-br from-indigo-950 via-slate-900 to-cyan-950 p-5 rounded-2xl border border-indigo-500/30 shadow-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1 max-w-lg">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
              <Sparkles className="w-3 h-3 text-cyan-400" />
              Gemini Vision AI Safety Engine
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-white">
              Launch AI Visual Safety Inspection
            </h3>
            <p className="text-xs text-slate-300">
              Upload site photos or select captured AR Glasses frames to run automated OSHA violation breakdowns, PPE compliance checks, and hazard risk scores.
            </p>
          </div>

          <button
            onClick={() => onNavigateTab('ai')}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-extrabold text-xs sm:text-sm shadow-xl shadow-cyan-500/25 transition-all flex items-center justify-center gap-2 active:scale-95"
          >
            <Scan className="w-5 h-5" />
            <span>Open AI Inspector</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Recent Safety Inspections Stream */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            Recent Safety Hazard Logs & Exports
          </h3>
          <button
            onClick={() => onNavigateTab('gallery')}
            className="text-xs text-cyan-400 hover:underline font-semibold"
          >
            View Gallery ({gallery.length})
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {gallery.slice(0, 4).map((item) => (
            <div
              key={item.id}
              onClick={() => onNavigateTab('gallery')}
              className="bg-slate-900/90 p-3 rounded-xl border border-slate-800 hover:border-slate-700 cursor-pointer transition-all flex gap-3 items-center group"
            >
              <div className="w-16 h-16 rounded-lg overflow-hidden bg-slate-950 flex-shrink-0 border border-slate-800 relative">
                {isVideoGalleryItem(item) && !item.thumbnailUrl ? (
                  <video
                    src={item.url}
                    muted
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={item.thumbnailUrl || item.url || SAFE_PHOTO_URL}
                    alt={item.title}
                    onError={(e) => {
                      const target = e.currentTarget as HTMLImageElement;
                      if (!target.dataset.fallbackApplied) {
                        target.dataset.fallbackApplied = '1';
                        target.src = SAFE_PHOTO_URL;
                      }
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-all"
                  />
                )}
                {item.riskLevel && (
                  <span className={`absolute top-1 left-1 text-[8px] font-bold px-1 rounded text-white ${
                    item.riskLevel === 'CRITICAL' || item.riskLevel === 'HIGH' ? 'bg-red-600' : 'bg-emerald-600'
                  }`}>
                    {item.safetyScore}%
                  </span>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <h4 className="font-semibold text-xs text-white truncate">{item.title}</h4>
                  <span className="text-[9px] text-slate-400 font-mono">
                    {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                  {item.analysisData?.summary || 'Captured via GoCSPS Mobile'}
                </p>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="text-[9px] bg-slate-800 text-cyan-300 px-1.5 py-0.2 rounded border border-slate-700">
                    {item.source === 'ar_glasses' ? 'AR Glasses' : item.source === 'ai_export' ? 'AI Export' : 'Upload'}
                  </span>
                  {item.riskLevel && (
                    <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                      item.riskLevel === 'CRITICAL' ? 'bg-red-500/20 text-red-300' :
                      item.riskLevel === 'HIGH' ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
                    }`}>
                      {item.riskLevel}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
