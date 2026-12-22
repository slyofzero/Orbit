// Ids of the platform database (db/platform/): a prefix and 12 hex characters, never a counter.

/** The same words always give the same id, so moving the same backup twice, or on two devices, makes the same rows.
 *  (Two 32-bit string hashes, 48 bits kept: only to name rows, never for security.) */
export function stableId(prefix: string, ...parts: readonly (string | number)[]): string {
  const s = JSON.stringify(parts);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, "0");
  return `${prefix}_${(hex(b) + hex(a)).slice(0, 12)}`;
}
