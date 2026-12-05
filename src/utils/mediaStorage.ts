// IndexedDB Media Vault for storing uploaded & recorded videos persistently across refreshes and logins

const DB_NAME = 'GoCSPS_MediaVault_DB';
const STORE_NAME = 'videos';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function getDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      return reject(new Error('IndexedDB not supported in this browser environment.'));
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = (event) => {
      resolve((event.target as IDBOpenDBRequest).result);
    };

    request.onerror = (event) => {
      console.warn('IndexedDB open error:', (event.target as IDBOpenDBRequest).error);
      reject((event.target as IDBOpenDBRequest).error);
    };
  });

  return dbPromise;
}

/**
 * Saves a video file or Blob into IndexedDB by ID
 */
export async function saveVideoBlob(id: string, blob: Blob | File): Promise<boolean> {
  try {
    const db = await getDB();
    const success = await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(blob, id);

      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });

    if (success && typeof window !== 'undefined') {
      try {
        const blobUrl = URL.createObjectURL(blob);
        activeBlobUrlCache.set(id, blobUrl);
      } catch (e) {}
    }
    return success;
  } catch (err) {
    console.warn('Error saving video blob to IndexedDB:', err);
    return false;
  }
}

export function setCachedBlobUrl(id: string, url: string) {
  if (id && url) {
    activeBlobUrlCache.set(id, url);
  }
}

/**
 * Retrieves a video Blob from IndexedDB by ID
 */
export async function getVideoBlob(id: string): Promise<Blob | null> {
  try {
    const db = await getDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);

      req.onsuccess = () => {
        resolve((req.result as Blob) || null);
      };
      req.onerror = () => resolve(null);
    });
  } catch (err) {
    console.warn('Error fetching video blob from IndexedDB:', err);
    return null;
  }
}

/**
 * Deletes a stored video Blob from IndexedDB by ID
 */
export async function deleteVideoBlob(id: string): Promise<boolean> {
  try {
    const db = await getDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);

      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    });
  } catch (err) {
    console.warn('Error deleting video from IndexedDB:', err);
    return false;
  }
}

// In-memory cache of created Blob URLs to prevent memory leaks or duplicate URL creation
const activeBlobUrlCache = new Map<string, string>();

import { SAFE_VIDEO_URL, isVideoGalleryItem } from './galleryUtils';

export interface UploadedMediaResult {
  url: string;
  thumbnailUrl?: string;
  fileSize?: string;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      resolve(result || '');
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function inferMimeType(file: Blob | File): string {
  if (file.type && file.type.trim().length > 0) return file.type;
  const name = (file as File).name?.toLowerCase() || '';
  if (name.endsWith('.mov')) return 'video/quicktime';
  if (name.endsWith('.webm')) return 'video/webm';
  if (name.endsWith('.3gp') || name.endsWith('.3g2')) return 'video/3gpp';
  if (name.endsWith('.m4v')) return 'video/x-m4v';
  if (name.endsWith('.mkv')) return 'video/x-matroska';
  if (name.endsWith('.avi')) return 'video/x-msvideo';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  return 'video/mp4';
}

export async function uploadMediaWithMeta(file: Blob | File, customId?: string): Promise<UploadedMediaResult | null> {
  const mimeType = inferMimeType(file);
  const fileName = (file as File).name || '';

  // 1. Try fast streaming binary upload
  try {
    const idParam = customId ? encodeURIComponent(customId) : `media_${Date.now()}`;
    const mimeParam = encodeURIComponent(mimeType);
    const nameParam = fileName ? `&fileName=${encodeURIComponent(fileName)}` : '';

    const binaryResponse = await fetch(`/api/media/upload?fileId=${idParam}&mimeType=${mimeParam}${nameParam}`, {
      method: 'POST',
      headers: {
        'Content-Type': mimeType,
      },
      body: file,
    });

    if (binaryResponse.ok) {
      const data = await binaryResponse.json();
      if (data.success && data.url) {
        return {
          url: data.url,
          thumbnailUrl: data.thumbnailUrl,
          fileSize: data.fileSize,
        };
      }
    }
  } catch (err) {
    console.warn('Binary stream upload attempt failed, trying base64 fallback:', err);
  }

  // 2. Fallback to base64 JSON upload (skip if > 70MB to avoid browser memory issues)
  if (file.size <= 70 * 1024 * 1024) {
    try {
      const base64Data = await blobToBase64(file);
      if (!base64Data) return null;

      const nameParam = fileName ? `?fileName=${encodeURIComponent(fileName)}` : '';
      const response = await fetch(`/api/media/upload${nameParam}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileBase64: base64Data,
          mimeType: mimeType,
          fileId: customId,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && data.url) {
          return {
            url: data.url,
            thumbnailUrl: data.thumbnailUrl,
            fileSize: data.fileSize,
          };
        }
      }
    } catch (err) {
      console.warn('Failed to upload media to server store via base64:', err);
    }
  }
  return null;
}

export async function uploadMediaToServer(file: Blob | File, customId?: string): Promise<string | null> {
  const result = await uploadMediaWithMeta(file, customId);
  return result ? result.url : null;
}

/**
 * Hydrates gallery items with playable Blob URLs from IndexedDB or server URLs
 */
export async function hydrateGalleryVideos(items: any[]): Promise<any[]> {
  if (!Array.isArray(items)) return [];

  const hydrated = await Promise.all(
    items.map(async (item) => {
      if (!item) return item;

      const isVid = isVideoGalleryItem(item);

      if (isVid && item.id) {
        // 1. If URL is already a valid server endpoint or external URL, keep it!
        if (item.url && (item.url.startsWith('/api/media/') || item.url.startsWith('http://') || item.url.startsWith('https://'))) {
          return item;
        }

        // 2. Check if we have an active blob URL cached locally
        if (activeBlobUrlCache.has(item.id)) {
          return {
            ...item,
            url: activeBlobUrlCache.get(item.id)!,
          };
        }

        // 3. Try to fetch from IndexedDB
        const blob = await getVideoBlob(item.id);
        if (blob) {
          const blobUrl = URL.createObjectURL(blob);
          activeBlobUrlCache.set(item.id, blobUrl);
          return {
            ...item,
            url: blobUrl,
          };
        }

        // 4. If no blob in local IndexedDB (e.g. swapped device or cleared storage):
        // If the URL is a blob: URL that belonged to another device, replace it with a valid playable fallback URL
        if (item.url && (item.url.startsWith('blob:') || item.url.startsWith('indexeddb:'))) {
          return {
            ...item,
            url: item.fallbackUrl || SAFE_VIDEO_URL,
          };
        }
      }

      return item;
    })
  );

  return hydrated;
}
