import type { AdminAdvertise } from '@/lib/api/services/advertise';

/**
 * 广告按排期处于哪个阶段：
 * - `expired` 已过排期结束时间，后端不再投放；
 * - `pending` 未到排期开始时间，后端暂不投放；
 * - `live`    在排期内（含未配置排期的长期广告）。
 *
 * 判定口径必须与后端 `Advertise.IsServable` 一致：`now < start_at` 算未开始，
 * `now > end_at` 才算过期（等于结束时刻时仍可投放），0 表示该端不限。
 */
export type AdTimeState = 'expired' | 'pending' | 'live';

export function resolveAdTimeState(
  ad: Pick<AdminAdvertise, 'start_at' | 'end_at'>,
  nowSec: number = Math.floor(Date.now() / 1000),
): AdTimeState {
  if (ad.end_at > 0 && nowSec > ad.end_at) return 'expired';
  if (ad.start_at > 0 && nowSec < ad.start_at) return 'pending';
  return 'live';
}
