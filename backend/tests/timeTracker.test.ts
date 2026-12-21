import { describe, it, expect } from 'vitest';
import { timeTrackerPercent, timeTrackerStatus } from '../src/domain.js';

describe('Time Tracker', () => {
  it('calcula porcentaje de tiempo correctamente (Ene 1 - Dic 31, hoy Jun 1 ≈ 41%)', () => {
    const pct = timeTrackerPercent(new Date('2024-01-01'), new Date('2024-12-31'), new Date('2024-06-01'));
    expect(pct).toBeCloseTo(41.6, 0);
  });

  it('acota el porcentaje entre 0 y 100', () => {
    expect(timeTrackerPercent(new Date('2030-01-01'), new Date('2030-12-31'), new Date('2020-01-01'))).toBe(0);
    expect(timeTrackerPercent(new Date('2020-01-01'), new Date('2020-12-31'), new Date('2030-01-01'))).toBe(100);
  });

  it('retorna rojo cuando > 90%', () => {
    expect(timeTrackerStatus(new Date('2024-01-01'), new Date('2024-12-31'), new Date('2024-12-20'))).toBe('red');
  });

  it('retorna amarillo cuando > 70%', () => {
    expect(timeTrackerStatus(new Date('2024-01-01'), new Date('2024-12-31'), new Date('2024-09-15'))).toBe('yellow');
  });

  it('retorna verde cuando <= 70%', () => {
    expect(timeTrackerStatus(new Date('2024-01-01'), new Date('2024-12-31'), new Date('2024-03-01'))).toBe('green');
  });
});
