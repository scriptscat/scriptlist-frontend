/**
 * 后台列表里「曝光 / 点击 (CTR)」的展示文本。
 *
 * 文档站广告（`docs-banner`）在构建期烘焙进静态页面，没有曝光上报，`impressions`
 * 恒为 0。这时不能显示 `0%`——那看起来像投放失败，而不是「这条口径不统计曝光」；
 * 直接不写 CTR，由调用方补一句说明。
 */
export function formatAdStats(impressions: number, clicks: number): string {
  const base = `${impressions} / ${clicks}`;
  if (impressions <= 0) return base;
  return `${base} (${((clicks / impressions) * 100).toFixed(1)}%)`;
}

/** 该条目的 CTR 是否不可用（没有曝光数据），调用方据此给出说明。 */
export function ctrUnavailable(impressions: number): boolean {
  return impressions <= 0;
}
