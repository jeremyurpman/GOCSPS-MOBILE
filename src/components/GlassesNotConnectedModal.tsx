import React from 'react';
import { Glasses, Bluetooth, AlertTriangle, X, RefreshCw, Zap } from 'lucide-react';

interface GlassesNotConnectedModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConnectBluetooth: () => void;
}

export const GlassesNotConnectedModal: React.FC<GlassesNotConnectedModalProps> = ({
  isOpen,
  onClose,
  onConnectBluetooth,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl relative overflow-hidden">
        {/* Glow accent */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="flex justify-between items-start border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <Glasses className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                AR Glasses Not Connected
              </h3>
              <p className="text-xs text-slate-400">BLE 5.3 & 5.8GHz Wi-Fi Hardware Offline</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-2 text-xs text-slate-300">
          <p>
            You cannot capture photos or record HD video frames because your <strong>GoCSPS Vision Pro</strong> glasses are currently disconnected or out of Bluetooth range.
          </p>
          <div className="flex items-center gap-2 text-[11px] text-cyan-300 pt-1">
            <Bluetooth className="w-4 h-4 text-blue-400" />
            <span>Ensure your Bluetooth is turned on and paired with the device.</span>
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-2">
          <button
            onClick={() => {
              onConnectBluetooth();
              onClose();
            }}
            className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-slate-950 shadow-lg shadow-cyan-500/20 transition-all flex items-center justify-center gap-2 active:scale-95"
          >
            <Bluetooth className="w-4 h-4" />
            <span>Connect Glasses via Bluetooth Now</span>
          </button>

          <button
            onClick={onClose}
            className="w-full py-2 px-4 rounded-xl font-semibold text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
