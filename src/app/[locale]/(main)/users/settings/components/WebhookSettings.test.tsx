/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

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
