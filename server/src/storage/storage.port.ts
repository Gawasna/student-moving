/**
 * Binary Storage Port
 * Conforms to MIGRATION-002A (Section 3: StoragePort)
 */
export interface StoragePort {
  /**
   * Write binary data to storage key
   * Key is application-level (e.g. 'evidence/uuid.jpg')
   */
  put(key: string, data: Buffer, contentType?: string): Promise<void>;

  /**
   * Retrieve binary data by storage key
   */
  get(key: string): Promise<Buffer>;

  /**
   * Delete binary artifact by storage key
   */
  delete(key: string): Promise<void>;

  /**
   * Check if artifact exists
   */
  exists(key: string): Promise<boolean>;

  /**
   * Infrastructure readiness check
   */
  checkHealth(): Promise<boolean>;
}
