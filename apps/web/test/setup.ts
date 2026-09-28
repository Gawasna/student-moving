/**
 * Frontend Test Setup & Browser Polyfill for Node.js Runner
 * Scoped exclusively to apps/web tests that require window/storage globals.
 */
export function setupWebTestEnvironment(): void {
  if (typeof globalThis.localStorage === 'undefined') {
    const store = new Map<string, string>();
    globalThis.localStorage = {
      getItem: (key: string): string | null => store.get(key) || null,
      setItem: (key: string, val: string): void => {
        store.set(key, String(val));
      },
      removeItem: (key: string): void => {
        store.delete(key);
      },
      clear: (): void => {
        store.clear();
      },
      key: (i: number): string | null => Array.from(store.keys())[i] || null,
      get length(): number {
        return store.size;
      },
    } as Storage;
  }

  if (typeof globalThis.navigator !== 'undefined') {
    Object.defineProperty(globalThis.navigator, 'onLine', {
      value: true,
      configurable: true,
      writable: true,
    });
  }
}
