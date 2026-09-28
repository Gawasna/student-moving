import fs from 'fs';
import path from 'path';
import { StoragePort } from './storage.port';

/**
 * Filesystem Storage Adapter
 * Conforms to MIGRATION-002A (Section 4 & 6)
 * Supports local filesystem or mounted network share (SMB / NFS).
 */
export class FilesystemStorageAdapter implements StoragePort {
  private readonly storageRoot: string;

  constructor(storageRoot: string) {
    this.storageRoot = path.resolve(storageRoot);
    this.ensureDirectoryExists(this.storageRoot);
  }

  private ensureDirectoryExists(dirPath: string): void {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  }

  private resolveSafePath(key: string): string {
    const cleanKey = key.replace(/^\/+/, '');
    if (cleanKey.includes('..') || path.isAbsolute(cleanKey)) {
      throw new Error(`Path traversal attempt rejected for storage key: ${key}`);
    }

    const resolved = path.resolve(this.storageRoot, cleanKey);
    if (!resolved.startsWith(this.storageRoot)) {
      throw new Error(`Path escape detected for storage key: ${key}`);
    }

    return resolved;
  }

  async put(key: string, data: Buffer, _contentType?: string): Promise<void> {
    const targetPath = this.resolveSafePath(key);
    const parentDir = path.dirname(targetPath);
    this.ensureDirectoryExists(parentDir);

    const tempFile = `${targetPath}.tmp-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    await fs.promises.writeFile(tempFile, data);
    await fs.promises.rename(tempFile, targetPath);
  }

  async get(key: string): Promise<Buffer> {
    const targetPath = this.resolveSafePath(key);
    return await fs.promises.readFile(targetPath);
  }

  async delete(key: string): Promise<void> {
    const targetPath = this.resolveSafePath(key);
    if (fs.existsSync(targetPath)) {
      await fs.promises.unlink(targetPath);
    }
  }

  async exists(key: string): Promise<boolean> {
    const targetPath = this.resolveSafePath(key);
    try {
      await fs.promises.access(targetPath, fs.constants.F_OK);
      return true;
    } catch {
      return false;
    }
  }

  async checkHealth(): Promise<boolean> {
    try {
      this.ensureDirectoryExists(this.storageRoot);
      await fs.promises.access(this.storageRoot, fs.constants.R_OK | fs.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  }
}
