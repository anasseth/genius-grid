// Deterministic, seeded shuffle used to randomize answer-option order at render
// time. It must be deterministic so that re-renders (e.g. the 1-second quiz timer)
// do NOT reshuffle the options mid-question — same seed always yields the same order.
//
// Seeding by `attemptId + questionId` means each attempt (and each student) sees a
// different but stable order, so answer position carries no signal and a leaked
// "always pick B" key is useless.

function hashString(str: string): number {
  // FNV-1a 32-bit hash → stable numeric seed from a string.
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Returns a new array shuffled deterministically from `seed` (Fisher–Yates). */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const rand = mulberry32(hashString(seed))
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
