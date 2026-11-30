'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from 'antd';
import { LoadingOutlined, ReloadOutlined } from '@ant-design/icons';
import { useTranslations } from 'next-intl';

export interface AdminRefreshControlProps<T> {
  /** 当前列表数据：条目 id 集合变化即视为「取到了新数据」，用来更新时间戳与新增数 */
  rows: T[];
  /** 取数中（列表 hook 的 isRefreshing） */
  isRefreshing: boolean;
  /** 触发重新取数（列表 hook 的 refresh） */
  onRefresh: () => void;
  /** 最近一次取数的错误；有错且不在取数中时显示「刷新失败，点此重试」 */
  error?: unknown;
  /** 稳定 id 取值器，默认取 row.id */
  getId?: (row: T) => string | number;
  /** 卡片标题里用紧凑形态：只画按钮，不画时间戳 */
  compact?: boolean;
  /** 按钮的 aria-label / title 覆盖（默认「刷新列表」，配置类页面传自己的文案） */
  label?: string;
  className?: string;
}

const defaultGetId = (row: unknown): string | number => {
  const id = (row as { id?: string | number } | null)?.id;
  return id ?? '';
};

const pad = (n: number) => String(n).padStart(2, '0');

/** 固定时:分:秒，不依赖浏览器 locale（同一页不能出现两种时间格式）。 */
const formatClock = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

/** 数据超过这个时长没更新就把时间戳标橙，提示可能是旧的。 */
const STALE_AFTER_MS = 5 * 60 * 1000;
/** 「新增 N 条」自动消失时长。 */
const ADDED_NOTICE_MS = 8000;

/**
 * 后台列表的统一刷新控件：时间戳 + 图标按钮。
 *
 * 只负责「触发 + 反馈」，不碰取数：rows / isRefreshing / onRefresh 都来自各页已有的
 * 列表 hook（useAdminList 的 refresh 与 isRefreshing），因此接一行即可，零接口改动。
 *
 * 反馈口径：成功不弹 toast（每次点都跳提示太吵），但刷新后当前页出现新条目时，
 * 在时间戳旁显示「新增 N 条」并在 8 秒后消失。
 */
export function AdminRefreshControl<T>({
  rows,
  isRefreshing,
  onRefresh,
  error,
  getId = defaultGetId,
  compact = false,
  label,
  className,
}: AdminRefreshControlProps<T>) {
  const t = useTranslations('admin.common');
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [added, setAdded] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // 点击刷新前的 id 快照，用来算「新增 N 条」
  const snapshotRef = useRef<Set<string> | null>(null);
  const wasRefreshingRef = useRef(false);
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const ids = rows.map((row) => String(getId(row)));
  const signature = ids.join('|');

  // 数据变了（首次到达、翻页、改筛选、手动刷新）都换时间戳。
  // 这里是「记录数据到达时刻」，不是拿状态去驱动另一个状态，没有级联渲染风险。
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUpdatedAt(Date.now());
  }, [signature]);

  // 手动刷新结束后算增量：只认「点了按钮」触发的那一次，翻页/筛选不算新增
  useEffect(() => {
    if (isRefreshing) {
      wasRefreshingRef.current = true;
      return;
    }
    if (!wasRefreshingRef.current) return;
    wasRefreshingRef.current = false;
    setUpdatedAt(Date.now());

    const snapshot = snapshotRef.current;
    snapshotRef.current = null;
    if (!snapshot) return;

    const addedCount = ids.filter((id) => !snapshot.has(id)).length;
    setAdded(addedCount > 0 ? addedCount : null);
    if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    if (addedCount > 0) {
      addedTimerRef.current = setTimeout(() => setAdded(null), ADDED_NOTICE_MS);
    }
    // ids 由 signature 决定，这里只需要在刷新结束时跑一次
  }, [isRefreshing, signature]);

  // 时间戳的「过期变橙」需要一个慢心跳
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30 * 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(
    () => () => {
      if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    },
    [],
  );

  const handleRefresh = useCallback(() => {
    if (isRefreshing) return;
    snapshotRef.current = new Set(ids);
    setAdded(null);
    onRefresh();
  }, [isRefreshing, signature, onRefresh]);

  const hasError = Boolean(error) && !isRefreshing;
  const stale = updatedAt !== null && now - updatedAt > STALE_AFTER_MS;

  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ''}`}>
      {added !== null && (
        <span className="whitespace-nowrap text-xs text-green-600">
          {t('added_items', { count: added })}
        </span>
      )}
      {hasError && (
        <button
          type="button"
          onClick={handleRefresh}
          className="whitespace-nowrap text-xs text-red-500 hover:underline"
        >
          {t('refresh_failed')}
        </button>
      )}
      {!compact && updatedAt !== null && (
        <span
          className={`hidden whitespace-nowrap text-xs md:inline ${
            stale ? 'text-orange-500' : 'text-app-tertiary'
          }`}
        >
          {t('updated_at', { time: formatClock(updatedAt) })}
        </span>
      )}
      <Button
        size="small"
        aria-label={label ?? t('refresh_list')}
        title={label ?? t('refresh_list')}
        disabled={isRefreshing}
        icon={isRefreshing ? <LoadingOutlined /> : <ReloadOutlined />}
        onClick={handleRefresh}
      />
    </span>
  );
}
