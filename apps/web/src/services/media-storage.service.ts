import * as AndroidPorts from '@student-moving/android';
import type {
  BrowserBinaryStore,
  CameraPort,
  CapturePhotoOptions,
  FileStoragePort,
  LocationCoordinates,
  LocationPort,
  PhotoResult,
} from '@student-moving/android';
import { localDb, StudentMovingLocalDatabase } from './db';
import { authFetch } from './http';

export const CameraError = AndroidPorts.CameraError;

export function createDexieFileStore(db: StudentMovingLocalDatabase = localDb): BrowserBinaryStore {
  return {
    async put(key: string, blob: Blob, mimeType: string): Promise<void> {
      await db.localFiles.put({
        key,
        blob,
        mimeType,
        createdAt: new Date().toISOString(),
      });
    },
    async get(key: string): Promise<{ blob: Blob; mimeType: string } | null> {
      const record = await db.localFiles.get(key);
      if (!record) return null;
      return { blob: record.blob, mimeType: record.mimeType };
    },
    async delete(key: string): Promise<void> {
      await db.localFiles.delete(key);
    },
  };
}

export class MediaStorageService {
  private readonly cameraPort: CameraPort;
  private readonly fileStoragePort: FileStoragePort;
  private readonly locationPort: LocationPort;

  constructor(deps?: {
    cameraPort?: CameraPort;
    fileStoragePort?: FileStoragePort;
    locationPort?: LocationPort;
    db?: StudentMovingLocalDatabase;
  }) {
    this.cameraPort = deps?.cameraPort ?? AndroidPorts.createCameraAdapter();
    this.fileStoragePort =
      deps?.fileStoragePort ??
      AndroidPorts.createFileStorageAdapter(createDexieFileStore(deps?.db ?? localDb));
    this.locationPort = deps?.locationPort ?? AndroidPorts.createLocationAdapter();
  }

  async capturePhoto(options?: CapturePhotoOptions): Promise<PhotoResult> {
    return this.cameraPort.capturePhoto(options);
  }

  async isDeviceLocationEnabled(openSettings = false): Promise<boolean> {
    if (typeof this.locationPort.isDeviceLocationEnabled !== 'function') {
      return true;
    }
    try {
      return await this.locationPort.isDeviceLocationEnabled(openSettings);
    } catch {
      return true;
    }
  }

  async getCurrentCoordinates(options?: { promptToEnable?: boolean }): Promise<LocationCoordinates | null> {
    try {
      return await this.locationPort.getCurrentLocation(options);
    } catch {
      return null;
    }
  }

  async watchConvergedCoordinates(options?: {
    maxDurationMs?: number;
    targetAccuracyMeters?: number;
    onSample?: (coords: LocationCoordinates) => void;
  }): Promise<LocationCoordinates | null> {
    try {
      if (typeof this.locationPort.watchConvergedLocation === 'function') {
        return await this.locationPort.watchConvergedLocation(options);
      }
      return await this.locationPort.getCurrentLocation({ promptToEnable: true });
    } catch {
      return null;
    }
  }

  async saveLocalMedia(
    key: string,
    data: Blob | string,
    mimeType: string
  ): Promise<{ key: string; uri: string; fileSize: number }> {
    const result = await this.fileStoragePort.writeBinary(key, data, mimeType);
    return {
      key,
      uri: result.uri,
      fileSize: result.fileSize,
    };
  }

  async readLocalMedia(keyOrUri: string): Promise<{ blob: Blob; mimeType: string }> {
    return this.fileStoragePort.readBinary(keyOrUri);
  }

  async deleteLocalMedia(keyOrUri: string): Promise<void> {
    await this.fileStoragePort.deleteFile(keyOrUri);
  }

  async fetchAuthenticatedMediaUrl(storageKey: string, token?: string): Promise<string> {
    const cleanKey = storageKey.replace(/^\/+/, '');
    const res = await authFetch(`/api/files/${cleanKey}`, {
      fallbackToken: token,
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch media ${cleanKey} (${res.status})`);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }
}

export const mediaStorageService = new MediaStorageService();
