import type { Instrumentation } from 'next';
import { trace } from '@opentelemetry/api';
import { reportServerError } from '@/lib/error-report/server';
import { isOtelEnabled } from '@/lib/otel/config';

// 服务端 OpenTelemetry：只有配置了 OTLP 地址（OTEL_EXPORTER_OTLP_ENDPOINT /
// OTEL_EXPORTER_OTLP_TRACES_ENDPOINT）才在 Node 运行时加载 SDK；没配时不加载任何东西。
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && isOtelEnabled(process.env)) {
    await import('./instrumentation.node');
  }
}

/** 出错时活动的 trace id；未启用 OTel 时没有活动 span，返回 undefined */
function activeTraceId(): string | undefined {
  const spanContext = trace.getActiveSpan()?.spanContext();
  return spanContext && trace.isSpanContextValid(spanContext)
    ? spanContext.traceId
    : undefined;
}

// 服务端渲染出错时把请求路径一并上报：Next 自己打的错误日志不带 URL，
// 多个访客同时出错时对不上是谁。
export const onRequestError: Instrumentation.onRequestError = (
  error,
  request,
) => {
  // 不 await：上报不能拖慢或改变原请求的响应（reportServerError 自己吞掉所有失败）
  void reportServerError(error, request, activeTraceId());
};
