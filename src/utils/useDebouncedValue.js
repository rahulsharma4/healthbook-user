import { useEffect, useState } from "react";

/**
 * Returns a debounced copy of `value` after `delayMs`.
 */
export function useDebouncedValue(value, delayMs = 300) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), Math.max(0, Number(delayMs) || 0));
    return () => window.clearTimeout(t);
  }, [value, delayMs]);

  return debounced;
}

