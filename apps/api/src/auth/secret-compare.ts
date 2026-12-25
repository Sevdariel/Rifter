import { createHash, timingSafeEqual } from "node:crypto";

/** Compares opaque secrets without making length or prefix timing observable. */
export function secretsEqual(provided: string, expected: string): boolean {
  const providedHash = createHash("sha256").update(provided, "utf8").digest();
  const expectedHash = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(providedHash, expectedHash);
}
