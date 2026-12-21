import { describe, expect, it } from 'vitest';
import { iniciativaBody } from '../src/validation.js';

const base = { pilarId: 'p1', nombre: 'X', start: '2026-01-10', end: '2026-01-20' };

describe('iniciativaBody', () => {
  it('rechaza start > end', () => {
    expect(iniciativaBody.safeParse({ ...base, start: '2026-02-01' }).success).toBe(false);
  });
  it('acepta start <= end', () => {
    expect(iniciativaBody.safeParse(base).success).toBe(true);
    expect(iniciativaBody.safeParse({ ...base, end: '2026-01-10' }).success).toBe(true);
  });
  it('rechaza campos desconocidos', () => {
    expect(iniciativaBody.safeParse({ ...base, extra: 1 }).success).toBe(false);
  });
});
