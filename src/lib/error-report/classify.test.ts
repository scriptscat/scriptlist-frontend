import { describe, expect, it } from 'vitest';
import { APIError } from '@/types/api';
import { classifyClientError } from './classify';

function withDigest(message: string, digest: string) {
  return Object.assign(new Error(message), { digest });
}

describe('classifyClientError', () => {
  // 生产 error boundary 近 7 天里实际出现过的消息
  it.each([
    'network error',
    'Load failed',
    'Error in input stream',
    'Failed to fetch',
    'NetworkError when attempting to fetch resource.',
    'Minified React error #412; visit https://react.dev/errors/412 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.',
    'Connection closed.',
  ])('treats "%s" as a network interruption', (message) => {
    expect(classifyClientError(new Error(message))).toBe('network');
  });

  it('treats request timeouts and fetch failures from apiClient as network', () => {
    expect(classifyClientError(new APIError(-1, 0, '请求超时'))).toBe(
      'network',
    );
    expect(
      classifyClientError(new APIError(-1, 0, '网络错误: Failed to fetch')),
    ).toBe('network');
  });

  it.each([
    'Failed to load chunk /_next/static/chunks/0kof-n1b915lh.js from module 291361',
    'Loading chunk 123 failed.',
    'Loading CSS chunk 45 failed. (/_next/static/css/abc.css)',
    'Failed to fetch dynamically imported module: https://scriptcat.org/_next/static/chunks/x.js',
    'error loading dynamically imported module',
  ])('treats "%s" as a chunk load failure', (message) => {
    expect(classifyClientError(new Error(message))).toBe('chunk');
  });

  it('recognises ChunkLoadError by name', () => {
    const error = new Error('something');
    error.name = 'ChunkLoadError';
    expect(classifyClientError(error)).toBe('chunk');
  });

  it.each([
    "Failed to execute 'insertBefore' on 'Node': The node before which the new node is to be inserted is not a child of this node.",
    "Failed to execute 'removeChild' on 'Node': The node to be removed is not a child of this node.",
    "NotFoundError: Failed to execute 'removeChild' on 'Node'",
  ])('treats "%s" as page modified by the browser', (message) => {
    expect(classifyClientError(new Error(message))).toBe('dom');
  });

  it('treats server component render errors as server errors', () => {
    expect(
      classifyClientError(
        withDigest(
          'Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.',
          '2847193650',
        ),
      ),
    ).toBe('server');
    expect(
      classifyClientError(
        new Error('An error occurred in the Server Components render.'),
      ),
    ).toBe('server');
  });

  it('treats any other error that carries a digest as a server error', () => {
    expect(classifyClientError(withDigest('boom', '12345'))).toBe('server');
  });

  it('does not treat navigation control flow digests as server errors', () => {
    expect(
      classifyClientError(
        withDigest('NEXT_REDIRECT', 'NEXT_REDIRECT;replace;/en;307;'),
      ),
    ).toBe('unknown');
  });

  it('treats API 5xx responses as server errors', () => {
    expect(classifyClientError(new APIError(502, 0, 'Bad Gateway'))).toBe(
      'server',
    );
  });

  it('prefers the chunk category over network for dynamic import fetch failures', () => {
    expect(
      classifyClientError(
        new Error('Failed to fetch dynamically imported module: /x.js'),
      ),
    ).toBe('chunk');
  });

  it.each([
    new Error("Cannot read properties of null (reading 'id')"),
    new APIError(400, 1000, 'bad request'),
    'a thrown string',
    null,
    undefined,
  ])('falls back to unknown for %s', (error) => {
    expect(classifyClientError(error)).toBe('unknown');
  });
});
