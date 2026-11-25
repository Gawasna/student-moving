import { ENV } from '../config/env';
import { StoragePort } from './storage.port';
import { FilesystemStorageAdapter } from './filesystem.adapter';
import { HttpStorageAdapter } from './http.adapter';

export * from './storage.port';
export * from './filesystem.adapter';
export * from './http.adapter';

let storageInstance: StoragePort | null = null;

export function setStorage(storage: StoragePort | null): void {
  storageInstance = storage;
}

export function getStorage(): StoragePort {
  if (!storageInstance) {
    if (ENV.STORAGE_DRIVER === 'http' || (ENV.STORAGE_ENDPOINT && ENV.STORAGE_ENDPOINT.trim() !== '')) {
      storageInstance = new HttpStorageAdapter(ENV.STORAGE_ENDPOINT);
    } else {
      storageInstance = new FilesystemStorageAdapter(ENV.STORAGE_PATH);
    }
  }
  return storageInstance;
}
