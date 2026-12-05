import React from 'react';
import { Wifi, Battery, Signal } from 'lucide-react';
import { FrameMode } from '../types';

interface MobileDeviceFrameProps {
  mode: FrameMode;
  children: React.ReactNode;
}

export const MobileDeviceFrame: React.FC<MobileDeviceFrameProps> = ({ mode, children }) => {
  if (mode === 'responsive') {
    return <div className="min-h-screen bg-slate-950 text-slate-100">{children}</div>;
  }

  const isIos = mode === 'ios';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-2 sm:p-6 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950">
      {/* Smartphone Outer Shell */}
      <div className={`w-full max-w-md bg-slate-900 rounded-[42px] border-[10px] sm:border-[12px] ${
        isIos ? 'border-slate-800 shadow-cyan-900/10' : 'border-slate-800 shadow-emerald-900/10'
      } shadow-2xl relative overflow-hidden flex flex-col h-[92vh] max-h-[850px]`}>
        
        {/* Top Notch / Camera Bar */}
        <div className="bg-slate-950 px-6 py-2.5 flex items-center justify-between text-[11px] font-semibold text-slate-300 border-b border-slate-800/60 select-none z-30">
          {/* Time */}
          <span>9:41</span>

          {/* Notch or Camera Hole */}
          {isIos ? (
            <div className="w-24 h-4 bg-slate-900 rounded-full border border-slate-800/80 flex items-center justify-center">
              <div className="w-2 h-2 rounded-full bg-slate-950 mr-2" />
              <div className="w-3 h-1 rounded-full bg-slate-950" />
            </div>
          ) : (
            <div className="w-3.5 h-3.5 rounded-full bg-slate-950 border border-slate-800" />
          )}

          {/* Status Icons */}
          <div className="flex items-center gap-1.5 text-slate-300">
            <Signal className="w-3 h-3" />
            <Wifi className="w-3 h-3 text-cyan-400" />
            <div className="flex items-center gap-0.5 text-[10px] font-mono text-emerald-400">
              <Battery className="w-3.5 h-3.5" />
              <span>98%</span>
            </div>
          </div>
        </div>

        {/* Scrollable Mobile Screen Canvas */}
        <div className="flex-1 overflow-y-auto relative bg-slate-950 flex flex-col">
          {children}
        </div>

        {/* Bottom Home Indicator Bar for iOS / Gesture Bar */}
        <div className="bg-slate-950 py-1.5 flex justify-center border-t border-slate-900/80 z-30">
          <div className="w-28 h-1 bg-slate-700 rounded-full" />
        </div>
      </div>
    </div>
  );
};
