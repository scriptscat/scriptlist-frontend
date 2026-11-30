/**
 * 服务端 OpenTelemetry 的开关与资源属性。纯函数，便于测试；
 * SDK 本身只在 `instrumentation.node.ts` 里按需加载。
 */
export type OtelEnv = Record<string, string | undefined>;

const SERVICE_NAME = 'scriptlist-frontend';

const nonEmpty = (value: string | undefined): value is string =>
  typeof value === 'string' && value.trim() !== '';

/**
 * 只有配置了 OTLP 地址才启用：没配时不加载 SDK，行为与未接入前完全一致。
 * `OTEL_SDK_DISABLED=true` 是 OTel 规范里的总开关，用于临时关掉而不删地址。
 */
export function isOtelEnabled(env: OtelEnv): boolean {
  if (env.OTEL_SDK_DISABLED?.trim().toLowerCase() === 'true') {
    return false;
  }
  return (
    nonEmpty(env.OTEL_EXPORTER_OTLP_ENDPOINT) ||
    nonEmpty(env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT)
  );
}

export function otelResourceAttributes(env: OtelEnv): Record<string, string> {
  const attributes: Record<string, string> = {
    'service.name': nonEmpty(env.OTEL_SERVICE_NAME)
      ? env.OTEL_SERVICE_NAME
      : SERVICE_NAME,
  };
  if (nonEmpty(env.APP_ENV)) {
    attributes['deployment.environment'] = env.APP_ENV;
  }
  if (nonEmpty(env.NEXT_PUBLIC_BUILD_ID)) {
    attributes['service.version'] = env.NEXT_PUBLIC_BUILD_ID;
  }
  return attributes;
}
