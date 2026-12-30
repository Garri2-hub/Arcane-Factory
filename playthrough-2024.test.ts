import { describe, expect, it } from 'vitest';
import { TECHS } from './techs';
import { playthrough } from './bot';

describe('partida completa automática', () => {
  const seed = 2024;
  it(`semilla ${seed}: se investigan las ${TECHS.length} tecnologías de los cinco niveles sin trucos`, () => {
    const { s, log } = playthrough(seed, 12 * 3600);
    const by: Record<number, string> = {};
    for (const l of log) by[l.tech.level] = `${Math.round(l.sec / 60)} min`;
    console.log(`semilla ${seed} — última tecnología de cada nivel:`, JSON.stringify(by), log.map(l => `${l.tech.id}@${Math.round(l.sec / 60)}`).join(' '));
    expect(TECHS.filter(t => !s.techs.has(t.id)).map(t => t.id)).toEqual([]);
    expect(s.won).toBe(true);
  }, 300000);
});
