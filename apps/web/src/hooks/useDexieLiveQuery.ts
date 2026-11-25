import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';

export function useDexieLiveQuery<T>(
  querier: () => Promise<T> | T,
  deps: unknown[],
  defaultValue: T
): { data: T; isLoading: boolean; error: Error | null } {
  const [data, setData] = useState<T>(defaultValue);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    const subscription = liveQuery(querier).subscribe({
      next: (value) => {
        if (!active) return;
        setData(value);
        setError(null);
        setIsLoading(false);
      },
      error: (err) => {
        if (!active) return;
        setError(err instanceof Error ? err : new Error(String(err)));
        setIsLoading(false);
      },
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, isLoading, error };
}
