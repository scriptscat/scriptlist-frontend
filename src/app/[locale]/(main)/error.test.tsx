/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import ErrorBoundaryPage from './error';

const reportClientError = vi.hoisted(() => vi.fn());
vi.mock('@/lib/error-report/client', () => ({ reportClientError }));

vi.mock('next-intl', () => ({
  useTranslations: () =>
    Object.assign((key: string) => key, { rich: (key: string) => key }),
  useLocale: () => 'zh-CN',
}));

vi.mock('@/i18n/routing', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

// antd 的响应式组件会订阅断点，jsdom 没有实现 matchMedia。
beforeAll(() => {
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
  reportClientError.mockReset();
  vi.restoreAllMocks();
});

describe('route error boundary', () => {
  it('reports the crash and shows the same error id it reported', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = Object.assign(new Error('removeChild failed'), {
      digest: '652515689',
    });

    render(<ErrorBoundaryPage error={error} reset={() => {}} />);

    expect(reportClientError).toHaveBeenCalledTimes(1);
    const report = reportClientError.mock.calls[0][0];
    expect(report).toMatchObject({
      kind: 'boundary',
      message: 'removeChild failed',
      digest: '652515689',
    });
    expect(report.stack).toBe(error.stack);
    expect(report.errorId).toMatch(/^[0-9A-Z]{6,12}$/);
    // 用户截图里的 ID 必须能在日志里搜到（字段与技术详情里各一处）
    expect(
      screen.getAllByText(new RegExp(report.errorId)).length,
    ).toBeGreaterThan(0);
  });

  it('names the failed request when an API call crashed the page', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = Object.assign(new Error('network error'), {
      name: 'APIError',
      statusCode: -1,
      request: { method: 'GET', endpoint: '/scripts', duration: 12 },
    });

    render(<ErrorBoundaryPage error={error} reset={() => {}} />);

    expect(reportClientError.mock.calls[0][0]).toMatchObject({
      kind: 'boundary',
      message: 'network error',
      detail: 'GET /scripts status=-1 12ms category=network',
    });
  });

  it('tags the report with the error category', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error(
      'Failed to load chunk /_next/static/chunks/0kof-n1b915lh.js from module 291361',
    );

    render(<ErrorBoundaryPage error={error} reset={() => {}} />);

    expect(reportClientError.mock.calls[0][0]).toMatchObject({
      detail: 'category=chunk',
    });
  });

  it('explains a network interruption instead of blaming the server', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundaryPage error={new Error('network error')} reset={() => {}} />,
    );

    expect(screen.getByText('network_title')).toBeInTheDocument();
    expect(screen.getByText('reload')).toBeInTheDocument();
    expect(screen.queryByText('server_title')).not.toBeInTheDocument();
    expect(screen.queryByText(/500/)).not.toBeInTheDocument();
  });

  it('labels a server component render failure as a 500', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = Object.assign(
      new Error(
        'Minified React error #441; visit https://react.dev/errors/441',
      ),
      { digest: '2847193650' },
    );

    render(<ErrorBoundaryPage error={error} reset={() => {}} />);

    expect(screen.getByText('server_title')).toBeInTheDocument();
    expect(screen.getByText(/500/)).toBeInTheDocument();
  });

  it('shows the backend trace id in the technical details', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = Object.assign(new Error('系统错误'), {
      name: 'APIError',
      statusCode: 500,
      traceId: 'a3ce929d0e0e47364bf92f3577b34da6',
      request: { method: 'GET', endpoint: '/users/1/detail', duration: 22 },
    });

    render(<ErrorBoundaryPage error={error} reset={() => {}} />);

    const details = screen.getByTestId('error-tech-details');
    expect(details.textContent).toContain(
      'trace_id: a3ce929d0e0e47364bf92f3577b34da6',
    );
    expect(reportClientError.mock.calls[0][0].detail).toContain(
      'trace=a3ce929d0e0e47364bf92f3577b34da6',
    );
  });

  it('puts the raw message and digest into the technical details', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = Object.assign(new Error('boom from server'), {
      digest: '777',
    });

    render(<ErrorBoundaryPage error={error} reset={() => {}} />);

    const details = screen.getByTestId('error-tech-details');
    expect(details.textContent).toContain('boom from server');
    expect(details.textContent).toContain('digest: 777');
    expect(details.textContent).toContain('category: server');
  });
});
