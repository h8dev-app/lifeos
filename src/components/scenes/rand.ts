/** Seeded random numbers: scenes draw the same trees and stars every time. */
export function rng(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** A wavy line from x0 to x1 (period `len`, height `amp`) at height y. */
export function wave(y: number, amp: number, len: number, x0 = -400, x1 = 2000): string {
  let d = `M${x0} ${y}`;
  for (let x = x0; x < x1; x += len) d += ` q${len / 4} ${-amp} ${len / 2} 0 t${len / 2} 0`;
  return d;
}
