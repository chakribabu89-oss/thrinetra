import { describe, expect, it } from 'vitest';
import { formatCallDuration } from './callFormat';

describe('call duration formatting', () => {
  it('formats seconds and minutes for a normal call', () => {
    expect(formatCallDuration(0)).toBe('00:00');
    expect(formatCallDuration(9)).toBe('00:09');
    expect(formatCallDuration(65)).toBe('01:05');
    expect(formatCallDuration(600)).toBe('10:00');
  });

  it('adds hours only for long calls', () => {
    expect(formatCallDuration(3_661)).toBe('01:01:01');
  });

  it('keeps invalid or negative values safe', () => {
    expect(formatCallDuration(-4)).toBe('00:00');
    expect(formatCallDuration(Number.NaN)).toBe('00:00');
  });
});
