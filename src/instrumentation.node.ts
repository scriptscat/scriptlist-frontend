import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {
  AlwaysOnSampler,
  BatchSpanProcessor,
  NodeTracerProvider,
  ParentBasedSampler,
} from '@opentelemetry/sdk-trace-node';
import { otelResourceAttributes } from '@/lib/otel/config';

// 只由 instrumentation.ts 在 Node 运行时、且配置了 OTLP 地址时导入。
// 采样全收：是否保留由 Alloy 的尾部采样决定（失败 / 慢请求必留，其余按比例）。
// 导出地址读标准环境变量 OTEL_EXPORTER_OTLP_ENDPOINT（自动补 /v1/traces）
// 或 OTEL_EXPORTER_OTLP_TRACES_ENDPOINT。
const provider = new NodeTracerProvider({
  resource: resourceFromAttributes(otelResourceAttributes(process.env)),
  sampler: new ParentBasedSampler({ root: new AlwaysOnSampler() }),
  spanProcessors: [new BatchSpanProcessor(new OTLPTraceExporter())],
});

// 注册全局 TracerProvider、AsyncLocalStorage 上下文管理器与 W3C traceparent 传播器；
// Next 自带的 span（请求、渲染、fetch）随之开始导出，apiClient 的 inject 也开始写 traceparent。
provider.register();
