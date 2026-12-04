'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  message,
  Popconfirm,
  Progress,
  Select,
  Switch,
} from 'antd';
import { useTranslations } from 'next-intl';
import { LoadingBlock } from '@/components/ui/LoadingBlock';
import { adminService } from '@/lib/api/services/admin';
import { AdminRefreshControl } from '../../components/AdminRefreshControl';
import { scriptService } from '@/lib/api/services/scripts';
import type {
  AIAPIFormat,
  MigrateAvatarStatus,
  SystemConfigItem,
  TestAIConfigResponse,
} from '@/lib/api/services/admin';
import { validateExternalLinkWhitelist } from '@/lib/external-link/validate';
import { APIError } from '@/types/api';

// 上游接口协议；未配置过时后端按 chat_completions 处理
const DEFAULT_AI_API_FORMAT: AIAPIFormat = 'chat_completions';
const AI_API_FORMAT_OPTIONS: { value: AIAPIFormat; label: string }[] = [
  { value: 'chat_completions', label: 'Chat Completions (/chat/completions)' },
  { value: 'responses', label: 'Responses (/responses)' },
];
const toAIAPIFormat = (v?: string): AIAPIFormat =>
  v === 'responses' ? 'responses' : DEFAULT_AI_API_FORMAT;

export default function SystemConfigClient() {
  const t = useTranslations('admin.system_config');
  const tLoading = useTranslations('components.loading');
  const tCommon = useTranslations('admin.common');
  const [initialLoading, setInitialLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [configs, setConfigs] = useState<Record<string, string>>({});
  // 外链白名单的行内校验错误（1-based 行号 + 原始值），不合法时不提交
  const [externalLinkError, setExternalLinkError] = useState<{
    line: number;
    raw: string;
  } | null>(null);

  // Migrate avatar state
  const [migrateStarting, setMigrateStarting] = useState(false);
  const [migrateStatus, setMigrateStatus] =
    useState<MigrateAvatarStatus | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Recompute trending_score state
  const [recomputing, setRecomputing] = useState(false);
  const [rebuildingEsIndex, setRebuildingEsIndex] = useState(false);

  // AI 配置测试状态
  const [aiTesting, setAiTesting] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<TestAIConfigResponse | null>(
    null,
  );
  const [aiTestError, setAiTestError] = useState<string | null>(null);
  const [aiTestPrompt, setAiTestPrompt] = useState('');

  const fetchConfigs = useCallback(async (isInitial = false) => {
    if (isInitial) setInitialLoading(true);
    try {
      const resp = await adminService.getSystemConfigs();
      const map: Record<string, string> = {};
      for (const c of resp.configs) {
        map[c.key] = c.value;
      }
      setConfigs(map);
      return true;
    } catch (err) {
      if (err instanceof APIError) {
        message.error(err.msg);
      }
      return false;
    } finally {
      if (isInitial) setInitialLoading(false);
    }
  }, []);

  const fetchMigrateStatus = useCallback(async () => {
    try {
      const status = await adminService.getMigrateAvatarStatus();
      setMigrateStatus(status);
      if (!status.running && pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    } catch {
      // ignore polling errors
    }
  }, []);

  useEffect(() => {
    fetchConfigs(true);
    fetchMigrateStatus();
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
      }
    };
  }, []);

  const startPolling = useCallback(() => {
    if (pollRef.current) return;
    pollRef.current = setInterval(fetchMigrateStatus, 2000);
  }, [fetchMigrateStatus]);

  const handleRecomputeTrending = async () => {
    setRecomputing(true);
    try {
      const resp = await adminService.recomputeTrendingScore();
      if (resp.started) {
        message.success(t('recompute_trending_started'));
      } else {
        message.info(t('recompute_trending_running'));
      }
    } catch (err) {
      if (err instanceof APIError) {
        message.error(err.msg);
      }
    } finally {
      setRecomputing(false);
    }
  };

  const handleRebuildEsIndex = async () => {
    setRebuildingEsIndex(true);
    try {
      await scriptService.migrateEs();
      message.success(t('es_index_started'));
    } catch (err) {
      if (err instanceof APIError) {
        message.error(err.msg);
      }
    } finally {
      setRebuildingEsIndex(false);
    }
  };

  const handleMigrateAvatar = async () => {
    setMigrateStarting(true);
    try {
      await adminService.migrateAvatar();
      message.success(t('migrate_avatar_started'));
      await fetchMigrateStatus();
      startPolling();
    } catch (err) {
      if (err instanceof APIError) {
        message.error(err.msg);
      }
    } finally {
      setMigrateStarting(false);
    }
  };

  const handleSave = async (
    group: string,
    keys: string[],
    defaults: Record<string, string> = {},
    overrides: Record<string, string> = {},
  ) => {
    setSaving(group);
    try {
      const items: SystemConfigItem[] = keys.map((key) => ({
        key,
        // 白名单提交规整后的值：空名单也必须原样提交，不能回退到默认值
        value: overrides[key] ?? (configs[key] || defaults[key] || ''),
      }));
      await adminService.updateSystemConfigs(items);
      message.success(t('save_success'));
      fetchConfigs();
    } catch (err) {
      if (err instanceof APIError) {
        message.error(err.msg);
      }
    } finally {
      setSaving(null);
    }
  };

  const updateConfig = (key: string, value: string) => {
    setConfigs((prev) => ({ ...prev, [key]: value }));
  };

  // 外链白名单先在前端逐行校验，不合法就只显示行内错误、不调接口；
  // 合法时提交规整后的名单（后端仍会再校验一次）。
  const handleSaveExternalLink = async () => {
    const result = validateExternalLinkWhitelist(
      configs['external_link.whitelist'] || '',
    );
    if (!result.valid) {
      setExternalLinkError({ line: result.line, raw: result.raw });
      return;
    }
    setExternalLinkError(null);
    await handleSave(
      'external_link',
      ['external_link.enabled', 'external_link.whitelist'],
      { 'external_link.enabled': 'true' },
      { 'external_link.whitelist': result.value },
    );
  };

  // 只重新读取服务端配置，不提交表单：别人刚改过的值能拿回来，本地未保存的编辑会被覆盖
  const [reloading, setReloading] = useState(false);
  const [reloadFailed, setReloadFailed] = useState(false);
  const handleReloadConfigs = useCallback(async () => {
    setReloading(true);
    setReloadFailed(false);
    const ok = await fetchConfigs();
    setReloading(false);
    setReloadFailed(!ok);
  }, [fetchConfigs]);

  // 测试 AI 配置：用当前表单值（可能尚未保存）真发一次调用
  const handleTestAI = async () => {
    setAiTesting(true);
    setAiTestResult(null);
    setAiTestError(null);
    try {
      const resp = await adminService.testAIConfig({
        base_url: configs['ai.base_url'] || '',
        // 掩码值原样提交，后端会回退到已保存的 key
        api_key: configs['ai.api_key'] || '',
        model: configs['ai.model'] || '',
        api_format: toAIAPIFormat(configs['ai.api_format']),
        system_prompt: configs['ai.system_prompt'] || '',
        user_prompt: aiTestPrompt.trim(),
      });
      setAiTestResult(resp);
    } catch (err) {
      setAiTestError(
        err instanceof APIError ? err.msg : t('ai_test_failed_unknown'),
      );
    } finally {
      setAiTesting(false);
    }
  };

  if (initialLoading) {
    // 整页只有一份配置表单，形状未知；用等高的占位块撑住，配置到达时页面高度不跳。
    return (
      <LoadingBlock
        height={600}
        variant="spinner"
        label={tLoading('default')}
      />
    );
  }

  const turnstileKeys = [
    'captcha.turnstile.enabled',
    'captcha.turnstile.site_key',
    'captcha.turnstile.secret_key',
  ];
  const ucenterKeys = ['ucenter.api', 'ucenter.key', 'ucenter.appid'];
  const aiKeys = [
    'ai.base_url',
    'ai.api_key',
    'ai.model',
    'ai.api_format',
    'ai.system_prompt',
  ];
  const githubKeys = ['github.pat'];
  // 未配置过开关时后端视为开启
  const turnstileEnabled = configs['captcha.turnstile.enabled'] !== 'false';
  // 未配置过时与后端取值一致：开启 + 空名单
  const externalLinkEnabled = configs['external_link.enabled'] !== 'false';

  const migrateRunning = migrateStatus?.running ?? false;
  const migrateTotal = migrateStatus?.total ?? 0;
  const migrateProcessed =
    (migrateStatus?.migrated ?? 0) +
    (migrateStatus?.skipped ?? 0) +
    (migrateStatus?.failed ?? 0);
  const migratePercent =
    migrateTotal > 0 ? Math.round((migrateProcessed / migrateTotal) * 100) : 0;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{t('title')}</h2>
        <AdminRefreshControl
          rows={Object.keys(configs)}
          isRefreshing={reloading}
          onRefresh={() => void handleReloadConfigs()}
          error={reloadFailed ? tCommon('refresh_failed') : undefined}
          label={tCommon('reload_config')}
        />
      </div>

      <div className="space-y-6">
        {/* Turnstile */}
        <Card title={t('turnstile_title')} size="small">
          <Form layout="vertical">
            <Form.Item
              label={t('turnstile_enabled')}
              extra={t('turnstile_enabled_extra')}
            >
              <Switch
                checked={turnstileEnabled}
                onChange={(checked) =>
                  updateConfig('captcha.turnstile.enabled', String(checked))
                }
              />
            </Form.Item>
            <Form.Item label={t('turnstile_site_key')}>
              <Input
                value={configs['captcha.turnstile.site_key'] || ''}
                onChange={(e) =>
                  updateConfig('captcha.turnstile.site_key', e.target.value)
                }
              />
            </Form.Item>
            <Form.Item label={t('turnstile_secret_key')}>
              <Input.Password
                value={configs['captcha.turnstile.secret_key'] || ''}
                onChange={(e) =>
                  updateConfig('captcha.turnstile.secret_key', e.target.value)
                }
              />
            </Form.Item>
            <Button
              type="primary"
              loading={saving === 'turnstile'}
              onClick={() =>
                handleSave('turnstile', turnstileKeys, {
                  'captcha.turnstile.enabled': 'true',
                })
              }
            >
              {t('save_button')}
            </Button>
          </Form>
        </Card>

        {/* External link warning */}
        <Card title={t('external_link_title')} size="small">
          <Form layout="vertical">
            <Form.Item
              label={t('external_link_enabled')}
              extra={t('external_link_enabled_extra')}
            >
              <Switch
                checked={externalLinkEnabled}
                onChange={(checked) =>
                  updateConfig('external_link.enabled', String(checked))
                }
              />
            </Form.Item>
            <Form.Item
              label={t('external_link_whitelist')}
              extra={t('external_link_whitelist_extra')}
            >
              <Input.TextArea
                rows={6}
                value={configs['external_link.whitelist'] || ''}
                onChange={(e) => {
                  updateConfig('external_link.whitelist', e.target.value);
                  setExternalLinkError(null);
                }}
              />
            </Form.Item>
            {externalLinkError && (
              <div className="mb-4 text-sm text-red-500" role="alert">
                {t('external_link_invalid_line', {
                  line: externalLinkError.line,
                  value: externalLinkError.raw,
                })}
              </div>
            )}
            <Button
              type="primary"
              loading={saving === 'external_link'}
              onClick={() => handleSaveExternalLink()}
            >
              {t('save_button')}
            </Button>
          </Form>
        </Card>

        {/* UCenter */}
        <Card title={t('ucenter_title')} size="small">
          <Form layout="vertical">
            <Form.Item label={t('ucenter_api')}>
              <Input
                value={configs['ucenter.api'] || ''}
                onChange={(e) => updateConfig('ucenter.api', e.target.value)}
              />
            </Form.Item>
            <Form.Item label={t('ucenter_key')}>
              <Input.Password
                value={configs['ucenter.key'] || ''}
                onChange={(e) => updateConfig('ucenter.key', e.target.value)}
              />
            </Form.Item>
            <Form.Item label={t('ucenter_appid')}>
              <Input
                value={configs['ucenter.appid'] || ''}
                onChange={(e) => updateConfig('ucenter.appid', e.target.value)}
              />
            </Form.Item>
            <Button
              type="primary"
              loading={saving === 'ucenter'}
              onClick={() => handleSave('ucenter', ucenterKeys)}
            >
              {t('save_button')}
            </Button>
          </Form>
        </Card>

        {/* Migrate Avatar */}
        <Card title={t('migrate_avatar_title')} size="small">
          <div className="space-y-4">
            <Popconfirm
              title={t('migrate_avatar_confirm')}
              onConfirm={handleMigrateAvatar}
              disabled={migrateRunning}
            >
              <Button
                type="primary"
                loading={migrateStarting}
                disabled={migrateRunning}
              >
                {t('migrate_avatar_button')}
              </Button>
            </Popconfirm>

            {migrateStatus &&
              (migrateRunning || migrateStatus.message !== '') && (
                <div>
                  {migrateRunning && (
                    <Progress percent={migratePercent} status="active" />
                  )}
                  {!migrateRunning &&
                    migrateStatus.message === 'completed' &&
                    migrateProcessed > 0 && (
                      <Progress percent={100} status="success" />
                    )}
                  <div className="text-sm text-gray-500 mt-2">
                    {t('migrate_avatar_progress', {
                      migrated: migrateStatus.migrated,
                      skipped: migrateStatus.skipped,
                      failed: migrateStatus.failed,
                      total: migrateStatus.total,
                    })}
                  </div>
                  {!migrateRunning &&
                    migrateStatus.message &&
                    migrateStatus.message !== 'completed' &&
                    migrateStatus.message !== '' && (
                      <div className="text-sm text-red-500 mt-1">
                        {migrateStatus.message}
                      </div>
                    )}
                </div>
              )}
          </div>
        </Card>

        {/* ES search index */}
        <Card title={t('es_index_title')} size="small">
          <div className="space-y-2">
            <div className="text-sm text-gray-500">{t('es_index_hint')}</div>
            <Popconfirm
              title={t('es_index_confirm')}
              onConfirm={handleRebuildEsIndex}
            >
              <Button type="primary" loading={rebuildingEsIndex}>
                {t('es_index_button')}
              </Button>
            </Popconfirm>
          </div>
        </Card>

        {/* Ranking: recompute trending_score */}
        <Card title={t('ranking_title')} size="small">
          <div className="space-y-2">
            <div className="text-sm text-gray-500">
              {t('recompute_trending_hint')}
            </div>
            <Popconfirm
              title={t('recompute_trending_confirm')}
              onConfirm={handleRecomputeTrending}
            >
              <Button type="primary" loading={recomputing}>
                {t('recompute_trending_button')}
              </Button>
            </Popconfirm>
          </div>
        </Card>

        {/* AI */}
        <Card title={t('ai_title')} size="small">
          <Form layout="vertical">
            <Form.Item label={t('ai_base_url')} extra={t('ai_base_url_extra')}>
              <Input
                value={configs['ai.base_url'] || ''}
                onChange={(e) => updateConfig('ai.base_url', e.target.value)}
              />
            </Form.Item>
            <Form.Item label={t('ai_api_key')}>
              <Input.Password
                value={configs['ai.api_key'] || ''}
                onChange={(e) => updateConfig('ai.api_key', e.target.value)}
              />
            </Form.Item>
            <Form.Item label={t('ai_model')}>
              <Input
                value={configs['ai.model'] || ''}
                onChange={(e) => updateConfig('ai.model', e.target.value)}
              />
            </Form.Item>
            <Form.Item
              label={t('ai_api_format')}
              extra={t('ai_api_format_extra')}
            >
              <Select<AIAPIFormat>
                value={toAIAPIFormat(configs['ai.api_format'])}
                onChange={(v) => updateConfig('ai.api_format', v)}
                options={AI_API_FORMAT_OPTIONS}
              />
            </Form.Item>
            <Form.Item label={t('ai_system_prompt')}>
              <Input.TextArea
                rows={4}
                value={configs['ai.system_prompt'] || ''}
                onChange={(e) =>
                  updateConfig('ai.system_prompt', e.target.value)
                }
              />
            </Form.Item>
            <Button
              type="primary"
              loading={saving === 'ai'}
              onClick={() =>
                handleSave('ai', aiKeys, {
                  'ai.api_format': DEFAULT_AI_API_FORMAT,
                })
              }
            >
              {t('save_button')}
            </Button>
          </Form>

          {/* 测试调用：用当前表单值（含尚未保存的修改）真实请求一次 */}
          <div className="mt-6 border-t border-app-primary pt-4">
            <div className="text-sm text-app-secondary mb-2">
              {t('ai_test_hint')}
            </div>
            <Form layout="vertical">
              <Form.Item label={t('ai_test_prompt')}>
                <Input.TextArea
                  rows={2}
                  placeholder={t('ai_test_prompt_placeholder')}
                  value={aiTestPrompt}
                  onChange={(e) => setAiTestPrompt(e.target.value)}
                />
              </Form.Item>
            </Form>
            <Button loading={aiTesting} onClick={handleTestAI}>
              {aiTesting ? t('ai_test_running') : t('ai_test_button')}
            </Button>

            {aiTestError && (
              <Alert
                className="mt-3"
                type="error"
                showIcon
                message={t('ai_test_failed')}
                description={aiTestError}
              />
            )}

            {aiTestResult && (
              <Alert
                className="mt-3"
                type="success"
                showIcon
                message={t('ai_test_success', {
                  model: aiTestResult.model,
                  latency: aiTestResult.latency_ms,
                })}
                description={
                  <div className="space-y-1">
                    <div className="text-app-secondary">
                      {t('ai_test_tokens', {
                        prompt: aiTestResult.prompt_tokens,
                        completion: aiTestResult.completion_tokens,
                      })}
                    </div>
                    <div className="whitespace-pre-wrap break-words">
                      {aiTestResult.content}
                    </div>
                  </div>
                }
              />
            )}
          </div>
        </Card>

        {/* GitHub */}
        <Card title={t('github_title')} size="small">
          <Form layout="vertical">
            <Form.Item label={t('github_pat')} extra={t('github_pat_hint')}>
              <Input.Password
                value={configs['github.pat'] || ''}
                onChange={(e) => updateConfig('github.pat', e.target.value)}
              />
            </Form.Item>
            <Button
              type="primary"
              loading={saving === 'github'}
              onClick={() => handleSave('github', githubKeys)}
            >
              {t('save_button')}
            </Button>
          </Form>
        </Card>
      </div>
    </div>
  );
}
