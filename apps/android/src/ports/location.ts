import { Geolocation, Position } from '@capacitor/geolocation';
import { Capacitor, registerPlugin } from '@capacitor/core';

interface DeviceBridgeLocationPlugin {
  ensureLocationEnabled(options: { openSettings?: boolean }): Promise<{ enabled: boolean }>;
}

const DeviceBridge = registerPlugin<DeviceBridgeLocationPlugin>('DeviceBridge');

export interface LocationCoordinates {
  latitude: number;
  longitude: number;
  accuracy?: number;
  timestamp: number;
}

export interface GetLocationOptions {
  promptToEnable?: boolean;
}

export interface WatchLocationOptions {
  maxDurationMs?: number;
  targetAccuracyMeters?: number;
  onSample?: (coords: LocationCoordinates) => void;
}

export interface LocationPort {
  getCurrentLocation(options?: GetLocationOptions): Promise<LocationCoordinates | null>;
  watchConvergedLocation?(options?: WatchLocationOptions): Promise<LocationCoordinates | null>;
  isDeviceLocationEnabled?(openSettings?: boolean): Promise<boolean>;
}

export class CapacitorLocationAdapter implements LocationPort {
  async isDeviceLocationEnabled(openSettings = false): Promise<boolean> {
    try {
      const res = await DeviceBridge.ensureLocationEnabled({ openSettings });
      return Boolean(res?.enabled);
    } catch {
      return true;
    }
  }

  async getCurrentLocation(options?: GetLocationOptions): Promise<LocationCoordinates | null> {
    try {
      const perm = await Geolocation.checkPermissions();
      if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
        const requested = await Geolocation.requestPermissions();
        if (requested.location !== 'granted' && requested.coarseLocation !== 'granted') {
          return null;
        }
      }

      const enabled = await this.isDeviceLocationEnabled(Boolean(options?.promptToEnable));
      if (!enabled) {
        return null;
      }

      let position: Position;
      const forceFresh = Boolean(options?.promptToEnable);
      try {
        position = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: forceFresh ? 15000 : 8000,
          maximumAge: forceFresh ? 0 : 15000,
        });
      } catch {
        position = await Geolocation.getCurrentPosition({
          enableHighAccuracy: false,
          timeout: 8000,
          maximumAge: forceFresh ? 0 : 30000,
        });
      }

      return {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        timestamp: position.timestamp,
      };
    } catch {
      return null;
    }
  }

  async watchConvergedLocation(options?: WatchLocationOptions): Promise<LocationCoordinates | null> {
    const maxDurationMs = options?.maxDurationMs ?? 8000;
    const targetAccuracy = options?.targetAccuracyMeters ?? 5;

    try {
      const perm = await Geolocation.checkPermissions();
      if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
        const requested = await Geolocation.requestPermissions();
        if (requested.location !== 'granted' && requested.coarseLocation !== 'granted') {
          return null;
        }
      }

      const enabled = await this.isDeviceLocationEnabled(true);
      if (!enabled) return null;

      return await new Promise<LocationCoordinates | null>((resolve) => {
        let best: LocationCoordinates | null = null;
        let settled = false;
        let watchId: string | null = null;

        const finish = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (watchId !== null) {
            void Geolocation.clearWatch({ id: watchId });
          }
          resolve(best);
        };

        const timer = setTimeout(finish, maxDurationMs);

        void Geolocation.watchPosition(
          {
            enableHighAccuracy: true,
            maximumAge: 0,
            timeout: maxDurationMs,
            minimumUpdateInterval: 500,
          },
          (pos, err) => {
            if (settled || err || !pos) return;
            const sample: LocationCoordinates = {
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracy: pos.coords.accuracy,
              timestamp: pos.timestamp,
            };
            options?.onSample?.(sample);
            const bestAcc = best?.accuracy ?? Number.POSITIVE_INFINITY;
            const sampleAcc = sample.accuracy ?? Number.POSITIVE_INFINITY;
            if (!best || sampleAcc <= bestAcc) {
              best = sample;
            }
            if (sampleAcc <= targetAccuracy) {
              finish();
            }
          }
        )
          .then((id) => {
            watchId = id;
            if (settled) {
              void Geolocation.clearWatch({ id });
            }
          })
          .catch(() => {
            finish();
          });
      });
    } catch {
      return null;
    }
  }
}

export class WebLocationAdapter implements LocationPort {
  async getCurrentLocation(): Promise<LocationCoordinates | null> {
    if (!('geolocation' in navigator)) return null;

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            timestamp: pos.timestamp,
          });
        },
        () => resolve(null),
        { timeout: 5000 }
      );
    });
  }
}

export function createLocationAdapter(): LocationPort {
  return Capacitor.isNativePlatform() ? new CapacitorLocationAdapter() : new WebLocationAdapter();
}
