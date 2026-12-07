// Typed helpers for the fixed id lists (regions, plants, materials …): one checked place instead of a cast at every use.

/** A record with one entry per id, built from the full id list. */
export function recordOf<K extends string, V>(ids: readonly K[], value: (id: K) => V): Record<K, V> {
  // SAFETY: fromEntries types its result as string-keyed; it holds one entry per id, and callers pass the complete id list for K.
  return Object.fromEntries(ids.map((id) => [id, value(id)])) as Record<K, V>;
}

/** The keys of a record built in this codebase with a known key type. */
export function keysOf<K extends string, V>(record: Partial<Record<K, V>>): K[] {
  // SAFETY: callers pass constants or local tallies written only with K keys, so no other keys exist at runtime.
  return Object.keys(record) as K[];
}

/** Parse a string from outside the type system (a select value, a stored tab name) into one of the allowed ids. */
export function oneOf<const T extends string>(allowed: readonly T[], value: string, fallback: NoInfer<T>): T {
  return allowed.find((id) => id === value) ?? fallback;
}
