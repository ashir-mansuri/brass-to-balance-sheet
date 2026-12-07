// A number that glides to its new value (about a third of a second) so students notice what moved.
// Respects "reduce motion" and stays instant on the first render.
import { useEffect, useRef, useState } from 'react';

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function Count({ value, format, duration = 380 }: { value: number; format: (n: number) => string; duration?: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  const raf = useRef<number>(0);
  useEffect(() => {
    const start = from.current ?? value;
    from.current = value;

    if (start === value || reduced() || !Number.isFinite(start) || !Number.isFinite(value)) {
      setShown(value);

      return;
    }

    const t0 = performance.now();

    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / duration);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(k >= 1 ? value : start + (value - start) * e);

      if (k < 1) raf.current = requestAnimationFrame(step);
    };

    raf.current = requestAnimationFrame(step);

    return () => cancelAnimationFrame(raf.current ?? 0);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  return <>{format(shown)}</>;
}
