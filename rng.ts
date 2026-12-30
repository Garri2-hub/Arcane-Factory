/** Ruido determinista a partir de una semilla: mismo mundo en cualquier dispositivo. */
export function hash2(seed: number, x: number, y: number): number {
  let h = seed ^ Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const smooth = (t: number) => t * t * (3 - 2 * t);
export function noise(seed: number, x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const u = smooth(x - xi), v = smooth(y - yi);
  const a = hash2(seed, xi, yi), b = hash2(seed, xi + 1, yi);
  const c = hash2(seed, xi, yi + 1), d = hash2(seed, xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(seed: number, x: number, y: number, oct = 3): number {
  let s = 0, a = 0.5, t = 0;
  for (let i = 0; i < oct; i++) { s += a * noise(seed + i * 1013, x, y); t += a; a *= 0.5; x *= 2.03; y *= 2.03; }
  return s / t;
}
export function seedFromText(t: string): number {
  if (/^\d{1,9}$/.test(t.trim())) return Number(t.trim());
  let h = 2166136261;
  for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) % 1000000000;
}
