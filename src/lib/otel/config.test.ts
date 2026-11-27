import { describe, expect, it } from 'vitest';
import { isOtelEnabled, otelResourceAttributes } from './config';

describe('isOtelEnabled', () => {
  it('stays off when no OTLP endpoint is configured', () => {
    expect(isOtelEnabled({})).toBe(false);
    expect(isOtelEnabled({ OTEL_EXPORTER_OTLP_ENDPOINT: '' })).toBe(false);
    expect(isOtelEnabled({ OTEL_EXPORTER_OTLP_ENDPOINT: '  ' })).toBe(false);
  });

  it('turns on with the generic or the traces-specific endpoint', () => {
    expect(
      isOtelEnabled({ OTEL_EXPORTER_OTLP_ENDPOINT: 'http://alloy:4318' }),
    ).toBe(true);
    expect(
      isOtelEnabled({
        OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: 'http://alloy:4318/v1/traces',
      }),
    ).toBe(true);
  });

  it('can be forced off even when an endpoint is set', () => {
    expect(
      isOtelEnabled({
        OTEL_EXPORTER_OTLP_ENDPOINT: 'http://alloy:4318',
        OTEL_SDK_DISABLED: 'true',
      }),
    ).toBe(false);
  });
});

describe('otelResourceAttributes', () => {
  it('names the service and carries environment and build', () => {
    expect(
      otelResourceAttributes({
        APP_ENV: 'prod',
        NEXT_PUBLIC_BUILD_ID: 'prod.acf155a',
      }),
    ).toEqual({
      'service.name': 'scriptlist-frontend',
      'deployment.environment': 'prod',
      'service.version': 'prod.acf155a',
    });
  });

  it('lets OTEL_SERVICE_NAME override the service name and omits unknowns', () => {
    expect(otelResourceAttributes({ OTEL_SERVICE_NAME: 'fe-pre' })).toEqual({
      'service.name': 'fe-pre',
    });
  });
});
