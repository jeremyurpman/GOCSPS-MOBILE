import React from 'react';
import { 
  Bluetooth, 
  Wifi, 
  Glasses, 
  RefreshCw, 
  Smartphone, 
  ShieldCheck, 
  BatteryCharging, 
  Crown,
  Lock,
  LogOut,
  UserCheck
} from 'lucide-react';
import { User, ARGlassesDevice, FrameMode, SyncState } from '../types';
import { Logo } from './Logo';

interface HeaderBarProps {
  user: User | null;
  glasses: ARGlassesDevice;
  frameMode: FrameMode;
  onSetFrameMode: (mode: FrameMode) => void;
  onOpenGlassesManager: () => void;
  onOpenPaywall: () => void;
  onTriggerSync: () => void;
  syncState: SyncState;
  onLogout: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  user,
  glasses,
  frameMode,
  onSetFrameMode,
  onOpenGlassesManager,
  onOpenPaywall,
  onTriggerSync,
  syncState,
  onLogout,
}) => {
  return (
    <header className="bg-slate-900/90 backdrop-blur-md text-white border-b border-slate-800 sticky top-0 z-40 px-2.5 py-2 sm:px-4">
      <div className="flex items-center justify-between gap-1.5 sm:gap-3 max-w-7xl mx-auto w-full">
        {/* Brand & App Title */}
        <div className="flex items-center gap-2 shrink-0">
          <Logo className="w-8 h-8 sm:w-9 sm:h-9" />
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <span className="font-bold tracking-tight text-sm sm:text-base bg-gradient-to-r from-white via-slate-100 to-cyan-300 bg-clip-text text-transparent">
                GoCSPS
              </span>
              <span className="hidden min-[420px]:inline-block text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                Mobile
              </span>
            </div>
            <p className="text-[10px] text-slate-400 hidden md:block">AI Safety & AR Glasses System</p>
          </div>
        </div>

        {/* Status Indicators & Controls */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 min-w-0">
          {/* AR Glasses Connection Quick Badge */}
          <button
            onClick={onOpenGlassesManager}
            className={`flex items-center gap-1 text-xs px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg border transition-all shrink-0 cursor-pointer ${
              glasses.connected
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                : 'bg-slate-800/90 border-slate-700 text-slate-300 hover:border-cyan-500/50'
            }`}
            title="AR Glasses Status - Click to scan Bluetooth & Wi-Fi"
          >
            <Glasses className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${glasses.connected ? 'text-cyan-400' : 'text-slate-400'}`} />
            {glasses.connected ? (
              <div className="flex items-center gap-1 text-[11px]">
                <span className="font-medium truncate max-w-[70px] sm:max-w-[120px]">
                  {glasses.name}
                </span>
                <span className="text-emerald-400 font-semibold text-[10px]">{glasses.batteryLevel}%</span>
              </div>
            ) : (
              <span className="text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 px-1.5 py-0.5 rounded-full flex items-center gap-1">
                <Bluetooth className="w-2.5 h-2.5 text-blue-400" />
                <span>Connect</span>
              </span>
            )}
          </button>

          {/* Sync Button */}
          <button
            onClick={onTriggerSync}
            disabled={syncState.isSyncing}
            className="flex items-center gap-1 text-xs px-1.5 py-1 sm:px-2 sm:py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition-all disabled:opacity-50 shrink-0 cursor-pointer"
            title="Synchronize Personal Data & Cloud Gallery"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncState.isSyncing ? 'animate-spin text-cyan-400' : ''}`} />
            <span className="hidden md:inline text-[11px]">
              {syncState.isSyncing ? 'Syncing' : 'Sync'}
            </span>
          </button>

          {/* Subscription Tier Badge */}
          {user && (
            <button
              onClick={onOpenPaywall}
              className={`flex items-center gap-1 text-xs px-1.5 py-1 sm:px-2.5 sm:py-1.5 rounded-lg border font-medium transition-all shrink-0 cursor-pointer ${
                user.subscribed
                  ? 'bg-gradient-to-r from-amber-500/20 to-yellow-500/20 border-amber-500/40 text-amber-300 hover:border-amber-400'
                  : 'bg-red-500/10 border-red-500/30 text-red-300 hover:bg-red-500/20'
              }`}
              title="Subscription Status - Click to upgrade or view billing"
            >
              {user.subscribed ? (
                <>
                  <Crown className="w-3.5 h-3.5 text-amber-400 fill-amber-400/20" />
                  <span className="hidden sm:inline text-[11px]">{user.plan}</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-red-400" />
                  <span className="hidden sm:inline text-[11px]">Pro</span>
                </>
              )}
            </button>
          )}

          {/* Frame View Toggle Selector */}
          <div className="hidden md:flex items-center bg-slate-800/80 p-0.5 rounded-lg border border-slate-700 text-slate-400 text-xs shrink-0">
            <button
              onClick={() => onSetFrameMode('ios')}
              className={`px-1.5 py-0.5 rounded transition-all text-[10px] font-medium ${
                frameMode === 'ios' ? 'bg-cyan-600 text-white shadow' : 'hover:text-slate-200'
              }`}
            >
              iOS
            </button>
            <button
              onClick={() => onSetFrameMode('android')}
              className={`px-1.5 py-0.5 rounded transition-all text-[10px] font-medium ${
                frameMode === 'android' ? 'bg-emerald-600 text-white shadow' : 'hover:text-slate-200'
              }`}
            >
              Android
            </button>
            <button
              onClick={() => onSetFrameMode('responsive')}
              className={`px-1.5 py-0.5 rounded transition-all text-[10px] font-medium ${
                frameMode === 'responsive' ? 'bg-slate-700 text-white shadow' : 'hover:text-slate-200'
              }`}
            >
              Fluid
            </button>
          </div>

          {/* User Profile & Logout - Always visible at right edge */}
          {user ? (
            <div className="flex items-center gap-1 pl-1 sm:pl-1.5 border-l border-slate-800 shrink-0">
              <div
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-tr from-cyan-600 to-blue-600 overflow-hidden border border-slate-600 flex items-center justify-center text-xs font-bold text-white uppercase shrink-0 shadow-sm"
                title={`${user.name} (${user.role}) - ${user.email}`}
              >
                {user.avatarUrl ? (
                  <img src={user.avatarUrl} alt={user.name} className="w-full h-full object-cover" />
                ) : (
                  user.name.charAt(0)
                )}
              </div>
              <button
                onClick={onLogout}
                title="Log Out of GoCSPS"
                className="p-1 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
};
