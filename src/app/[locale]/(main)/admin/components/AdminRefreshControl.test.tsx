/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminRefreshControl } from './AdminRefreshControl';

vi.mock('next-intl', () => ({
  useTranslations:
    (ns?: string) => (key: string, values?: Record<string, unknown>) =>
      `${ns ? `${ns}.` : ''}${key}${values ? JSON.stringify(values) : ''}`,
}));

type Row = { id: number; name: string };

const rows = (...ids: number[]): Row[] =>
  ids.map((id) => ({ id, name: `row-${id}` }));

const button = () => screen.getByLabelText('admin.common.refresh_list');

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('AdminRefreshControl', () => {
  it('首屏画出时间戳与刷新按钮', () => {
    render(
      <AdminRefreshControl
        rows={rows(1, 2)}
        isRefreshing={false}
        onRefresh={vi.fn()}
      />,
    );
    expect(screen.getByText(/admin\.common\.updated_at/)).toBeTruthy();
    expect(button()).toBeTruthy();
  });

  it('点击按钮只触发一次重新取数，并把取数中的按钮禁用', () => {
    const onRefresh = vi.fn();
    const { rerender } = render(
      <AdminRefreshControl
        rows={rows(1, 2)}
        isRefreshing={false}
        onRefresh={onRefresh}
      />,
    );
    fireEvent.click(button());
    expect(onRefresh).toHaveBeenCalledTimes(1);

    rerender(
      <AdminRefreshControl
        rows={rows(1, 2)}
        isRefreshing
        onRefresh={onRefresh}
      />,
    );
    // 取数中不重复触发
    fireEvent.click(button());
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect((button() as HTMLButtonElement).disabled).toBe(true);
  });

  it('刷新后当前页多出条目时显示「新增 N 条」', () => {
    const { rerender } = render(
      <AdminRefreshControl
        rows={rows(1, 2)}
        isRefreshing={false}
        onRefresh={vi.fn()}
      />,
    );
    fireEvent.click(button());
    rerender(
      <AdminRefreshControl
        rows={rows(1, 2)}
        isRefreshing
        onRefresh={vi.fn()}
      />,
    );
    rerender(
      <AdminRefreshControl
        rows={rows(1, 2, 3, 4)}
        isRefreshing={false}
        onRefresh={vi.fn()}
      />,
    );

    expect(
      screen.getByText(/admin\.common\.added_items\{"count":2\}/),
    ).toBeTruthy();
  });

  it('刷新后内容没变化则不提示新增', () => {
    const { rerender } = render(
      <AdminRefreshControl
        rows={rows(1, 2)}
        isRefreshing={false}
        onRefresh={vi.fn()}
      />,
    );
    fireEvent.click(button());
    rerender(
      <AdminRefreshControl
        rows={rows(1, 2)}
        isRefreshing
        onRefresh={vi.fn()}
      />,
    );
    rerender(
      <AdminRefreshControl
        rows={rows(1, 2)}
        isRefreshing={false}
        onRefresh={vi.fn()}
      />,
    );

    expect(screen.queryByText(/admin\.common\.added_items/)).toBeNull();
  });

  it('翻页（没点刷新）带来的新条目不算新增', () => {
    const { rerender } = render(
      <AdminRefreshControl
        rows={rows(1, 2)}
        isRefreshing={false}
        onRefresh={vi.fn()}
      />,
    );
    rerender(
      <AdminRefreshControl
        rows={rows(3, 4)}
        isRefreshing
        onRefresh={vi.fn()}
      />,
    );
    rerender(
      <AdminRefreshControl
        rows={rows(3, 4)}
        isRefreshing={false}
        onRefresh={vi.fn()}
      />,
    );

    expect(screen.queryByText(/admin\.common\.added_items/)).toBeNull();
  });

  it('取数失败时显示可点重试的红字', () => {
    const onRefresh = vi.fn();
    render(
      <AdminRefreshControl
        rows={rows(1, 2)}
        isRefreshing={false}
        onRefresh={onRefresh}
        error={new Error('boom')}
      />,
    );
    const retry = screen.getByText('admin.common.refresh_failed');
    fireEvent.click(retry);
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('紧凑形态不画时间戳，只留按钮', () => {
    render(
      <AdminRefreshControl
        rows={rows(1)}
        isRefreshing={false}
        onRefresh={vi.fn()}
        compact
      />,
    );
    expect(screen.queryByText(/admin\.common\.updated_at/)).toBeNull();
    expect(button()).toBeTruthy();
  });
});
