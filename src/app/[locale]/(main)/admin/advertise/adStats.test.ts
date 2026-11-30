import { describe, expect, it } from 'vitest';
import { ctrUnavailable, formatAdStats } from './adStats';

/**
 * 文档站广告只统计点击、不做曝光上报，列表里不能把「没有曝光数据」显示成 0% ——
 * 那读起来像投放失败。判定抽成纯函数，钉住这个口径。
 */
describe('formatAdStats', () => {
  it('有曝光时给出 曝光 / 点击 (CTR)', () => {
    expect(formatAdStats(1000, 42)).toBe('1000 / 42 (4.2%)');
  });

  it('CTR 保留一位小数', () => {
    expect(formatAdStats(3, 1)).toBe('3 / 1 (33.3%)');
  });

  it('没有曝光时只给 曝光 / 点击，不写 CTR', () => {
    expect(formatAdStats(0, 7)).toBe('0 / 7');
  });

  it('点击为 0 也一样', () => {
    expect(formatAdStats(0, 0)).toBe('0 / 0');
    expect(formatAdStats(10, 0)).toBe('10 / 0 (0.0%)');
  });
});

describe('ctrUnavailable', () => {
  it('只有曝光为 0 时不可用', () => {
    expect(ctrUnavailable(0)).toBe(true);
    expect(ctrUnavailable(1)).toBe(false);
  });
});
