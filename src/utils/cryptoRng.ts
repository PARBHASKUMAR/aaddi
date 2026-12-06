/**
 * Cryptographically secure, unbiased random utilities backed strictly by
 * window.crypto.getRandomValues().
 */

function getCryptoApi(): Crypto {
  if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    return globalThis.crypto;
  }
  throw new Error('Web Crypto API (crypto.getRandomValues) is required for fair game randomness.');
}

/**
 * Returns an unbiased 53-bit precision uniform float in [0, 1).
 */
export function cryptoUniform(): number {
  const cryptoApi = getCryptoApi();
  const buf = new Uint32Array(2);
  cryptoApi.getRandomValues(buf);
  const high = buf[0] >>> 5; // 27 bits
  const low = buf[1] >>> 6; // 26 bits
  return (high * 67108864 + low) / 9007199254740992; // 2^53
}

/**
 * Returns an unbiased integer in [0, maxExclusive - 1] using rejection sampling
 * to prevent modulo bias.
 */
export function cryptoInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error('maxExclusive must be a positive integer.');
  }
  if (maxExclusive === 1) return 0;

  const cryptoApi = getCryptoApi();
  const range = 0x100000000; // 2^32
  const limit = range - (range % maxExclusive);
  const buf = new Uint32Array(1);

  let value = 0;
  do {
    cryptoApi.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);

  return value % maxExclusive;
}

/**
 * Returns an unbiased integer in [minInclusive, maxInclusive].
 */
export function cryptoIntRange(minInclusive: number, maxInclusive: number): number {
  return minInclusive + cryptoInt(maxInclusive - minInclusive + 1);
}

/**
 * Returns a shuffled copy of an array using Fisher-Yates + cryptoInt.
 */
export function cryptoShuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = cryptoInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
