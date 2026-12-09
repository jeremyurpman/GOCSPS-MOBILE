import React from 'react';
import { AlertTriangle, Coins, ArrowRight, X } from 'lucide-react';

interface InsufficientCreditsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenRefill: () => void;
  requiredCredits: number;
  currentCredits: number;
}

export const InsufficientCreditsModal: React.FC<InsufficientCreditsModalProps> = ({
  isOpen,
  onClose,
  onOpenRefill,
  requiredCredits,
  currentCredits,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl p-6 sm:p-7 text-slate-100 overflow-hidden">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-all cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header Icon */}
        <div className="text-center mb-6">
          <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shadow-lg shadow-amber-500/20">
            <Coins className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">You do not have enough credits</h2>
          <p className="text-xs text-slate-400 mt-1">
            This AI inspection requires <strong className="text-amber-400">{requiredCredits} credits</strong>, but you currently have <strong className="text-cyan-400">{currentCredits} credits</strong> remaining.
          </p>
        </div>

        <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-2xl mb-6 space-y-2 text-xs text-slate-300">
          <div className="flex justify-between">
            <span className="text-slate-400">Required Credits:</span>
            <span className="font-bold text-amber-400">{requiredCredits} Credits</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Your Balance:</span>
            <span className="font-bold text-cyan-400">{currentCredits} Credits</span>
          </div>
          <div className="flex justify-between pt-2 border-t border-slate-800 font-bold">
            <span className="text-slate-300">Credits Needed:</span>
            <span className="text-red-400">{Math.max(0, requiredCredits - currentCredits)} Credits</span>
          </div>
        </div>

        {/* Buttons */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenRefill();
            }}
            className="w-full py-3 px-4 rounded-xl font-bold text-xs sm:text-sm bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white shadow-lg shadow-cyan-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Refill Credits</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 px-4 rounded-xl font-semibold text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
