import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  context,
  propagation,
  trace,
  TraceFlags,
  type SpanContext,
} from '@opentelemetry/api';
import { W3CTraceContextPropagator } from '@opentelemetry/core';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { apiClient } from './client';
import { APIError } from '@/types/api';

const catchError = async (promise: Promise<unknown>): Promise<APIError> => {
  try {
    await promise;
  } catch (error) {
    return error as APIError;
  }
  throw new Error('expected the request to fail');
};

const jsonResponse = (
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
) =>
  new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { 'content-type': 'application/json', ...init.headers },
  });

const contextManager = new AsyncLocalStorageContextManager();

beforeAll(() => {
  contextManager.enable();
  context.setGlobalContextManager(contextManager);
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
});

afterAll(() => {
  context.disable();
  propagation.disable();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const parent: SpanContext = {
  traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
  spanId: '00f067aa0ba902b7',
  traceFlags: TraceFlags.SAMPLED,
};

describe('apiClient trace id from the backend', () => {
  it('keeps X-Trace-Id on the APIError of a failed request', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(
          { code: 1000, msg: '系统错误', data: null },
          {
            status: 500,
            headers: { 'X-Trace-Id': 'a3ce929d0e0e47364bf92f3577b34da6' },
          },
        ),
      ),
    );

    const error = await catchError(apiClient.get('/users/1/detail'));

    expect(error).toBeInstanceOf(APIError);
    expect(error.traceId).toBe('a3ce929d0e0e47364bf92f3577b34da6');
  });

  it('leaves traceId empty when the backend did not send one', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ code: 1000, msg: 'x', data: null })),
    );

    const error = await catchError(apiClient.get('/users/1/detail'));
    expect(error.traceId).toBeUndefined();
  });
});

describe('apiClient trace propagation on the server', () => {
  it('sends the active trace to the backend as traceparent', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      jsonResponse({ code: 0, msg: '', data: {} }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await context.with(trace.setSpanContext(context.active(), parent), () =>
      apiClient.get('/scripts/1'),
    );

    const headers = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(headers.get('traceparent')).toBe(
      `00-${parent.traceId}-${parent.spanId}-01`,
    );
  });

  it('adds no traceparent when there is no active trace', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      jsonResponse({ code: 0, msg: '', data: {} }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await apiClient.get('/scripts/1');

    const headers = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(headers.has('traceparent')).toBe(false);
  });
});
