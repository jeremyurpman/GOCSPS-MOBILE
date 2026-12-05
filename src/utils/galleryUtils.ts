import { GalleryItem, HazardItem } from '../types';

export const SAFE_VIDEO_URL = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4';
export const SAFE_PHOTO_URL = 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1200&q=80';

export function isVideoUrl(url?: string): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  return (
    lower.includes('.mp4') ||
    lower.includes('.mov') ||
    lower.includes('.m4v') ||
    lower.includes('.webm') ||
    lower.includes('.3gp') ||
    lower.includes('.3g2') ||
    lower.includes('.mkv') ||
    lower.includes('.avi') ||
    lower.includes('.ogv') ||
    lower.includes('video') ||
    lower.startsWith('data:video') ||
    lower.startsWith('indexeddb:')
  );
}

export function isVideoGalleryItem(item?: Partial<GalleryItem> | null): boolean {
  if (!item) return false;
  return Boolean(
    item.type === 'video' ||
      (item.tags && item.tags.some((t) => t.toLowerCase().includes('video'))) ||
      isVideoUrl(item.url) ||
      (item.url && item.url.startsWith('blob:'))
  );
}

export function sanitizeGalleryItem(item: GalleryItem): GalleryItem {
  if (!item) return item;

  const isVid = isVideoGalleryItem(item);

  let cleanUrl = item.url;

  if (isVid) {
    // Preserve valid video URLs (http/https, blob:, indexeddb:, data:video)
    if (!cleanUrl) {
      cleanUrl = SAFE_VIDEO_URL;
    }
  } else {
    // Preserve uploaded photos, compressed base64 images, blob URLs, and external photo links
    if (!cleanUrl) {
      cleanUrl = SAFE_PHOTO_URL;
    }
  }

  return {
    ...item,
    url: cleanUrl,
  };
}

export function sanitizeGalleryList(items: GalleryItem[]): GalleryItem[] {
  if (!Array.isArray(items)) return [];
  return items.map(sanitizeGalleryItem);
}

export function mergeGalleries(listA: GalleryItem[], listB: GalleryItem[]): GalleryItem[] {
  const map = new Map<string, GalleryItem>();

  const processList = (items: GalleryItem[]) => {
    if (!Array.isArray(items)) return;
    items.forEach((item) => {
      if (!item || !item.id) return;
      const clean = sanitizeGalleryItem(item);
      const existing = map.get(item.id);
      if (!existing) {
        map.set(item.id, clean);
      } else {
        // Prefer persistent server media URLs (/api/media/ or http) over blob: or fallback URLs
        const existingIsServer = existing.url && (existing.url.startsWith('/api/media/') || existing.url.startsWith('http://') || existing.url.startsWith('https://'));
        const cleanIsServer = clean.url && (clean.url.startsWith('/api/media/') || clean.url.startsWith('http://') || clean.url.startsWith('https://'));

        let chosenUrl = existing.url;
        if (cleanIsServer) {
          chosenUrl = clean.url;
        } else if (!existingIsServer && clean.url && !clean.url.startsWith('blob:')) {
          chosenUrl = clean.url;
        }

        map.set(item.id, {
          ...existing,
          ...clean,
          url: chosenUrl,
        });
      }
    });
  };

  processList(listA);
  processList(listB);

  return Array.from(map.values());
}

export function extractVideoThumbnail(file: File): Promise<string> {
  return new Promise((resolve) => {
    try {
      const video = document.createElement('video');
      video.preload = 'auto';
      video.autoplay = true;
      video.muted = true;
      video.playsInline = true;
      const url = URL.createObjectURL(file);
      video.src = url;

      let resolved = false;
      const cleanupAndResolve = (resultUrl: string) => {
        if (!resolved) {
          resolved = true;
          try {
            video.pause();
            video.removeAttribute('src');
            video.load();
            URL.revokeObjectURL(url);
          } catch (e) {}
          resolve(resultUrl);
        }
      };

      video.onloadeddata = () => {
        if (video.videoWidth === 0 || video.videoHeight === 0) {
          cleanupAndResolve('');
          return;
        }
        try {
          video.currentTime = Math.min(0.5, video.duration / 2 || 0.1);
        } catch (e) {
          cleanupAndResolve('');
        }
      };

      video.onseeked = () => {
        if (video.videoWidth === 0 || video.videoHeight === 0) {
          cleanupAndResolve('');
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = Math.round((640 * video.videoHeight) / video.videoWidth) || 360;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          cleanupAndResolve(canvas.toDataURL('image/jpeg', 0.8));
        } else {
          cleanupAndResolve('');
        }
      };

      video.onerror = () => {
        cleanupAndResolve('');
      };

      // Fallback timeout in case video fails to load or seek
      setTimeout(() => {
        cleanupAndResolve('');
      }, 2500);
    } catch (err) {
      resolve('');
    }
  });
}

export function compressAvatarFile(file: File, maxDim = 300): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = (event.target?.result as string) || '';
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = maxDim;
        canvas.height = maxDim;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          // Crop center square
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, maxDim, maxDim);
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        } else {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    };
    reader.onerror = () => resolve(SAFE_PHOTO_URL);
    reader.readAsDataURL(file);
  });
}

export function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = (event.target?.result as string) || '';
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        const maxDim = 900;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.75));
        } else {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    };
    reader.onerror = () => resolve(SAFE_PHOTO_URL);
    reader.readAsDataURL(file);
  });
}

export function parseTimestampToSeconds(ts?: string, defaultSec = 0): number {
  if (!ts) return defaultSec;
  const parts = ts.trim().split(':').map(Number);
  if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  const parsed = parseFloat(ts);
  return isNaN(parsed) ? defaultSec : parsed;
}

export function formatSecondsToMMSS(sec?: number): string {
  if (sec === undefined || sec === null || isNaN(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

/**
 * Captures JPEG frame data URLs from a video (File, Blob, or URL) at each requested timestamp (in seconds).
 */
export async function captureVideoFramesClient(
  videoSource: File | Blob | string,
  timestamps: number[]
): Promise<(string | null)[]> {
  if (!videoSource || !timestamps.length || typeof document === 'undefined') {
    return timestamps.map(() => null);
  }

  let objectUrl: string | null = null;
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;

  try {
    if (typeof videoSource === 'string') {
      if (videoSource.startsWith('http://') || videoSource.startsWith('https://')) {
        video.crossOrigin = 'anonymous';
      }
      video.src = videoSource;
    } else {
      objectUrl = URL.createObjectURL(videoSource);
      video.src = objectUrl;
    }

    const loaded = await new Promise<boolean>((resolve) => {
      let done = false;
      const finish = (ok: boolean) => {
        if (!done) {
          done = true;
          resolve(ok);
        }
      };
      video.onloadeddata = () => finish(true);
      video.oncanplay = () => finish(true);
      video.onerror = () => finish(false);
      setTimeout(() => finish(video.readyState >= 2), 8000);
    });

    if (!loaded || video.videoWidth === 0 || video.videoHeight === 0) {
      return timestamps.map(() => null);
    }

    const duration = isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const maxDim = 800;
    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > maxDim || height > maxDim) {
      if (width > height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(2, width);
    canvas.height = Math.max(2, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return timestamps.map(() => null);
    }

    const results: (string | null)[] = [];

    for (const rawSec of timestamps) {
      const requested = isNaN(rawSec) || rawSec < 0 ? 0 : rawSec;
      const target = duration > 0.2 ? Math.min(requested, Math.max(0, duration - 0.1)) : requested;

      const seeked = await new Promise<boolean>((resolve) => {
        if (Math.abs(video.currentTime - target) < 0.03 && video.readyState >= 2) {
          resolve(true);
          return;
        }
        let finished = false;
        const onSeek = () => {
          if (!finished) {
            finished = true;
            video.removeEventListener('seeked', onSeek);
            resolve(true);
          }
        };
        video.addEventListener('seeked', onSeek);
        try {
          video.currentTime = target;
        } catch (err) {
          finished = true;
          video.removeEventListener('seeked', onSeek);
          resolve(false);
          return;
        }
        setTimeout(() => {
          if (!finished) {
            finished = true;
            video.removeEventListener('seeked', onSeek);
            resolve(video.readyState >= 2);
          }
        }, 3500);
      });

      if (!seeked) {
        results.push(null);
        continue;
      }

      try {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
        results.push(dataUrl);
      } catch (taintErr) {
        // Cross-origin video tainted canvas
        results.push(null);
      }
    }

    return results;
  } catch (err) {
    return timestamps.map(() => null);
  } finally {
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch (e) {}
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

async function uploadCapturedFrameToServer(dataUrl: string, fileId: string): Promise<string> {
  try {
    const res = await fetch('/api/media/upload?fileName=' + encodeURIComponent(`${fileId}.jpg`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileBase64: dataUrl,
        mimeType: 'image/jpeg',
        fileId,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && data.url) {
        return data.url;
      }
    }
  } catch (e) {}
  return dataUrl;
}

/**
 * Ensures every hazard in a video inspection has normalized timestampSeconds, timestamp, and frameImageUrl.
 */
export async function populateHazardFrameImages(
  hazards: HazardItem[],
  options: {
    mediaUrl?: string;
    videoBlob?: Blob | File | null;
    itemId?: string;
  }
): Promise<HazardItem[]> {
  if (!Array.isArray(hazards) || hazards.length === 0) return hazards || [];

  const normalized: HazardItem[] = hazards.map((h) => {
    const sec =
      h.timestampSeconds !== undefined && !isNaN(Number(h.timestampSeconds))
        ? Math.max(0, Number(h.timestampSeconds))
        : parseTimestampToSeconds(h.timestamp, 0);
    return {
      ...h,
      timestampSeconds: sec,
      timestamp: h.timestamp || formatSecondsToMMSS(sec),
    };
  });

  const missingIndices: number[] = [];
  normalized.forEach((h, idx) => {
    if (!h.frameImageUrl) missingIndices.push(idx);
  });

  if (missingIndices.length === 0) return normalized;

  const missingTimestamps = missingIndices.map((idx) => normalized[idx].timestampSeconds ?? 0);

  // 1. Prefer server-side ffmpeg extraction if mediaUrl is stored on /api/media/
  if (options.mediaUrl && options.mediaUrl.startsWith('/api/media/')) {
    try {
      const res = await fetch('/api/media/extract-frames', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaUrl: options.mediaUrl,
          timestamps: missingTimestamps,
          itemId: options.itemId,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.frames)) {
          data.frames.forEach((frame: { index: number; url: string | null }) => {
            const targetIdx = missingIndices[frame.index];
            if (targetIdx !== undefined && frame.url) {
              normalized[targetIdx] = {
                ...normalized[targetIdx],
                frameImageUrl: frame.url,
              };
            }
          });
        }
      }
    } catch (err) {
      console.warn('Server frame extraction failed, trying client canvas fallback:', err);
    }
  }

  // 2. Fallback to client-side <video> + <canvas> capture for any still-missing frames
  const stillMissing = normalized
    .map((h, idx) => (!h.frameImageUrl ? idx : -1))
    .filter((idx) => idx !== -1);

  const clientSource = options.videoBlob || options.mediaUrl;
  if (stillMissing.length > 0 && clientSource) {
    const clientTimestamps = stillMissing.map((idx) => normalized[idx].timestampSeconds ?? 0);
    const capturedDataUrls = await captureVideoFramesClient(clientSource, clientTimestamps);

    for (let i = 0; i < stillMissing.length; i++) {
      const targetIdx = stillMissing[i];
      const dataUrl = capturedDataUrls[i];
      if (dataUrl) {
        const frameId = `frame_${(options.itemId || 'vid').replace(/[^a-zA-Z0-9_-]/g, '_')}_${targetIdx}_${Date.now()}`;
        const persistentUrl = await uploadCapturedFrameToServer(dataUrl, frameId);
        normalized[targetIdx] = {
          ...normalized[targetIdx],
          frameImageUrl: persistentUrl,
        };
      }
    }
  }

  return normalized;
}

export interface SampledVideoFrame {
  timestampSeconds: number;
  timestamp: string;
  imageBase64: string;
  mimeType: string;
}

/**
 * Samples high-res JPEG frames evenly across the full duration of a video in the browser.
 * Used when analyzing a local blob/File video before/without a server media file.
 */
export async function sampleVideoFramesEvenlyClient(
  videoSource: File | Blob | string,
  targetCount = 20
): Promise<{ frames: SampledVideoFrame[]; durationSeconds?: number }> {
  if (!videoSource || typeof document === 'undefined') {
    return { frames: [] };
  }

  let objectUrl: string | null = null;
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;

  try {
    if (typeof videoSource === 'string') {
      if (videoSource.startsWith('http://') || videoSource.startsWith('https://')) {
        video.crossOrigin = 'anonymous';
      }
      video.src = videoSource;
    } else {
      objectUrl = URL.createObjectURL(videoSource);
      video.src = objectUrl;
    }

    const loaded = await new Promise<boolean>((resolve) => {
      let done = false;
      const finish = (ok: boolean) => {
        if (!done) {
          done = true;
          resolve(ok);
        }
      };
      video.onloadedmetadata = () => finish(true);
      video.onloadeddata = () => finish(true);
      video.onerror = () => finish(false);
      setTimeout(() => finish(video.readyState >= 1), 8000);
    });

    if (!loaded) {
      return { frames: [] };
    }

    const duration = isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const count = duration > 1 ? Math.min(targetCount, Math.max(4, Math.ceil(duration / 2.6))) : 1;
    const timestamps: number[] = [];

    if (duration <= 0.5) {
      timestamps.push(0);
    } else {
      const start = Math.min(0.25, duration * 0.05);
      const end = Math.max(start, duration - 0.15);
      for (let i = 0; i < count; i++) {
        const ratio = count === 1 ? 0 : i / (count - 1);
        timestamps.push(Number((start + ratio * (end - start)).toFixed(2)));
      }
    }

    const dataUrls = await captureVideoFramesClient(videoSource, timestamps);
    const frames: SampledVideoFrame[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      const url = dataUrls[i];
      if (url) {
        frames.push({
          timestampSeconds: timestamps[i],
          timestamp: formatSecondsToMMSS(timestamps[i]),
          imageBase64: url,
          mimeType: 'image/jpeg',
        });
      }
    }

    return {
      frames,
      durationSeconds: duration > 0 ? Number(duration.toFixed(2)) : undefined,
    };
  } finally {
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch (e) {}
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}


