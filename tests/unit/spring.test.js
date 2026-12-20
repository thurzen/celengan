import { describe, it, expect, vi } from 'vitest';
import { tracker, project, rubber, cssEasing, SPRING, params } from '../../src/spring.js';

describe('P4-22 shared spring engine', () => {
  it('release velocity comes from the last ~80 ms, not the average since touch', () => {
    let now = 0; vi.spyOn(performance, 'now').mockImplementation(() => now);
    const t = tracker();
    // slow for 400 ms, then a fast flick in the last 60 ms
    for (; now <= 400; now += 16) t.add(now * 0.1, now);
    for (let i = 0; i < 4; i++) { now += 16; t.add(40 + i * 30 + 30, now); }
    expect(t.velocity()).toBeGreaterThanOrEqual(1400);
    // the finger rested before letting go: no fling
    now += 150; expect(t.velocity()).toBe(0);
    vi.restoreAllMocks();
  });
  it('momentum projection and rubber-banding', () => {
    expect(project(1000)).toBeCloseTo(499, 0);
    expect(project(-1000, 0.99)).toBeCloseTo(-99, 0);
    expect(rubber(100, 400)).toBeLessThan(100);
    expect(rubber(1e6, 400)).toBeLessThan(400 * 0.56 / 0.55 + 1);
  });
  it('tokens: no bounce means no overshoot, CSS easing ends at 1', () => {
    const e = cssEasing(SPRING.sheet);
    const vals = e.easing.slice(7, -1).split(',').map(Number);
    expect(Math.max(...vals)).toBeLessThanOrEqual(1.0005);
    expect(vals.at(-1)).toBe(1);
    const b = cssEasing(SPRING.release).easing.slice(7, -1).split(',').map(Number);
    expect(Math.max(...b)).toBeGreaterThan(1); // a released drag may overshoot a little
    expect(params(SPRING.sheet).zeta).toBe(1);
  });
});
