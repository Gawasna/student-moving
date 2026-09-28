import { Geolocation, Position } from '@capacitor/geolocation';
import { Capacitor } from '@capacitor/core';

export interface LocationCoordinates {
  latitude: number;
  longitude: number;
  accuracy?: number;
  timestamp: number;
}

export interface LocationPort {
  getCurrentLocation(): Promise<LocationCoordinates | null>;
}

export class CapacitorLocationAdapter implements LocationPort {
  async getCurrentLocation(): Promise<LocationCoordinates | null> {
    try {
      const position: Position = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10000,
      });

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
