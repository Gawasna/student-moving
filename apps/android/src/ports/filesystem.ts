import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Capacitor } from '@capacitor/core';

export interface FileStoragePort {
  writeFile(path: string, data: string): Promise<string>;
  readFile(path: string): Promise<string>;
  deleteFile(path: string): Promise<void>;
}

export class CapacitorFileAdapter implements FileStoragePort {
  async writeFile(path: string, data: string): Promise<string> {
    const result = await Filesystem.writeFile({
      path,
      data,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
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

  async deleteFile(path: string): Promise<void> {
    await Filesystem.deleteFile({
      path,
      directory: Directory.Data,
    });
  }
}

export class BrowserFileAdapter implements FileStoragePort {
  private prefix = 'sm_file_';

  async writeFile(path: string, data: string): Promise<string> {
    localStorage.setItem(this.prefix + path, data);
    return `localstorage://${path}`;
  }

  async readFile(path: string): Promise<string> {
    return localStorage.getItem(this.prefix + path) || '';
  }

  async deleteFile(path: string): Promise<void> {
    localStorage.removeItem(this.prefix + path);
  }
}

export function createFileStorageAdapter(): FileStoragePort {
  return Capacitor.isNativePlatform() ? new CapacitorFileAdapter() : new BrowserFileAdapter();
}
