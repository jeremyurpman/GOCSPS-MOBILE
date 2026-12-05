import React, { useState } from 'react';
import { 
  X, 
  Bluetooth, 
  Wifi, 
  Glasses, 
  Battery, 
  Radio, 
  Camera, 
  Video, 
  Sliders, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle,
  Zap,
  Eye
} from 'lucide-react';
import { ARGlassesDevice, GalleryItem } from '../types';

interface ARGlassesManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  glasses: ARGlassesDevice;
  onUpdateGlasses: (updated: Partial<ARGlassesDevice>) => void;
  onCapturePhoto: () => void;
  onToggleRecord: () => void;
  onOpenScanner?: () => void;
  onDisconnectGlasses?: () => void;
}

export const ARGlassesManagerModal: React.FC<ARGlassesManagerModalProps> = ({
  isOpen,
  onClose,
  glasses,
  onUpdateGlasses,
  onCapturePhoto,
  onToggleRecord,
  onOpenScanner,
  onDisconnectGlasses,
}) => {
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'status' | 'bluetooth' | 'wifi' | 'hud'>('status');

  if (!isOpen) return null;

  const handleScanBluetooth = () => {
    if (onOpenScanner) {
      onOpenScanner();
      onClose();
    } else {
      setIsScanning(true);
      setTimeout(() => {
        setIsScanning(false);
        onUpdateGlasses({
          name: 'GoCSPS Vision Pro (v2.4)',
          connected: true,
          connectionType: glasses.connectionType === 'wifi' ? 'both' : 'bluetooth',
          batteryLevel: 94,
          signalStrength: 96,
        });
      }, 1800);
    }
  };

  const handleToggleWifi = () => {
    if (glasses.connectionType === 'wifi' || glasses.connectionType === 'both') {
      onUpdateGlasses({
        connectionType: glasses.connectionType === 'both' ? 'bluetooth' : 'disconnected',
        isStreaming: false,
      });
    } else {
      onUpdateGlasses({
        connectionType: glasses.connectionType === 'bluetooth' ? 'both' : 'wifi',
        isStreaming: true,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-4 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300">
              <Glasses className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                {glasses.name}
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${
                  glasses.connected 
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' 
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                }`}>
                  {glasses.connected ? 'ONLINE' : 'OFFLINE'}
                </span>
              </h3>
              <p className="text-xs text-slate-400">Bluetooth (BLE 5.3) & 5.8GHz Wi-Fi AR Hardware</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800 bg-slate-950/50 p-1 gap-1 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('status')}
            className={`flex-1 py-2 rounded-lg transition-all ${
              activeTab === 'status' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Live HUD Feed
          </button>
          <button
            onClick={() => setActiveTab('bluetooth')}
            className={`flex-1 py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'bluetooth' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Bluetooth className="w-3.5 h-3.5" />
            Bluetooth
          </button>
          <button
            onClick={() => setActiveTab('wifi')}
            className={`flex-1 py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'wifi' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Wifi className="w-3.5 h-3.5" />
            Wi-Fi Direct
          </button>
          <button
            onClick={() => setActiveTab('hud')}
            className={`flex-1 py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'hud' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            HUD Setup
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {/* Live HUD Stream Tab */}
          {activeTab === 'status' && (
            <div className="space-y-3">
              {/* Camera Live Stream View */}
              <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800 aspect-video group">
                <img
                  src="https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=800&q=80"
                  alt="AR Glasses Live Feed"
                  className="w-full h-full object-cover"
                />
                
                {/* HUD Crosshair Reticle & Telemetry */}
                <div className="absolute inset-0 pointer-events-none p-3 flex flex-col justify-between bg-gradient-to-t from-black/80 via-transparent to-black/60">
                  {/* Top HUD Telemetry */}
                  <div className="flex justify-between items-start text-[11px] font-mono text-cyan-300 drop-shadow">
                    <div className="flex items-center gap-2 bg-slate-950/70 px-2 py-1 rounded border border-cyan-500/30">
                      <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                      <span>AR LIVE 1080P</span>
                    </div>
                    <div className="flex items-center gap-2 bg-slate-950/70 px-2 py-1 rounded border border-cyan-500/30">
                      <span>BATTERY: {glasses.batteryLevel}%</span>
                      <span>RSSI: -58dBm</span>
                    </div>
                  </div>

                  {/* Reticle Overlay */}
                  <div className="self-center my-auto relative w-20 h-20 border border-cyan-400/40 rounded-full flex items-center justify-center">
                    <div className="w-2 h-2 bg-cyan-400 rounded-full" />
                    <div className="absolute inset-x-0 h-px bg-cyan-400/30" />
                    <div className="absolute inset-y-0 w-px bg-cyan-400/30" />
                  </div>

                  {/* Bottom Bounding Box HUD Alert */}
                  <div className="bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-xs px-2.5 py-1.5 rounded-lg flex items-center justify-between backdrop-blur-md">
                    <span className="flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-emerald-400" />
                      <span>AI Target Lock: Scaffolding Zone Alpha</span>
                    </span>
                    <span className="text-[10px] font-mono text-emerald-300">98% Match</span>
                  </div>
                </div>

                {/* Controls Bar over Camera Feed */}
                <div className="absolute bottom-3 right-3 flex items-center gap-2 z-10">
                  <button
                    onClick={onCapturePhoto}
                    className="p-2.5 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold shadow-lg shadow-cyan-500/40 transition-all active:scale-95"
                    title="Snap 4K Photo from AR Glasses"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                  <button
                    onClick={onToggleRecord}
                    className={`p-2.5 rounded-full text-white font-bold shadow-lg transition-all active:scale-95 ${
                      glasses.recordingActive ? 'bg-red-600 animate-pulse' : 'bg-slate-800 hover:bg-slate-700'
                    }`}
                    title="Record Video from AR Glasses"
                  >
                    <Video className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Hardware Quick Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 text-center">
                  <div className="text-[10px] text-slate-400">Bluetooth</div>
                  <div className="text-xs font-bold text-blue-400 mt-0.5">
                    {glasses.connectionType === 'bluetooth' || glasses.connectionType === 'both' ? 'Connected' : 'Off'}
                  </div>
                </div>
                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 text-center">
                  <div className="text-[10px] text-slate-400">5.8GHz Wi-Fi</div>
                  <div className="text-xs font-bold text-cyan-400 mt-0.5">
                    {glasses.connectionType === 'wifi' || glasses.connectionType === 'both' ? 'Streaming' : 'Idle'}
                  </div>
                </div>
                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 text-center">
                  <div className="text-[10px] text-slate-400">Battery</div>
                  <div className="text-xs font-bold text-emerald-400 mt-0.5 flex items-center justify-center gap-1">
                    <Battery className="w-3 h-3" />
                    {glasses.batteryLevel}%
                  </div>
                </div>
                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 text-center">
                  <div className="text-[10px] text-slate-400">Firmware</div>
                  <div className="text-xs font-bold text-slate-300 mt-0.5">{glasses.firmwareVersion}</div>
                </div>
              </div>
            </div>
          )}

          {/* Bluetooth Tab */}
          {activeTab === 'bluetooth' && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between">
                <div>
                  <h4 className="font-semibold text-xs text-white">Bluetooth Low Energy (BLE 5.3)</h4>
                  <p className="text-[11px] text-slate-400">Used for low-latency telemetry, HUD commands & sensor data</p>
                </div>
                <button
                  onClick={handleScanBluetooth}
                  disabled={isScanning}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-all"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                  {isScanning ? 'Scanning...' : 'Pair Device'}
                </button>
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase text-slate-400">Discovered AR Devices</span>
                <div className="bg-slate-950 rounded-xl border border-slate-800 divide-y divide-slate-800/80">
                  <div className="p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Radio className="w-4 h-4 text-blue-400 animate-pulse" />
                      <div>
                        <div className="text-xs font-bold text-white">GoCSPS Vision Pro (v2.4)</div>
                        <div className="text-[10px] text-slate-400">MAC: 7E:44:02:91:B8 • Signal -58 dBm</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded border border-emerald-500/30">
                      PAIRED
                    </span>
                  </div>

                  <div className="p-3 flex items-center justify-between opacity-60">
                    <div className="flex items-center gap-2.5">
                      <Radio className="w-4 h-4 text-slate-500" />
                      <div>
                        <div className="text-xs font-bold text-slate-300">GoCSPS Lite Glasses #082</div>
                        <div className="text-[10px] text-slate-500">MAC: 3F:12:9A:88:C1 • Signal -82 dBm</div>
                      </div>
                    </div>
                    <button className="text-[10px] text-cyan-400 hover:underline">Pair</button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Wi-Fi Tab */}
          {activeTab === 'wifi' && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between">
                <div>
                  <h4 className="font-semibold text-xs text-white">5.8GHz Wi-Fi Direct Video Stream</h4>
                  <p className="text-[11px] text-slate-400">High bandwidth channel for 4K video frames to AI Inspector</p>
                </div>
                <button
                  onClick={handleToggleWifi}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    glasses.connectionType === 'wifi' || glasses.connectionType === 'both'
                      ? 'bg-red-500/20 text-red-300 border border-red-500/30 hover:bg-red-500/30'
                      : 'bg-cyan-600 hover:bg-cyan-500 text-white'
                  }`}
                >
                  {glasses.connectionType === 'wifi' || glasses.connectionType === 'both' ? 'Disconnect Stream' : 'Enable 5.8GHz Stream'}
                </button>
              </div>

              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-800 text-slate-300">
                  <span>Glasses IP Address</span>
                  <span className="font-mono text-cyan-300">{glasses.ipAddress}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-800 text-slate-300">
                  <span>Stream Quality</span>
                  <span className="font-semibold text-emerald-400">1080p @ 60FPS</span>
                </div>
                <div className="flex justify-between py-1 text-slate-300">
                  <span>Latency</span>
                  <span className="font-mono text-cyan-300">18ms Ultra-Low Latency</span>
                </div>
              </div>
            </div>
          )}

          {/* HUD Setup Tab */}
          {activeTab === 'hud' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  HUD Lens Brightness: {glasses.hudBrightness}%
                </label>
                <input
                  type="range"
                  min="20"
                  max="100"
                  value={glasses.hudBrightness}
                  onChange={(e) => onUpdateGlasses({ hudBrightness: parseInt(e.target.value) })}
                  className="w-full accent-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Photo Capture Resolution</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['4K', '1080p', '720p'] as const).map((res) => (
                    <button
                      key={res}
                      onClick={() => onUpdateGlasses({ photoResolution: res })}
                      className={`py-2 rounded-xl border text-xs font-semibold transition-all ${
                        glasses.photoResolution === res
                          ? 'bg-cyan-600 text-white border-cyan-500'
                          : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {res}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center justify-between">
          {glasses.connected ? (
            <button
              onClick={() => {
                if (onDisconnectGlasses) {
                  onDisconnectGlasses();
                } else {
                  onUpdateGlasses({
                    name: 'No Device Connected',
                    connected: false,
                    connectionType: 'disconnected',
                    batteryLevel: 0,
                    signalStrength: 0,
                    isStreaming: false,
                    recordingActive: false,
                  });
                }
              }}
              className="px-3.5 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 text-xs font-semibold transition-all"
            >
              Disconnect Device
            </button>
          ) : (
            <button
              onClick={handleScanBluetooth}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 text-xs font-bold transition-all flex items-center gap-1.5"
            >
              <Bluetooth className="w-4 h-4" />
              <span>Scan Vicinity for Devices</span>
            </button>
          )}

          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition-all"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
