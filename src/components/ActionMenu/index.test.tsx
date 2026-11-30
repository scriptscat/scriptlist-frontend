/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import zhCN from '../../../public/locales/zh-CN/translations.json';
import ActionMenu from './index';

let mockCurrentUser = { user_id: 2, is_admin: 1 };

vi.mock('@/contexts/UserContext', () => ({
  useUser: () => ({ user: mockCurrentUser }),
}));

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  mockCurrentUser = { user_id: 2, is_admin: 1 };
});

function open(options?: { hideReport?: boolean; allowAIReview?: boolean }) {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={zhCN}>
      <ActionMenu
        uid={1}
        deleteLevel="admin"
        allowSelfDelete={false}
        onDeleteClick={() => {}}
        hideReport={options?.hideReport}
        allowAIReview={options?.allowAIReview}
      >
        <button>{'more'}</button>
      </ActionMenu>
    </NextIntlClientProvider>,
  );
  fireEvent.mouseEnter(screen.getByText('more'));
}

describe('ActionMenu 举报项', () => {
  it('默认对非作者显示「举报」', async () => {
    open();
    expect(await screen.findByText('举报')).toBeTruthy();
  });

  it('hideReport 时不显示「举报」，其它项仍在', async () => {
    open({ hideReport: true });
    expect(await screen.findByText('删除')).toBeTruthy();
    expect(screen.queryByText('举报')).toBeNull();
  });
});

describe('ActionMenu AI 审核权限', () => {
  it('仅管理员（is_admin === 1）展示 AI 审核', async () => {
    mockCurrentUser = { user_id: 2, is_admin: 1 };
    open({ allowAIReview: true });
    expect(await screen.findByText('AI 审核')).toBeTruthy();
  });

  it.each([
    ['超级版主', 2],
    ['版主', 3],
    ['普通用户', 0],
  ])('%s（is_admin=%i）不展示 AI 审核与管理员删除', async (_label, level) => {
    mockCurrentUser = { user_id: 2, is_admin: level };
    open({ allowAIReview: true });
    expect(await screen.findByText('举报')).toBeTruthy();
    expect(screen.queryByText('AI 审核')).toBeNull();
    expect(screen.queryByText('删除')).toBeNull();
  });
});
