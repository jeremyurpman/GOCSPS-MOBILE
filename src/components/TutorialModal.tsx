import React, { useState } from 'react';
import { 
  ShieldCheck, 
  Glasses, 
  Sparkles, 
  FolderLock, 
  Home, 
  Image as ImageIcon, 
  Bot, 
  Settings, 
  ArrowRight, 
  CheckCircle2,
  X,
  Zap,
  Building
} from 'lucide-react';

interface TutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
  userName?: string;
}

export const TutorialModal: React.FC<TutorialModalProps> = ({ isOpen, onClose, userName }) => {
  const [step, setStep] = useState<number>(1);

  if (!isOpen) return null;

  const totalSteps = 4;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl p-6 sm:p-8 text-slate-100 overflow-hidden">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-all cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header Progress */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-white">GoCSPS Welcome Guide</h3>
              <p className="text-[11px] text-slate-400">Step {step} of {totalSteps}</p>
            </div>
          </div>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === step ? 'w-6 bg-cyan-500' : 'w-2 bg-slate-800'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Step 1: Main Goal & Welcome */}
        {step === 1 && (
          <div className="space-y-4 animate-in fade-in duration-300">
            <div className="text-center py-4">
              <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-gradient-to-tr from-cyan-600 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-cyan-500/30">
                <Sparkles className="w-8 h-8" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white">
                Welcome{userName ? `, ${userName}` : ''}!
              </h2>
              <p className="text-xs sm:text-sm text-cyan-300 font-medium mt-1">
                Your AI-Powered AR Safety Inspection Platform
              </p>
            </div>

            <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-3 text-xs text-slate-300">
              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <strong className="text-white block mb-0.5">Our Main Goal</strong>
                  <p className="text-slate-400 leading-relaxed">
                    Protecting industrial workers, enforcing rigorous OSHA & ISO compliance, and eliminating workplace hazards in real-time through AR smart glasses and advanced AI audits.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <FolderLock className="w-4 h-4" />
                </div>
                <div>
                  <strong className="text-white block mb-0.5">100% Blank Slate & Cloud Secure</strong>
                  <p className="text-slate-400 leading-relaxed">
                    Your gallery starts completely blank. Every photo, 4K video, and inspection report you capture or upload is permanently secured in your encrypted cloud vault across all your devices.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Home Tab & AR Glasses */}
        {step === 2 && (
          <div className="space-y-4 animate-in fade-in duration-300">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-cyan-600/20 text-cyan-400 border border-cyan-500/30 flex items-center justify-center">
                <Home className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-white">Home Tab & AR Glasses HUD</h3>
                <p className="text-xs text-slate-400">Live hardware telemetry and quick capture</p>
              </div>
            </div>

            <div className="space-y-3 text-xs text-slate-300">
              <div className="p-3.5 bg-slate-950/60 border border-slate-800 rounded-xl flex items-start gap-3">
                <Glasses className="w-5 h-5 text-cyan-400 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block mb-0.5">Pair Smart AR Glasses</strong>
                  <p className="text-slate-400">Connect via Bluetooth 5.3 or Wi-Fi to stream live HUD feeds, snap photos instantly, and record 4K video walkthroughs.</p>
                </div>
              </div>
              <div className="p-3.5 bg-slate-950/60 border border-slate-800 rounded-xl flex items-start gap-3">
                <Zap className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block mb-0.5">Emergency & HUD Controls</strong>
                  <p className="text-slate-400">Trigger emergency safety broadcasts, adjust HUD brightness, and review real-time compliance meters directly from home.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 3: AI Safety Inspector Tab */}
        {step === 3 && (
          <div className="space-y-4 animate-in fade-in duration-300">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-purple-600/20 text-purple-400 border border-purple-500/30 flex items-center justify-center">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-white">AI Safety Inspector Tab</h3>
                <p className="text-xs text-slate-400">1-to-1 Argus AI hazard & compliance audits</p>
              </div>
            </div>

            <div className="space-y-3 text-xs text-slate-300">
              <div className="p-3.5 bg-slate-950/60 border border-slate-800 rounded-xl flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-purple-400 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block mb-0.5">Upload Photos or 4K Videos</strong>
                  <p className="text-slate-400">Upload media or select from your gallery to run deep safety audits. Argus AI analyzes every frame for OSHA violations, PPE gaps, and risk levels.</p>
                </div>
              </div>
              <div className="p-3.5 bg-slate-950/60 border border-slate-800 rounded-xl flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block mb-0.5">1-to-1 Data Fidelity</strong>
                  <p className="text-slate-400">Every detected hazard, corrective action, and ISO/OSHA reference is returned precisely as generated—ready for PDF, Excel, or CSV export.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 4: Gallery & Settings Tabs */}
        {step === 4 && (
          <div className="space-y-4 animate-in fade-in duration-300">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center">
                <ImageIcon className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-white">Gallery Vault & Settings</h3>
                <p className="text-xs text-slate-400">Your records and account preferences</p>
              </div>
            </div>

            <div className="space-y-3 text-xs text-slate-300">
              <div className="p-3.5 bg-slate-950/60 border border-slate-800 rounded-xl flex items-start gap-3">
                <FolderLock className="w-5 h-5 text-cyan-400 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block mb-0.5">Gallery Vault</strong>
                  <p className="text-slate-400">Manage all your saved inspection captures, filter by risk level, search hazards, and export professional reports.</p>
                </div>
              </div>
              <div className="p-3.5 bg-slate-950/60 border border-slate-800 rounded-xl flex items-start gap-3">
                <Settings className="w-5 h-5 text-slate-400 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block mb-0.5">Settings & Cloud Sync</strong>
                  <p className="text-slate-400">Configure alert volumes, sync status, and account profile details backed securely by Firebase.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer Navigation Buttons */}
        <div className="flex items-center justify-between mt-6 pt-4 border-t border-slate-800">
          {step > 1 ? (
            <button
              onClick={() => setStep(step - 1)}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-all cursor-pointer"
            >
              Back
            </button>
          ) : (
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800/50 hover:bg-slate-800 text-slate-400 text-xs font-semibold transition-all cursor-pointer"
            >
              Skip Tutorial
            </button>
          )}

          {step < totalSteps ? (
            <button
              onClick={() => setStep(step + 1)}
              className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition-all shadow-lg shadow-cyan-500/25 flex items-center gap-2 cursor-pointer"
            >
              <span>Next</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold transition-all shadow-lg shadow-cyan-500/30 flex items-center gap-2 cursor-pointer"
            >
              <span>Start Inspecting</span>
              <CheckCircle2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
