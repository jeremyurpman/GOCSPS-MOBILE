// Web Audio API Synthesizer for GoCSPS Alert Tones & Push Notifications

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioCtx) {
    const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AudioCtxClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

export interface PlaySoundOptions {
  isSilenced?: boolean;
  volume?: number; // 0 to 100
}

/**
 * Plays a distinct synthesizer sound tone corresponding to the alert sensitivity level.
 * Muted if notifications are silenced on device or settings.
 */
export function playAlertSound(
  sensitivity: 'low' | 'medium' | 'high' | 'emergency',
  options?: PlaySoundOptions
) {
  if (options?.isSilenced || options?.volume === 0) {
    console.log('Alert sound muted because notifications are silenced.');
    return;
  }

  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;
    const vol = options?.volume !== undefined ? Math.max(0, Math.min(1, options.volume / 100)) : 1;

    if (sensitivity === 'low') {
      // Gentle dual chime (Soft Sine Wave)
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'sine';

      osc1.frequency.setValueAtTime(523.25, now); // C5
      osc2.frequency.setValueAtTime(659.25, now + 0.12); // E5

      gain.gain.setValueAtTime(0.15 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc1.stop(now + 0.2);
      osc2.start(now + 0.12);
      osc2.stop(now + 0.45);

    } else if (sensitivity === 'medium') {
      // Crisp Double Beep (Triangle Wave)
      [0, 0.15].forEach((delay, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(idx === 0 ? 660 : 880, now + delay);

        gain.gain.setValueAtTime(0.2 * vol, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.1);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + delay);
        osc.stop(now + delay + 0.1);
      });

    } else if (sensitivity === 'high') {
      // Urgent Rapid Triple Warning Pulses (Sawtooth/Triangle Mix)
      [0, 0.1, 0.2].forEach((delay, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        const freqs = [880, 1046.5, 1318.5]; // A5 -> C6 -> E6
        osc.frequency.setValueAtTime(freqs[idx], now + delay);

        gain.gain.setValueAtTime(0.25 * vol, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.08);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + delay);
        osc.stop(now + delay + 0.08);
      });

    } else if (sensitivity === 'emergency') {
      // High-pitched OSHA Emergency Siren
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(900, now);
      osc.frequency.linearRampToValueAtTime(1400, now + 0.2);
      osc.frequency.linearRampToValueAtTime(900, now + 0.4);

      gain.gain.setValueAtTime(0.3 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.5);
    }
  } catch (e) {
    console.warn('Web Audio API play tone exception:', e);
  }
}

/**
 * Triggers a native Web Push Notification if supported, plus plays sound if not silenced
 */
export async function triggerPushNotification(
  sensitivity: 'low' | 'medium' | 'high' = 'medium',
  customTitle?: string,
  customBody?: string,
  options?: PlaySoundOptions
): Promise<{ success: boolean; nativeGranted: boolean; message: string }> {
  // Always trigger sound if not silenced
  playAlertSound(sensitivity, options);

  const title = customTitle || `GoCSPS [${sensitivity.toUpperCase()}] Safety Alert`;
  const body = customBody || (
    sensitivity === 'high'
      ? 'CRITICAL: High hazard risk detected by AI AR Glasses in Zone B!'
      : sensitivity === 'medium'
      ? 'WARNING: Moderate safety distance warning on Machinery #4.'
      : 'INFO: Standard safety check completed. Area status normal.'
  );

  let nativeGranted = false;

  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      let perm = Notification.permission;
      if (perm === 'default') {
        perm = await Notification.requestPermission();
      }

      if (perm === 'granted') {
        nativeGranted = true;
        const notif = new Notification(title, {
          body,
          icon: '/favicon.ico',
          tag: `gocsps-alert-${Date.now()}`,
        });

        // Auto close after 5 seconds
        setTimeout(() => notif.close(), 5000);
      }
    } catch (e) {
      console.warn('Native notification permission or display error:', e);
    }
  }

  return {
    success: true,
    nativeGranted,
    message: nativeGranted
      ? 'System Push Notification sent to your device & audio tone played.'
      : 'In-app notification preview triggered & audio tone played.',
  };
}
