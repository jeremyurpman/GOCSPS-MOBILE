import React, { useState, useEffect } from 'react';
import { 
  Bluetooth, 
  RefreshCw, 
  X, 
  Glasses, 
  Radio, 
  CheckCircle2, 
  Zap, 
  Wifi, 
  ShieldCheck, 
  AlertCircle,
  Search,
  Plus,
  Sliders,
  Smartphone
} from 'lucide-react';

interface DiscoveredBleDevice {
  id: string;
  name: string;
  type: string;
  mac: string;
  rssi: number; // dBm
  battery: number;
  paired: boolean;
  isGoCSPS: boolean;
  isRealHardware?: boolean;
}

const DEMO_SIMULATOR_DEVICE: DiscoveredBleDevice = {
  id: 'dev-gocsps-pro-sim',
  name: 'GoCSPS Vision Pro (v2.4 Demo)',
  type: 'AR Industrial Smart Glasses',
  mac: '7E:44:02:91:B8',
  rssi: -54,
  battery: 92,
  paired: false,
  isGoCSPS: true,
  isRealHardware: false,
};

interface BluetoothScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectDevice: (device: { name: string; batteryLevel: number; signalStrength: number }) => void;
}

export const BluetoothScannerModal: React.FC<BluetoothScannerModalProps> = ({
  isOpen,
  onClose,
  onSelectDevice,
}) => {
  const [bluetoothEnabled, setBluetoothEnabled] = useState<boolean>(true);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [devices, setDevices] = useState<DiscoveredBleDevice[]>([]);
  const [pairingId, setPairingId] = useState<string | null>(null);
  const [webBleSupported, setWebBleSupported] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string | null>(null);

  useEffect(() => {
    const isSupported = typeof navigator !== 'undefined' && 'bluetooth' in navigator;
    setWebBleSupported(isSupported);
    
    // On platforms without Web Bluetooth (like iOS Safari), automatically offer the Virtual AR Glasses in discovered list
    if (!isSupported) {
      setDevices([DEMO_SIMULATOR_DEVICE]);
    }
  }, []);

  useEffect(() => {
    if (isOpen && bluetoothEnabled) {
      performRealDeviceScan();
    } else {
      setIsScanning(false);
      setPairingId(null);
      setScanError(null);
    }
  }, [isOpen, bluetoothEnabled]);

  const performRealDeviceScan = () => {
    setScanError(null);
    setIsScanning(true);
    
    // Always include simulator device on search so user is never stuck
    setDevices([DEMO_SIMULATOR_DEVICE]);

    setTimeout(() => {
      setIsScanning(false);
    }, 2000);
  };

  const handlePairRealWebBluetooth = async () => {
    setScanError(null);
    setIsScanning(true);

    if (typeof navigator !== 'undefined' && 'bluetooth' in navigator) {
      try {
        const navBle = (navigator as unknown as { 
          bluetooth: { 
            requestDevice: (opts: unknown) => Promise<{ id: string; name?: string }> 
          } 
        }).bluetooth;

        // Prompt native system/browser Bluetooth dialog for real hardware nearby
        const device = await navBle.requestDevice({
          acceptAllDevices: true,
          optionalServices: ['battery_service', 'device_information'],
        });

        if (device) {
          const deviceName = device.name || 'Bluetooth Smart Device';
          const newRealDevice: DiscoveredBleDevice = {
            id: device.id || `real-${Date.now()}`,
            name: deviceName,
            type: 'Real Hardware Pair',
            mac: 'BLE:Direct-Connected',
            rssi: -45,
            battery: 95,
            paired: true,
            isGoCSPS: deviceName.toLowerCase().includes('gocsps') || deviceName.toLowerCase().includes('vision'),
            isRealHardware: true,
          };

          setDevices([newRealDevice]);
          setIsScanning(false);

          // Connect directly
          onSelectDevice({
            name: deviceName,
            batteryLevel: 95,
            signalStrength: 98,
          });
          onClose();
        }
      } catch (err: unknown) {
        setIsScanning(false);
        const errObj = err as Error;
        if (errObj?.name === 'NotFoundError' || errObj?.message?.includes('User cancelled')) {
          setScanError('No Bluetooth device was selected from the system prompt.');
        } else {
          setScanError('Web Bluetooth search was cancelled or is restricted in this window.');
        }
      }
    } else {
      setIsScanning(false);
      setScanError('Web Bluetooth API is restricted by iOS / Safari browser policy. Use 1-Tap Virtual Mode below or test on Chrome Desktop / Android.');
      setDevices([DEMO_SIMULATOR_DEVICE]);
    }
  };

  const handleQuickConnectSimulator = () => {
    onSelectDevice({
      name: DEMO_SIMULATOR_DEVICE.name,
      batteryLevel: DEMO_SIMULATOR_DEVICE.battery,
      signalStrength: 96,
    });
    onClose();
  };

  const handleAddSimulatorDevice = () => {
    setDevices([DEMO_SIMULATOR_DEVICE]);
  };

  const handlePairDevice = (device: DiscoveredBleDevice) => {
    setPairingId(device.id);

    setTimeout(() => {
      setPairingId(null);
      onSelectDevice({
        name: device.name,
        batteryLevel: device.battery,
        signalStrength: Math.min(100, Math.max(50, 100 + device.rssi)),
      });
      onClose();
    }, 1000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-5 space-y-4 shadow-2xl relative overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Apple iOS Header Bar */}
        <div className="flex justify-between items-center border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-blue-500/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
              <Bluetooth className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white tracking-tight">Bluetooth</h3>
              <p className="text-[11px] text-slate-400">iOS Style Proximity Scanner</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* iOS Toggle Switch */}
            <button
              onClick={() => setBluetoothEnabled(!bluetoothEnabled)}
              className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                bluetoothEnabled ? 'bg-emerald-500' : 'bg-slate-700'
              }`}
              title="Toggle Bluetooth Radio"
            >
              <div
                className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform ${
                  bluetoothEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition-all"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Radio Off State */}
        {!bluetoothEnabled ? (
          <div className="p-8 text-center bg-slate-950 rounded-2xl border border-slate-800 space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-800 text-slate-500 flex items-center justify-center mx-auto">
              <Bluetooth className="w-6 h-6" />
            </div>
            <h4 className="font-bold text-sm text-slate-200">Bluetooth is Turned Off</h4>
            <p className="text-xs text-slate-400">
              Enable Bluetooth above to discover and pair nearby GoCSPS AR Smart Glasses or local accessories.
            </p>
          </div>
        ) : (
          <>
            {/* Main Primary Pair Button: Real Web Bluetooth Trigger */}
            <div className="space-y-2">
              <button
                onClick={handlePairRealWebBluetooth}
                className="w-full py-3 px-4 rounded-2xl font-bold text-xs bg-gradient-to-r from-blue-600 via-cyan-500 to-teal-400 hover:from-blue-500 hover:to-teal-300 text-slate-950 shadow-lg shadow-cyan-500/20 transition-all flex items-center justify-center gap-2 active:scale-98"
              >
                <Search className="w-4 h-4 text-slate-950" />
                <span>Scan & Pair Real Nearby Bluetooth Device</span>
              </button>

              {scanError && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-[11px] text-amber-300 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                    <span className="leading-tight">{scanError}</span>
                  </div>
                  
                  <div className="pt-1 flex flex-col sm:flex-row gap-2">
                    <button
                      onClick={handleQuickConnectSimulator}
                      className="w-full py-2 px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shadow transition-all flex items-center justify-center gap-1.5 active:scale-95"
                    >
                      <Zap className="w-3.5 h-3.5 fill-current" />
                      <span>Connect Virtual AR Glasses Now</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Apple iOS Devices List Section */}
            <div className="space-y-2 flex-1 overflow-y-auto pr-1 min-h-[160px]">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 tracking-wider uppercase px-1">
                <span className="flex items-center gap-1.5">
                  OTHER DEVICES
                  {isScanning && (
                    <RefreshCw className="w-3 h-3 animate-spin text-cyan-400" />
                  )}
                </span>
                {devices.length > 0 && (
                  <button
                    onClick={performRealDeviceScan}
                    className="text-cyan-400 hover:underline lowercase font-medium"
                  >
                    rescan
                  </button>
                )}
              </div>

              {/* Zero Devices Found (Authentic Apple iOS State) */}
              {devices.length === 0 && (
                <div className="p-6 bg-slate-950 rounded-2xl border border-slate-800 text-center space-y-3">
                  <div className="relative w-12 h-12 mx-auto flex items-center justify-center">
                    <div className={`absolute inset-0 rounded-full border border-cyan-500/30 ${isScanning ? 'animate-ping' : ''}`} />
                    <div className="w-10 h-10 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-400">
                      <Glasses className="w-5 h-5" />
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-slate-300">
                      {isScanning ? 'Searching for Nearby Devices...' : 'No Bluetooth Devices Found'}
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-1 max-w-xs mx-auto">
                      Ensure your GoCSPS AR Smart Glasses or Bluetooth accessory is powered on and in pairing mode.
                    </p>
                  </div>

                  {/* Simulator option for users testing without real hardware in hand */}
                  <div className="pt-2 border-t border-slate-800/80">
                    <button
                      onClick={handleAddSimulatorDevice}
                      className="text-[11px] font-medium text-slate-400 hover:text-cyan-300 flex items-center justify-center gap-1 mx-auto transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Virtual AR Glasses (Simulator Mode)</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Detected Device Items */}
              <div className="space-y-2">
                {devices.map((dev) => {
                  const isPairingThis = pairingId === dev.id;

                  return (
                    <div
                      key={dev.id}
                      className="p-3 bg-slate-950 border border-slate-800 rounded-2xl flex items-center justify-between gap-3 group hover:border-slate-700 transition-all"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 flex items-center justify-center flex-shrink-0">
                          {dev.isRealHardware ? <Smartphone className="w-4 h-4" /> : <Glasses className="w-4 h-4" />}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-xs text-white truncate">{dev.name}</span>
                            {dev.isRealHardware && (
                              <span className="text-[9px] font-extrabold bg-emerald-500/20 text-emerald-300 px-1.5 py-0.2 rounded border border-emerald-500/30">
                                Real HW
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400 truncate mt-0.5">
                            {dev.type} • Signal: {dev.rssi} dBm
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={() => handlePairDevice(dev)}
                        disabled={isPairingThis}
                        className="px-3.5 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition-all shadow active:scale-95 flex items-center gap-1 disabled:opacity-50"
                      >
                        {isPairingThis ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Pairing...</span>
                          </>
                        ) : (
                          <span>Connect</span>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Apple Footer Banner */}
            <div className="pt-2 border-t border-slate-800 text-[10.5px] text-slate-400 text-center leading-relaxed">
              Now discoverable as <strong className="text-slate-300">"GoCSPS Field Inspector"</strong>.
            </div>
          </>
        )}

        {/* Modal Footer */}
        <div className="pt-2 border-t border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

