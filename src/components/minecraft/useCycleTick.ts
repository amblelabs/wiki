import { useEffect, useState } from 'react';

const listeners = new Set<() => void>();
let globalTick = 0;
let intervalId: ReturnType<typeof setInterval> | null = null;

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!intervalId && typeof window !== 'undefined') {
    intervalId = setInterval(() => {
      globalTick += 1;
      listeners.forEach((fn) => fn());
    }, 1500);
  }
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
  };
}

export function useCycleTick(enabled: boolean): number {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    setTick(globalTick);
    return subscribe(() => setTick(globalTick));
  }, [enabled]);

  return tick;
}