export interface OfflineDraftRecord {
  trackingCode: string;
  shareCode: string;
  deviceToken: string;
  answers: Array<{
    questionId: number;
    selectedOptionsJson: string[];
    textResponse?: string | null;
    photoAssetId?: string | null;
  }>;
  elapsedSeconds: number;
  updatedAtMs: number;
  pendingSync: boolean;
}

const DB_NAME = 'oem_exam_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'exam_drafts';

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'trackingCode' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveDraftOffline(record: OfflineDraftRecord): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback gracefully if IndexedDB is blocked
  }
}

export async function getDraftOffline(trackingCode: string): Promise<OfflineDraftRecord | null> {
  try {
    const db = await openOfflineDb();
    const result = await new Promise<OfflineDraftRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(trackingCode);
      req.onsuccess = () => resolve((req.result as OfflineDraftRecord) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function removeDraftOffline(trackingCode: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(trackingCode);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}
