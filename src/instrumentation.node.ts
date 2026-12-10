import { context, propagation, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import {
  CompositePropagator,
  W3CBaggagePropagator,
  W3CTraceContextPropagator,
} from '@opentelemetry/core';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {
  AlwaysOnSampler,
  BatchSpanProcessor,
  TracerProvider,
} from '@opentelemetry/sdk-trace';
import { otelResourceAttributes } from '@/lib/otel/config';

// 只由 instrumentation.ts 在 Node 运行时、且配置了 OTLP 地址时导入。
// 采样全收：是否保留由 Alloy 的尾部采样决定（失败 / 慢请求必留，其余按比例）。
// 用 AlwaysOn 而不是 ParentBased：公网请求自带的 traceparent 若标了「不采样」，ParentBased 会照做，
// 这次请求连同下游后端（cago 是 ParentBased）都不再记录，出错也进不了「失败必采」。
// 导出地址读标准环境变量 OTEL_EXPORTER_OTLP_ENDPOINT（自动补 /v1/traces）
// 或 OTEL_EXPORTER_OTLP_TRACES_ENDPOINT。
const provider = new TracerProvider({
  resource: resourceFromAttributes(otelResourceAttributes(process.env)),
  sampler: new AlwaysOnSampler(),
  spanProcessors: [
    new BatchSpanProcessor({ exporter: new OTLPTraceExporter() }),
  ],
});

// 注册全局 TracerProvider、AsyncLocalStorage 上下文管理器与 W3C traceparent 传播器；
// Next 自带的 span（请求、渲染、fetch）随之开始导出，apiClient 的 inject 也开始写 traceparent。
context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
propagation.setGlobalPropagator(
  new CompositePropagator({
    propagators: [new W3CTraceContextPropagator(), new W3CBaggagePropagator()],
  }),
);
trace.setGlobalTracerProvider(provider);
