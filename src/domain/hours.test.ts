import { describe, expect, it } from 'vitest';
import {
  formatHours,
  fromCentiHours,
  roundHours,
  sumHours,
  toCentiHours,
} from '@/domain/hours';

describe('hours precision helpers', () => {
  it('avoids IEEE-754 floating-point drift during sums and rounding', () => {
    expect(sumHours([0.1, 0.2])).toBe(0.3);
    expect(sumHours([1.25, 2.35, 0.4])).toBe(4);
    expect(roundHours(1.005)).toBe(1.01);
    expect(fromCentiHours(-0)).toBe(0);
    expect(toCentiHours(2.75)).toBe(275);
  });

  it('rejects non-finite values', () => {
    expect(() => toCentiHours(Number.NaN)).toThrow(RangeError);
    expect(() => toCentiHours(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it('formats integer and decimal hours cleanly', () => {
    expect(formatHours(0)).toBe('0');
    expect(formatHours(4)).toBe('4');
    expect(formatHours(1.5)).toBe('1.5');
    expect(formatHours(1.25)).toBe('1.25');
  });
});
