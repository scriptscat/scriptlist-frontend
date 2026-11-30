'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { AdminRefreshControl } from './AdminRefreshControl';

export interface AdminListRefreshConfig<T> {
  /** 当前列表数据，用于计算时间戳与「新增 N 条」 */
  rows: T[];
  isRefreshing: boolean;
  onRefresh: () => void;
  error?: unknown;
  /** 覆盖按钮 aria-label（配置类页面用「重新读取配置」这类文案） */
  label?: string;
}

export interface AdminFilterBarProps {
  children: ReactNode;
  /** 只有筛选、没有搜索时常用右对齐 */
  align?: 'start' | 'end';
}

/**
 * 列表页的筛选栏。用于没有独立标题行的场景（页签里的面板、卡片里的子表），
 * 保证与 AdminListPage 的筛选行同样的间距与换行行为，不再各写一个 mb-3 / justify-end。
 */
export function AdminFilterBar({
  children,
  align = 'start',
}: AdminFilterBarProps) {
  return (
    <div
      className={`mb-4 flex flex-wrap items-center gap-2 ${
        align === 'end' ? 'justify-end' : ''
      }`}
    >
      {children}
    </div>
  );
}

export interface AdminListPageProps<T> {
  /** 页面标题 */
  title: ReactNode;
  /** 页头计数，如 1284 → 「共 1284 条」；不传则不显示 */
  total?: number;
  /** 页头右侧的刷新控件；不传则该页没有刷新入口 */
  refresh?: AdminListRefreshConfig<T>;
  /** 页头最右的主操作（新建、批量操作等） */
  actions?: ReactNode;
  /** 筛选控件：只有传了才渲染筛选栏，不传时这一行完全不占位 */
  filters?: ReactNode;
  children: ReactNode;
}

/**
 * 后台列表页的统一骨架：页头（标题 + 计数 + 刷新 + 主操作）→ 筛选栏 → 列表。
 *
 * 存在的理由：15 个列表页各自手写页头，出现了 5 种排法（有的没有标题行、有的把筛选当页头、
 * 有的 justify-between 不换行导致窄屏挤出容器）。骨架收拢到这里，页面只提供列定义、
 * 筛选控件与数据，不再各写一套布局。
 *
 * 分页与空/错/载三态不在这里：它们由 AdminResponsiveList + AdminTable 统一提供，
 * 避免同一份分页逻辑在骨架和列表组件里各存一份。
 */
export function AdminListPage<T>({
  title,
  total,
  refresh,
  actions,
  filters,
  children,
}: AdminListPageProps<T>) {
  const t = useTranslations('admin.common');

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
          <h2 className="text-lg font-semibold">{title}</h2>
          {typeof total === 'number' && (
            <span className="whitespace-nowrap text-xs text-app-tertiary">
              {t('total', { count: total })}
            </span>
          )}
        </div>
        <div className="flex flex-none flex-wrap items-center gap-2">
          {refresh && (
            <AdminRefreshControl
              rows={refresh.rows}
              isRefreshing={refresh.isRefreshing}
              onRefresh={refresh.onRefresh}
              error={refresh.error}
              label={refresh.label}
            />
          )}
          {actions}
        </div>
      </div>

      {filters && (
        <div className="mb-4 flex flex-wrap items-center gap-2">{filters}</div>
      )}

      {children}
    </div>
  );
}
