/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

// 用一个小 store 模拟 SWR：mutate 写入新值后，订阅的组件必须重渲染。
// 真实 useWebhook 是 useSWR，mutateWebhook(data) 会更新缓存并触发重渲染。
vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock('@/contexts/UserContext', () => ({
  useUser: () => ({ user: { user_id: 123 } }),
}));

vi.mock('@/lib/api/hooks/userSettings', async () => {
  const { useEffect, useReducer } = await import('react');
  let store: { token: string } = { token: 'OLD_SECRET' };
  const listeners = new Set<() => void>();
  const setStore = (next: { token: string }) => {
    store = next;
    listeners.forEach((l) => l());
  };
  return {
    useWebhook: () => {
      const [, force] = useReducer((x: number) => x + 1, 0);
      useEffect(() => {
        listeners.add(force);
        return () => {
          listeners.delete(force);
        };
      }, [force]);
      return { data: store, error: undefined, mutate: setStore };
    },
    useRefreshWebhookToken: () => ({
      loading: false,
      refreshToken: async () => {
        const next = { token: 'NEW_SECRET' };
        setStore(next);
        return next;
      },
    }),
  };
});

import WebhookSettings from './WebhookSettings';

describe('WebhookSettings 刷新密钥后的展示', () => {
  beforeEach(() => {
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn(async () => undefined) },
    });
  });

  // 必须卸载：组件里的 store 订阅与 antd 弹窗会在测试结束后继续调度渲染，
  // jsdom 已销毁时会抛 "window is not defined"（vitest 记为 unhandled error）。
  afterEach(() => {
    cleanup();
  });

  it('刷新密钥后，界面展示（可复制）的 Secret 必须是刷新后的新值', async () => {
    const { container } = render(<WebhookSettings initialToken="OLD_SECRET" />);

    fireEvent.click(screen.getByRole('button', { name: /refresh_secret/ }));

    // 确认弹窗
    const confirmBtn = await screen.findByRole('button', {
      name: /confirm_refresh/,
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      const secretInput = container.querySelector(
        'input[type="password"]',
      ) as HTMLInputElement | null;
      expect(secretInput).not.toBeNull();
      expect(secretInput!.value).toBe('NEW_SECRET');
    });
  });
});
