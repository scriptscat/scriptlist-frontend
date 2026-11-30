'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckOutlined,
  CodeOutlined,
  CopyOutlined,
  DeleteOutlined,
  DownOutlined,
  EditOutlined,
  ExclamationCircleOutlined,
  KeyOutlined,
  PlusOutlined,
  StopOutlined,
  UpOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Checkbox,
  Empty,
  Input,
  Modal,
  Segmented,
  Space,
  Spin,
  Tag,
  Typography,
  message,
} from 'antd';
import { useTranslations } from 'next-intl';
import {
  userService,
  type APIKeyItem,
  type APIKeyScope,
  type APIKeyStatus,
} from '@/lib/api/services/user';
import { APIError } from '@/types/api';
import { AdminRefreshControl } from '../../../admin/components/AdminRefreshControl';

const { Text } = Typography;

type FilterStatus = 'all' | APIKeyStatus;
type UsageLang = 'bearer' | 'x-api-key' | 'node';

const BASIC_SCOPES: APIKeyScope[] = [
  'user:read',
  'script:read',
  'script:write',
  'issue:read',
  'issue:write',
];

const PRIVILEGED_SCOPES: APIKeyScope[] = [
  'moderation:read',
  'moderation:write',
  'admin:read',
  'admin:write',
];

const EXPIRY_OPTIONS = [30, 90, 180, 365, 0] as const;

function isPrivilegedScope(scope: string): boolean {
  return scope.startsWith('admin:') || scope.startsWith('moderation:');
}

function formatDateTime(unixSec: number): string {
  if (!unixSec) return '';
  return new Date(unixSec * 1000).toLocaleString();
}

function formatDate(unixSec: number): string {
  if (!unixSec) return '';
  return new Date(unixSec * 1000).toLocaleDateString();
}

export default function ApiKeySettings() {
  const t = useTranslations('user.api_key');
  const tCommon = useTranslations('common');
  const [modal, contextHolder] = Modal.useModal();

  const [keys, setKeys] = useState<APIKeyItem[]>([]);
  const [availableScopes, setAvailableScopes] =
    useState<APIKeyScope[]>(BASIC_SCOPES);
  const [loading, setLoading] = useState(true);
  // 手动刷新：与首屏 loading 分开，避免整块占位闪一下
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string>('');
  const [filter, setFilter] = useState<FilterStatus>('all');

  // 调用示例折叠面板
  const [usageOpen, setUsageOpen] = useState(false);
  const [usageLang, setUsageLang] = useState<UsageLang>('bearer');
  const [copiedId, setCopiedId] = useState<string>('');

  // 创建 / 编辑弹窗状态
  const [formOpen, setFormOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<APIKeyItem | null>(null);
  const [formName, setFormName] = useState('');
  const [formScopes, setFormScopes] = useState<APIKeyScope[]>([
    'user:read',
    'script:read',
  ]);
  const [formExpiryDays, setFormExpiryDays] = useState<number>(90);
  const [submitting, setSubmitting] = useState(false);

  // 创建成功一次性明文展示弹窗
  const [revealedKey, setRevealedKey] = useState<string>('');

  const apiOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || 'https://scriptcat.org';

  const fetchKeys = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await userService.listAPIKeys();
      setKeys(res.list || []);
      if (res.available_scopes && res.available_scopes.length > 0) {
        setAvailableScopes(res.available_scopes);
      }
    } catch (err) {
      const msg = err instanceof APIError ? err.msg : t('load_failed');
      setLoadError(msg);
    } finally {
      setLoading(false);
    }
  }, [t]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetchKeys();
    } finally {
      setRefreshing(false);
    }
  }, [fetchKeys]);

  useEffect(() => {
    void fetchKeys();
  }, [fetchKeys]);

  const counts = useMemo(() => {
    let active = 0;
    let expired = 0;
    let revoked = 0;
    for (const k of keys) {
      if (k.status === 'active') active++;
      else if (k.status === 'expired') expired++;
      else revoked++;
    }
    return { all: keys.length, active, expired, revoked };
  }, [keys]);

  const filteredKeys = useMemo(() => {
    if (filter === 'all') return keys;
    return keys.filter((k) => k.status === filter);
  }, [keys, filter]);

  const basicAvailable = useMemo(
    () => BASIC_SCOPES.filter((s) => availableScopes.includes(s)),
    [availableScopes],
  );
  const privilegedAvailable = useMemo(
    () => PRIVILEGED_SCOPES.filter((s) => availableScopes.includes(s)),
    [availableScopes],
  );

  const copyText = async (text: string, id: string, successMsg?: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      message.success(successMsg || t('copy_success'));
      setTimeout(() => setCopiedId((cur) => (cur === id ? '' : cur)), 2000);
    } catch {
      message.error(t('copy_failed'));
    }
  };

  const usageSnippets: Record<UsageLang, string> = useMemo(
    () => ({
      bearer: `curl -H "Authorization: Bearer sc_pat_your_api_key" \\\n  ${apiOrigin}/api/v2/users`,
      'x-api-key': `curl -H "X-API-Key: sc_pat_your_api_key" \\\n  ${apiOrigin}/api/v2/scripts?page=1`,
      node: `const res = await fetch('${apiOrigin}/api/v2/users', {\n  headers: { Authorization: 'Bearer ' + process.env.SCRIPTCAT_API_KEY },\n});\nconst data = await res.json();`,
    }),
    [apiOrigin],
  );

  const openCreateModal = () => {
    setEditingKey(null);
    setFormName('');
    setFormScopes(['user:read', 'script:read']);
    setFormExpiryDays(90);
    setFormOpen(true);
  };

  const openEditModal = (item: APIKeyItem) => {
    setEditingKey(item);
    setFormName(item.name);
    setFormScopes(item.scopes.filter((s) => availableScopes.includes(s)));
    setFormOpen(true);
  };

  const toggleScope = (scope: APIKeyScope, checked: boolean) => {
    setFormScopes((prev) => {
      if (checked) {
        return prev.includes(scope) ? prev : [...prev, scope];
      }
      return prev.filter((s) => s !== scope);
    });
  };

  const handleSubmitForm = async () => {
    const trimmed = formName.trim();
    if (!trimmed) {
      message.warning(t('name_required'));
      return;
    }
    if (formScopes.length === 0) {
      message.warning(t('scopes_required'));
      return;
    }
    setSubmitting(true);
    try {
      if (editingKey) {
        await userService.updateAPIKey(editingKey.id, {
          name: trimmed,
          scopes: formScopes,
        });
        message.success(t('update_success'));
        setFormOpen(false);
        setEditingKey(null);
        await fetchKeys();
      } else {
        const res = await userService.createAPIKey({
          name: trimmed,
          scopes: formScopes,
          expires_in_days: formExpiryDays,
        });
        setFormOpen(false);
        setRevealedKey(res.api_key);
        await fetchKeys();
      }
    } catch (err) {
      message.error(err instanceof APIError ? err.msg : t('submit_failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeOrDelete = (item: APIKeyItem) => {
    const isActive = item.status === 'active';
    modal.confirm({
      title: isActive ? t('revoke_confirm_title') : t('delete_confirm_title'),
      icon: <ExclamationCircleOutlined />,
      content: isActive
        ? t('revoke_confirm_content', { name: item.name })
        : t('delete_confirm_content', { name: item.name }),
      okText: isActive ? t('revoke_confirm_ok') : t('delete_confirm_ok'),
      cancelText: tCommon('cancel'),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await userService.deleteAPIKey(item.id);
          message.success(
            res.action === 'revoked'
              ? t('revoke_success')
              : t('delete_success'),
          );
          await fetchKeys();
        } catch (err) {
          message.error(err instanceof APIError ? err.msg : t('action_failed'));
        }
      },
    });
  };

  const renderStatusTag = (status: APIKeyStatus) => {
    switch (status) {
      case 'active':
        return <Tag color="success">{t('status_active')}</Tag>;
      case 'expired':
        return <Tag color="warning">{t('status_expired')}</Tag>;
      case 'revoked':
        return <Tag>{t('status_revoked')}</Tag>;
    }
  };

  const getExpiryLabel = (days: number) => {
    if (days === 0) return t('expiry_never');
    return t('expiry_days', { days });
  };

  const revealCurl = revealedKey
    ? `curl -H "Authorization: Bearer ${revealedKey}" \\\n  ${apiOrigin}/api/v2/users`
    : '';

  return (
    <div className="flex flex-col gap-4">
      {contextHolder}

      {/* 顶部说明横幅 */}
      <div className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-neutral-50/80 p-4 dark:border-neutral-700 dark:bg-neutral-900/60 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-2 text-base font-semibold">
            <KeyOutlined className="text-indigo-500" />
            <span>{t('title')}</span>
          </div>
          <Text type="secondary" className="text-[13px]">
            {t('description')}
          </Text>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <AdminRefreshControl
            rows={keys}
            isRefreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            error={loadError || undefined}
            compact
          />
          <Button
            icon={<CodeOutlined />}
            onClick={() => setUsageOpen((v) => !v)}
          >
            {t('usage_toggle')}
            {usageOpen ? (
              <UpOutlined className="ml-1 text-[11px]" />
            ) : (
              <DownOutlined className="ml-1 text-[11px]" />
            )}
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={openCreateModal}
          >
            {t('create_button')}
          </Button>
        </div>
      </div>

      {/* 可折叠调用示例面板 */}
      {usageOpen && (
        <div className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-700 dark:bg-neutral-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <Segmented
              size="small"
              value={usageLang}
              onChange={(val) => setUsageLang(val as UsageLang)}
              options={[
                { label: 'curl (Bearer)', value: 'bearer' },
                { label: 'curl (X-API-Key)', value: 'x-api-key' },
                { label: 'Node.js', value: 'node' },
              ]}
            />
            <Button
              size="small"
              icon={copiedId === 'usage' ? <CheckOutlined /> : <CopyOutlined />}
              onClick={() => copyText(usageSnippets[usageLang], 'usage')}
            >
              {t('copy_example')}
            </Button>
          </div>
          <pre className="m-0 overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-slate-900 p-3 font-mono text-xs leading-relaxed text-slate-100">
            {usageSnippets[usageLang]}
          </pre>
          <div className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            {t('usage_security_note')}
          </div>
        </div>
      )}

      {/* 状态分段筛选 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented
          value={filter}
          onChange={(val) => setFilter(val as FilterStatus)}
          options={[
            { label: `${t('filter_all')} (${counts.all})`, value: 'all' },
            {
              label: `${t('status_active')} (${counts.active})`,
              value: 'active',
            },
            {
              label: `${t('status_expired')} (${counts.expired})`,
              value: 'expired',
            },
            {
              label: `${t('status_revoked')} (${counts.revoked})`,
              value: 'revoked',
            },
          ]}
        />
        <Text type="secondary" className="text-xs">
          {t('security_isolation_hint')}
        </Text>
      </div>

      {/* 列表主体 */}
      {loading && keys.length === 0 ? (
        <div className="flex min-h-[200px] items-center justify-center">
          <Spin />
        </div>
      ) : loadError ? (
        <Alert
          type="error"
          showIcon
          title={loadError}
          action={
            <Button size="small" onClick={() => void fetchKeys()}>
              {t('retry')}
            </Button>
          }
        />
      ) : filteredKeys.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-200 py-10 dark:border-neutral-700">
          <Empty
            description={
              keys.length === 0 ? t('empty_initial') : t('empty_filtered')
            }
          >
            {keys.length === 0 && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={openCreateModal}
              >
                {t('create_button')}
              </Button>
            )}
          </Empty>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredKeys.map((item) => {
            const inactive = item.status !== 'active';
            return (
              <div
                key={item.id}
                className={`rounded-xl border border-neutral-200 bg-white p-4 transition-colors dark:border-neutral-700 dark:bg-neutral-900 ${
                  inactive ? 'opacity-70' : ''
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    {/* 标题行 */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-semibold text-neutral-900 dark:text-neutral-100">
                        {item.name}
                      </span>
                      {renderStatusTag(item.status)}
                      <code className="rounded bg-neutral-100 px-2 py-0.5 font-mono text-xs text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                        {`${item.key_prefix}••••••••`}
                      </code>
                    </div>

                    {/* Scope 标签 */}
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {item.scopes.map((scope) => (
                        <Tag
                          key={scope}
                          color={isPrivilegedScope(scope) ? 'purple' : 'blue'}
                          className="m-0 font-mono text-xs"
                        >
                          {scope}
                        </Tag>
                      ))}
                    </div>

                    {/* 元信息 */}
                    <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
                      <span>
                        {`${t('meta_created')}: ${formatDate(item.createtime)}`}
                      </span>
                      <span>
                        {`${t('meta_expires')}: ${
                          item.expires_at === 0
                            ? t('expiry_never')
                            : formatDate(item.expires_at)
                        }`}
                      </span>
                      <span>
                        {`${t('meta_last_used')}: ${
                          item.last_used_at
                            ? `${formatDateTime(item.last_used_at)}${item.last_used_ip ? ` (${item.last_used_ip})` : ''}`
                            : t('never_used')
                        }`}
                      </span>
                    </div>
                  </div>

                  {/* 操作按钮 */}
                  <Space size="small" className="shrink-0">
                    {!inactive ? (
                      <>
                        <Button
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => openEditModal(item)}
                        >
                          {t('action_edit')}
                        </Button>
                        <Button
                          size="small"
                          danger
                          icon={<StopOutlined />}
                          onClick={() => handleRevokeOrDelete(item)}
                        >
                          {t('action_revoke')}
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="small"
                        danger
                        type="text"
                        icon={<DeleteOutlined />}
                        onClick={() => handleRevokeOrDelete(item)}
                      >
                        {t('action_delete')}
                      </Button>
                    )}
                  </Space>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 创建 / 编辑弹窗 */}
      <Modal
        title={editingKey ? t('edit_modal_title') : t('create_modal_title')}
        open={formOpen}
        onOk={() => void handleSubmitForm()}
        onCancel={() => {
          setFormOpen(false);
          setEditingKey(null);
        }}
        okText={editingKey ? t('save_button') : t('create_submit')}
        cancelText={tCommon('cancel')}
        confirmLoading={submitting}
        width={620}
        destroyOnHidden
      >
        <div className="flex max-h-[65vh] flex-col gap-4 overflow-y-auto py-2 pr-1">
          {/* 名称 */}
          <div>
            <div className="mb-1.5 text-sm font-medium">{t('field_name')}</div>
            <Input
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder={t('field_name_placeholder')}
              maxLength={64}
              showCount
            />
          </div>

          {/* 有效期（仅创建时可选） */}
          {!editingKey && (
            <div>
              <div className="mb-1.5 text-sm font-medium">
                {t('field_expiry')}
              </div>
              <div className="flex flex-wrap gap-2">
                {EXPIRY_OPTIONS.map((days) => (
                  <Button
                    key={days}
                    size="small"
                    type={formExpiryDays === days ? 'primary' : 'default'}
                    onClick={() => setFormExpiryDays(days)}
                  >
                    {getExpiryLabel(days)}
                  </Button>
                ))}
              </div>
              <div className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                {formExpiryDays === 0
                  ? t('expiry_never_hint')
                  : t('expiry_days_hint', { days: formExpiryDays })}
              </div>
            </div>
          )}

          {/* 权限范围 */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-sm font-medium">{t('field_scopes')}</span>
              <Text type="secondary" className="text-xs">
                {t('scopes_selected_count', { count: formScopes.length })}
              </Text>
            </div>

            {/* 基础资源 */}
            <div className="mb-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
              {t('scope_group_basic')}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {basicAvailable.map((scope) => {
                const checked = formScopes.includes(scope);
                return (
                  <label
                    key={scope}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 transition-colors ${
                      checked
                        ? 'border-blue-500 bg-blue-50/50 dark:border-blue-400 dark:bg-blue-950/30'
                        : 'border-neutral-200 hover:border-neutral-300 dark:border-neutral-700 dark:hover:border-neutral-600'
                    }`}
                  >
                    <Checkbox
                      checked={checked}
                      onChange={(e) => toggleScope(scope, e.target.checked)}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-xs font-semibold">
                        {scope}
                      </div>
                      <div className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                        {t(`scope_desc_${scope.replace(':', '_')}`)}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            {/* 审核与管理（仅对有权限角色展示） */}
            {privilegedAvailable.length > 0 && (
              <>
                <div className="mb-2 mt-4 text-xs font-medium text-purple-600 dark:text-purple-400">
                  {t('scope_group_privileged')}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {privilegedAvailable.map((scope) => {
                    const checked = formScopes.includes(scope);
                    return (
                      <label
                        key={scope}
                        className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 transition-colors ${
                          checked
                            ? 'border-purple-500 bg-purple-50/50 dark:border-purple-400 dark:bg-purple-950/30'
                            : 'border-neutral-200 hover:border-neutral-300 dark:border-neutral-700 dark:hover:border-neutral-600'
                        }`}
                      >
                        <Checkbox
                          checked={checked}
                          onChange={(e) => toggleScope(scope, e.target.checked)}
                          className="mt-0.5"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-mono text-xs font-semibold">
                            {scope}
                          </div>
                          <div className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                            {t(`scope_desc_${scope.replace(':', '_')}`)}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </Modal>

      {/* 创建成功：明文密钥一次性展示弹窗（关闭后立即卸载，不留明文在 DOM 中） */}
      {revealedKey && (
        <Modal
          title={t('reveal_modal_title')}
          open
          mask={{ closable: false }}
          destroyOnHidden
          onCancel={() => setRevealedKey('')}
          footer={[
            <Button
              key="done"
              type="primary"
              onClick={() => setRevealedKey('')}
            >
              {t('reveal_done')}
            </Button>,
          ]}
          width={600}
        >
          <div className="flex flex-col gap-4 py-2">
            <Alert
              type="warning"
              showIcon
              title={t('reveal_warning_title')}
              description={t('reveal_warning_desc')}
            />

            <div>
              <div className="mb-1.5 text-sm font-medium">{'API Key'}</div>
              <div className="flex items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 p-2.5 dark:border-neutral-700 dark:bg-neutral-900">
                <code className="min-w-0 flex-1 break-all font-mono text-xs font-semibold">
                  {revealedKey}
                </code>
                <Button
                  size="small"
                  type="primary"
                  icon={
                    copiedId === 'secret' ? <CheckOutlined /> : <CopyOutlined />
                  }
                  onClick={() =>
                    copyText(revealedKey, 'secret', t('copy_key_success'))
                  }
                >
                  {t('copy')}
                </Button>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-sm font-medium">{t('quick_verify')}</span>
                <Button
                  size="small"
                  icon={
                    copiedId === 'curl' ? <CheckOutlined /> : <CopyOutlined />
                  }
                  onClick={() =>
                    copyText(revealCurl, 'curl', t('copy_curl_success'))
                  }
                >
                  {t('copy_command')}
                </Button>
              </div>
              <pre className="m-0 overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-slate-900 p-3 font-mono text-xs leading-relaxed text-slate-100">
                {revealCurl}
              </pre>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
