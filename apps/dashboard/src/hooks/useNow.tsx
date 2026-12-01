import { useEffect, useState } from 'react';
import { formatRelative } from '@/lib/time';

/** A ticking "now" so relative timestamps stay fresh. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function RelativeTime({ at, now, suffix }: { at: number; now: number; suffix?: string }) {
  return (
    <time dateTime={new Date(at).toISOString()} title={new Date(at).toLocaleString()}>
      {formatRelative(at, now)}
      {suffix ?? ''}
    </time>
  );
}
