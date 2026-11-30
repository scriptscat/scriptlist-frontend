import { describe, expect, it } from 'vitest';
import zhCN from '../../../public/locales/zh-CN/translations.json';
import { AD_SLOT_KEYS, AD_SLOT_META, getAdSlotMeta } from './slots';

const NEW_RAIL_SLOTS = [
  'search-results-rail-left',
  'search-results-rail-right',
  'script-detail-rail-left',
  'script-detail-rail-right',
] as const;

describe('广告位元数据', () => {
  it.each(NEW_RAIL_SLOTS)('%s 是 160×600 的竖栏位', (key) => {
    const meta = getAdSlotMeta(key);
    expect(meta).toBeDefined();
    expect(meta?.variant).toBe('rail');
    expect(meta?.size).toBe('160×600');
  });

  it('docs-banner 属于文档站，主站位属于主站', () => {
    expect(getAdSlotMeta('docs-banner')?.surface).toBe('docs');
    expect(getAdSlotMeta('home-banner')?.surface).toBe('site');
  });

  it('docs-banner 是 970×90 的横幅位', () => {
    // 文档站横幅：scriptcat.org 的构建脚本按 locale 请求同一接口后烘焙进静态页面，
    // key 是跨仓契约，改名会让已发布的文档站静默取不到广告。
    const meta = getAdSlotMeta('docs-banner');
    expect(meta).toBeDefined();
    expect(meta?.variant).toBe('banner');
    expect(meta?.size).toBe('970×90');
  });

  it('广告位 key 不重复', () => {
    expect(new Set(AD_SLOT_KEYS).size).toBe(AD_SLOT_KEYS.length);
  });
});

/**
 * 广告位名称与位置说明是 7 个语种各一份手写条目，加位时极易漏翻，
 * 漏了会让后台下拉直接显示裸 key。以 zh-CN 为基准做一致性断言
 * （其余语种由 scripts/check-translations.mjs 的 pre-commit 钩子兜底）。
 */
describe('广告位翻译完整性', () => {
  const slots = (
    zhCN as unknown as {
      admin: {
        advertise: {
          slots: Record<string, { name?: string; position?: string }>;
        };
      };
    }
  ).admin.advertise.slots;

  it.each(AD_SLOT_META.map((m) => m.key))('%s 有名称与位置说明', (key) => {
    expect(slots[key]?.name, `slots.${key}.name 缺失`).toBeTruthy();
    expect(slots[key]?.position, `slots.${key}.position 缺失`).toBeTruthy();
  });

  it('没有多余的、元数据里不存在的广告位翻译条目', () => {
    expect(Object.keys(slots).sort()).toEqual([...AD_SLOT_KEYS].sort());
  });
});
