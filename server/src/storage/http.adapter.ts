import { StoragePort } from './storage.port';

/**
 * HTTP Storage Adapter
 * Conforms to MIGRATION-002A (Section 25 & 26)
 * Connects Laptop backend to Homelab lightweight storage service over private network.
 */
export class HttpStorageAdapter implements StoragePort {
  private readonly endpoint: string;

  constructor(endpoint: string) {
    this.endpoint = endpoint.replace(/\/+$/, '');
  }

  private buildUrl(key: string): string {
    const cleanKey = key.replace(/^\/+/, '');
    return `${this.endpoint}/${cleanKey}`;
  }

  async put(key: string, data: Buffer, contentType?: string): Promise<void> {
    const url = this.buildUrl(key);
    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType || 'application/octet-stream',
      },
      body: new Uint8Array(data),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(`Failed to put artifact to ${url} [HTTP ${res.status}]: ${errText}`);
    }
  }

  async get(key: string): Promise<Buffer> {
    const url = this.buildUrl(key);
    const res = await fetch(url, { method: 'GET' });

    if (!res.ok) {
      if (res.status === 404) {
        throw new Error(`Artifact '${key}' not found on storage service`);
      }
      throw new Error(`Failed to get artifact from ${url} [HTTP ${res.status}]`);
    }

    const arrayBuffer = await res.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  async delete(key: string): Promise<void> {
    const url = this.buildUrl(key);
    const res = await fetch(url, { method: 'DELETE' });

    if (!res.ok && res.status !== 404) {
      throw new Error(`Failed to delete artifact from ${url} [HTTP ${res.status}]`);
    }
  }

  async exists(key: string): Promise<boolean> {
    const url = this.buildUrl(key);
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Range: 'bytes=0-0' },
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async checkHealth(): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);

      const res = await fetch(`${this.endpoint}/health`, {
        method: 'GET',
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      return res.ok;
    } catch {
      return false;
    }
  }
}
