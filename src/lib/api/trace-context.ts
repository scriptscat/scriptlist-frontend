import { context, propagation } from '@opentelemetry/api';

/** 把当前活动的 trace 以 W3C `traceparent` 写进发往后端的请求头；没有活动 trace 时不写。 */
export function injectTraceContext(headers: Headers): void {
  propagation.inject(context.active(), headers, {
    set: (carrier, key, value) => carrier.set(key, value),
  });
}
