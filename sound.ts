let ctx: AudioContext | null = null;
export const audio = { on: true };
try { audio.on = localStorage.getItem('af-sound') !== '0'; } catch { /* sin almacenamiento */ }
export function toggleSound() { audio.on = !audio.on; try { localStorage.setItem('af-sound', audio.on ? '1' : '0'); } catch { /* sin almacenamiento */ } }

type Name = 'place' | 'demolish' | 'bad' | 'gather' | 'click' | 'research' | 'coin';
const S: Record<Name, [OscillatorType, number, number, number, number][]> = {
  // [onda, frecuencia inicial, final, inicio, duración]
  place: [['square', 180, 90, 0, 0.07], ['triangle', 420, 380, 0.03, 0.06]], demolish: [['sawtooth', 160, 50, 0, 0.16]], bad: [['square', 140, 110, 0, 0.1]],
  gather: [['triangle', 300, 460, 0, 0.06]], click: [['triangle', 520, 480, 0, 0.03]], coin: [['square', 880, 880, 0, 0.05], ['square', 1320, 1320, 0.06, 0.1]],
  research: [['triangle', 392, 392, 0, 0.16], ['triangle', 523, 523, 0.12, 0.16], ['triangle', 659, 659, 0.24, 0.16], ['triangle', 784, 784, 0.36, 0.4]],
};
export function sfx(n: Name) {
  if (!audio.on) return;
  try {
    ctx ??= new AudioContext();
    for (const [w, a, b, t, d] of S[n]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + t;
      o.type = w; o.frequency.setValueAtTime(a, at); o.frequency.linearRampToValueAtTime(b, at + d);
      g.gain.setValueAtTime(0.05, at); g.gain.exponentialRampToValueAtTime(0.0005, at + d);
      o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + d);
    }
  } catch { /* audio no disponible */ }
}
