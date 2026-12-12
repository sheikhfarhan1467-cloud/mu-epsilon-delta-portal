import { useRef, useState, type SetStateAction } from "react";
export function readLocal<T>(
  key: string,
  fallback: T,
  valid?: (value: unknown) => boolean,
): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const value: unknown = JSON.parse(raw);
    return valid && !valid(value) ? fallback : (value as T);
  } catch {
    return fallback;
  }
}
export const isStringArray = (value: unknown) =>
  Array.isArray(value) && value.every((item) => typeof item === "string");
export function useLocal<T>(
  key: string,
  fallback: T,
  valid?: (value: unknown) => boolean,
) {
  const [value, setValue] = useState<T>(() => readLocal(key, fallback, valid));
  const [error, setError] = useState(false);
  const current = useRef(value);
  function update(next: SetStateAction<T>) {
    const resolved =
      typeof next === "function"
        ? (next as (value: T) => T)(current.current)
        : next;
    current.current = resolved;
    setValue(resolved);
    try {
      localStorage.setItem(key, JSON.stringify(resolved));
      setError(false);
    } catch {
      setError(true);
    }
  }
  return [value, update, error] as const;
}
