import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';

export interface PhotoResult {
  base64?: string;
  uri?: string;
  format: string;
}

export interface CameraPort {
  capturePhoto(): Promise<PhotoResult>;
}

export class CapacitorCameraAdapter implements CameraPort {
  async capturePhoto(): Promise<PhotoResult> {
    const photo = await Camera.getPhoto({
      resultType: CameraResultType.Base64,
      source: CameraSource.Camera,
      quality: 85,
      allowEditing: false,
    });

    return {
      base64: photo.base64String,
      format: photo.format,
    };
  }
}

export class WebCameraAdapter implements CameraPort {
  async capturePhoto(): Promise<PhotoResult> {
    // Web fallback simulation or input file trigger
    return {
      base64: 'data:image/jpeg;base64,mockwebphotodata',
      format: 'jpeg',
    };
  }
}

export function createCameraAdapter(): CameraPort {
  return Capacitor.isNativePlatform() ? new CapacitorCameraAdapter() : new WebCameraAdapter();
}
