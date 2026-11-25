import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Capacitor } from '@capacitor/core';

export interface BinaryWriteResult {
  uri: string;
  fileSize: number;
}

export interface BinaryReadResult {
  blob: Blob;
  mimeType: string;
}

export interface FileStoragePort {
  writeFile(path: string, data: string): Promise<string>;
  readFile(path: string): Promise<string>;
  writeBinary(path: string, data: Blob | string, mimeType: string): Promise<BinaryWriteResult>;
  readBinary(pathOrUri: string): Promise<BinaryReadResult>;
  deleteFile(pathOrUri: string): Promise<void>;
}

export interface BrowserBinaryStore {
  put(key: string, blob: Blob, mimeType: string): Promise<void>;
  get(key: string): Promise<{ blob: Blob; mimeType: string } | null>;
  delete(key: string): Promise<void>;
}

function stripDataUrlPrefix(input: string): { base64: string; inferredMime?: string } {
  const match = /^data:([^;]+);base64,(.+)$/s.exec(input);
  if (match) {
    return { inferredMime: match[1], base64: match[2] };
  }
  return { base64: input };
}

function base64ToBlob(base64Input: string, mimeType: string): Blob {
  const { base64, inferredMime } = stripDataUrlPrefix(base64Input);
  const effectiveMime = mimeType || inferredMime || 'application/octet-stream';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: effectiveMime });
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function normalizeNativePath(pathOrUri: string): string {
  return pathOrUri.replace(/^capacitor-data:\/\//, '');
}

export class CapacitorFileAdapter implements FileStoragePort {
  async writeFile(path: string, data: string): Promise<string> {
    const result = await Filesystem.writeFile({
      path,
      data,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    return result.uri;
  }

  async readFile(path: string): Promise<string> {
    const result = await Filesystem.readFile({
      path,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    });
    return typeof result.data === 'string' ? result.data : '';
  }

  async writeBinary(path: string, data: Blob | string, mimeType: string): Promise<BinaryWriteResult> {
    let base64: string;
    let fileSize: number;
    if (typeof data === 'string') {
      const parsed = stripDataUrlPrefix(data);
      base64 = parsed.base64;
      fileSize = Math.floor((base64.length * 3) / 4);
    } else {
      base64 = await blobToBase64(data);
      fileSize = data.size;
    }

    const result = await Filesystem.writeFile({
      path,
      data: base64,
      directory: Directory.Data,
      recursive: true,
    });

    return {
      uri: result.uri || `capacitor-data://${path}`,
      fileSize,
    };
  }

  async readBinary(pathOrUri: string): Promise<BinaryReadResult> {
    const path = normalizeNativePath(pathOrUri);
    const result = await Filesystem.readFile({
      path,
      directory: Directory.Data,
    });
    if (typeof result.data === 'string') {
      const mimeType = path.endsWith('.png') ? 'image/png' : 'image/jpeg';
      return {
        blob: base64ToBlob(result.data, mimeType),
        mimeType,
      };
    }
    return {
      blob: result.data,
      mimeType: result.data.type || 'application/octet-stream',
    };
  }

  async deleteFile(pathOrUri: string): Promise<void> {
    await Filesystem.deleteFile({
      path: normalizeNativePath(pathOrUri),
      directory: Directory.Data,
    });
  }
}

const DEFAULT_IDB_NAME = 'StudentMovingFileSandbox';
const DEFAULT_STORE_NAME = 'files';

function createIndexedDbStore(): BrowserBinaryStore {
  const memoryFallback = new Map<string, { blob: Blob; mimeType: string }>();

  const openDb = (): Promise<IDBDatabase | null> => {
    if (typeof indexedDB === 'undefined') {
      return Promise.resolve(null);
    }
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DEFAULT_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DEFAULT_STORE_NAME)) {
          db.createObjectStore(DEFAULT_STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  };

  return {
    async put(key: string, blob: Blob, mimeType: string): Promise<void> {
      const db = await openDb();
      if (!db) {
        memoryFallback.set(key, { blob, mimeType });
        return;
      }
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(DEFAULT_STORE_NAME, 'readwrite');
        tx.objectStore(DEFAULT_STORE_NAME).put({ key, blob, mimeType });
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      });
    },
    async get(key: string): Promise<{ blob: Blob; mimeType: string } | null> {
      const db = await openDb();
      if (!db) {
        return memoryFallback.get(key) ?? null;
      }
      return new Promise((resolve, reject) => {
        const tx = db.transaction(DEFAULT_STORE_NAME, 'readonly');
        const req = tx.objectStore(DEFAULT_STORE_NAME).get(key);
        req.onsuccess = () => {
          db.close();
          const record = req.result as { blob: Blob; mimeType: string } | undefined;
          resolve(record ? { blob: record.blob, mimeType: record.mimeType } : null);
        };
        req.onerror = () => {
          db.close();
          reject(req.error);
        };
      });
    },
    async delete(key: string): Promise<void> {
      const db = await openDb();
      if (!db) {
        memoryFallback.delete(key);
        return;
      }
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(DEFAULT_STORE_NAME, 'readwrite');
        tx.objectStore(DEFAULT_STORE_NAME).delete(key);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      });
    },
  };
}

export class BrowserFileAdapter implements FileStoragePort {
  private readonly store: BrowserBinaryStore;

  constructor(store?: BrowserBinaryStore) {
    this.store = store ?? createIndexedDbStore();
  }

  private normalizeKey(pathOrUri: string): string {
    return pathOrUri.replace(/^idb-file:\/\//, '');
  }

  async writeFile(path: string, data: string): Promise<string> {
    const blob = new Blob([data], { type: 'text/plain;charset=utf-8' });
    await this.store.put(path, blob, 'text/plain');
    return `idb-file://${path}`;
  }

  async readFile(path: string): Promise<string> {
    const record = await this.store.get(this.normalizeKey(path));
    if (!record) return '';
    return record.blob.text();
  }

  async writeBinary(path: string, data: Blob | string, mimeType: string): Promise<BinaryWriteResult> {
    const blob = typeof data === 'string' ? base64ToBlob(data, mimeType) : data;
    const effectiveMime = mimeType || blob.type || 'application/octet-stream';
    await this.store.put(path, blob, effectiveMime);
    return {
      uri: `idb-file://${path}`,
      fileSize: blob.size,
    };
  }

  async readBinary(pathOrUri: string): Promise<BinaryReadResult> {
    const key = this.normalizeKey(pathOrUri);
    const record = await this.store.get(key);
    if (!record) {
      throw new Error(`Local file not found: ${key}`);
    }
    return record;
  }

  async deleteFile(pathOrUri: string): Promise<void> {
    await this.store.delete(this.normalizeKey(pathOrUri));
  }
}

export function createFileStorageAdapter(browserStore?: BrowserBinaryStore): FileStoragePort {
  return Capacitor.isNativePlatform()
    ? new CapacitorFileAdapter()
    : new BrowserFileAdapter(browserStore);
}
