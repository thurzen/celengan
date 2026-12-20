import { describe, it, expect } from 'vitest';
import { toKeys, fromKeys, press, showKeys } from '../../src/amount.js';

const type = (keys, cur) => keys.reduce((t, k) => press(t, k, cur), '');

describe('P0-1 amounts keep decimals for non-IDR', () => {
  it('opening $12.50 and saving keeps 12.50', () => {
    const t = toKeys(12.5, 'USD');
    expect(t).toBe('12,50');
    expect(fromKeys(t, 'USD')).toBe(12.5);
  });
  it('typing 1 2 , 5 0 in USD gives 12.50', () => {
    expect(fromKeys(type(['1', '2', ',', '5', '0'], 'USD'), 'USD')).toBe(12.5);
  });
  it('caps fraction at the currency decimals and ignores a second comma', () => {
    expect(type(['1', ',', '2', '3', '4', ','], 'USD')).toBe('1,23');
  });
  it('rupiah has no decimals: comma is ignored', () => {
    expect(type(['5', ',', '0'], 'IDR')).toBe('50');
    expect(toKeys(12.6, 'IDR')).toBe('13');
  });
  it('calculator mode works with decimals', () => {
    expect(fromKeys(type(['2', ',', '5', '×', '3'], 'USD'), 'USD')).toBe(7.5);
    expect(fromKeys('10,10+0,20', 'EUR')).toBe(10.3);
  });
  it('display keeps the typed comma', () => {
    expect(showKeys('1250,5')).toBe('1.250,5');
    expect(showKeys('')).toBe('0');
  });
  it('delete and leading zeros', () => {
    expect(type(['0', '0', '7'], 'IDR')).toBe('7');
    expect(press('12,5', 'del', 'USD')).toBe('12,');
  });
});
