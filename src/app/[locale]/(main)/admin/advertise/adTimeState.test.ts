import { describe, expect, it } from 'vitest';
import { resolveAdTimeState } from './adTimeState';

const NOW = 1_700_000_000;

describe('resolveAdTimeState', () => {
  it('未配置排期时视为长期投放', () => {
    expect(resolveAdTimeState({ start_at: 0, end_at: 0 }, NOW)).toBe('live');
  });

  it('只有开始时间且已到点 → live', () => {
    expect(resolveAdTimeState({ start_at: NOW - 60, end_at: 0 }, NOW)).toBe(
      'live',
    );
  });

  it('只有结束时间且已过 → expired', () => {
    expect(resolveAdTimeState({ start_at: 0, end_at: NOW - 1 }, NOW)).toBe(
      'expired',
    );
  });

  it('结束时刻当秒仍可投放，与后端 now > end_at 的口径一致', () => {
    expect(resolveAdTimeState({ start_at: 0, end_at: NOW }, NOW)).toBe('live');
  });

  it('开始时间未到 → pending', () => {
    expect(resolveAdTimeState({ start_at: NOW + 1, end_at: 0 }, NOW)).toBe(
      'pending',
    );
  });

  it('窗口内 → live', () => {
    expect(
      resolveAdTimeState({ start_at: NOW - 10, end_at: NOW + 10 }, NOW),
    ).toBe('live');
  });

  it('窗口结束后才算过期，不因开始时间已过而误判', () => {
    expect(
      resolveAdTimeState({ start_at: NOW - 100, end_at: NOW - 1 }, NOW),
    ).toBe('expired');
  });
});
