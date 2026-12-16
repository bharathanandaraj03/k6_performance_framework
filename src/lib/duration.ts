const UNIT_SECONDS: Record<string, number> = {
  ms: 0.001,
  s: 1,
  m: 60,
  h: 3600,
};

/**
 * Parses a k6-style duration made of concatenated `<number><unit>` segments
 * (`ms`, `s`, `m`, `h`), such as `30s`, `1m30s`, `500ms` or `1.5m`.
 * Whitespace between segments is ignored. Returns the total in seconds.
 */
export function parseDurationSeconds(value: string): number {
  const compact = value.replace(/\s+/g, '');
  if (compact.length === 0) {
    throw new Error(`Invalid duration "${value}"`);
  }

  const pattern = /(\d+(?:\.\d+)?)(ms|s|m|h)/g;
  let total = 0;
  let consumed = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(compact)) !== null) {
    if (match.index !== consumed) {
      throw new Error(`Invalid duration "${value}"`);
    }
    consumed += match[0].length;
    total += Number(match[1]) * UNIT_SECONDS[match[2]];
  }

  if (consumed !== compact.length || !Number.isFinite(total) || total <= 0) {
    throw new Error(`Invalid duration "${value}"`);
  }
  return total;
}
