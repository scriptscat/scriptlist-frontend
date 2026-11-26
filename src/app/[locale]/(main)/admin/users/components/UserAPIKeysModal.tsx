'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ExclamationCircleOutlined,
  KeyOutlined,
  StopOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Empty,
  Input,
  Modal,
  Space,
  Spin,
  Tag,
  Typography,
  message,
} from 'antd';
import { useTranslations } from 'next-intl';
import { adminService, type UserItem } from '@/lib/api/services/admin';
import type { APIKeyItem, APIKeyStatus } from '@/lib/api/services/user';
import { APIError } from '@/types/api';

const { Text } = Typography;

interface UserAPIKeysModalProps {
  user: UserItem | null;
  onClose: () => void;
}

function formatDateTime(unixSec: number): string {
  if (!unixSec) return '';
  return new Date(unixSec * 1000).toLocaleString();
}

function formatDate(unixSec: number): string {
  if (!unixSec) return '';
  return new Date(unixSec * 1000).toLocaleDateString();
}

export default function UserAPIKeysModal({
  user,
  onClose,
}: UserAPIKeysModalProps) {
  const t = useTranslations('admin.users');
  const tCommon = useTranslations('common');
  const [modal, contextHolder] = Modal.useModal();

  const [list, setList] = useState<APIKeyItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revokingId, setRevokingId] = useState<number | null>(null);

  const loadKeys = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const res = await adminService.listUserAPIKeys(user.id);
      setList(res.list || []);
    } catch (err) {
      setError(err instanceof APIError ? err.msg : t('api_keys_load_failed'));
    } finally {
      setLoading(false);
    }
  }, [user, t]);

  useEffect(() => {
    if (user) {
      void loadKeys();
    } else {
      setList([]);
      setError('');
    }
  }, [user, loadKeys]);

  const handleForceRevoke = (item: APIKeyItem) => {
    if (!user) return;
    let reasonInput = '';
    modal.confirm({
      title: t('api_keys_revoke_confirm_title'),
      icon: <ExclamationCircleOutlined />,
      content: (
        <div className="mt-2 flex flex-col gap-2">
          <div>
            {t('api_keys_revoke_confirm_desc', {
              username: user.username,
              name: item.name,
            })}
          </div>
          <Input
            placeholder={t('api_keys_revoke_reason_placeholder')}
            maxLength={255}
            onChange={(e) => {
              reasonInput = e.target.value;
            }}
          />
        </div>
      ),
      okText: t('api_keys_revoke_action'),
      cancelText: tCommon('cancel'),
      okButtonProps: { danger: true },
      onOk: async () => {
        setRevokingId(item.id);
        try {
          await adminService.revokeUserAPIKey(
            user.id,
            item.id,
            reasonInput.trim() || undefined,
          );
          message.success(t('api_keys_revoke_success'));
          await loadKeys();
        } catch (err) {
          message.error(
            err instanceof APIError ? err.msg : t('api_keys_revoke_failed'),
          );
        } finally {
          setRevokingId(null);
        }
      },
    });
  };

  const renderStatus = (status: APIKeyStatus) => {
    switch (status) {
      case 'active':
        return <Tag color="success">{t('api_keys_status_active')}</Tag>;
      case 'expired':
        return <Tag color="warning">{t('api_keys_status_expired')}</Tag>;
      case 'revoked':
        return <Tag>{t('api_keys_status_revoked')}</Tag>;
    }
  };

  return (
    <>
      {contextHolder}
      <Modal
        title={
          <Space>
            <KeyOutlined />
            <span>
              {user
                ? t('api_keys_modal_title', {
                    username: user.username,
                    id: user.id,
                  })
                : t('action_api_keys')}
            </span>
          </Space>
        }
        open={Boolean(user)}
        onCancel={onClose}
        footer={[
          <Button key="close" onClick={onClose}>
            {t('api_keys_close')}
          </Button>,
        ]}
        width={720}
        destroyOnHidden
      >
        <div className="max-h-[65vh] overflow-y-auto py-2">
          {loading ? (
            <div className="flex min-h-[160px] items-center justify-center">
              <Spin />
            </div>
          ) : error ? (
            <Alert
              type="error"
              showIcon
              title={error}
              action={
                <Button size="small" onClick={() => void loadKeys()}>
                  {t('api_keys_retry')}
                </Button>
              }
            />
          ) : list.length === 0 ? (
            <Empty description={t('api_keys_empty')} />
          ) : (
            <div className="flex flex-col gap-3">
              {list.map((item) => {
                const isActive = item.status === 'active';
                return (
                  <div
                    key={item.id}
                    className={`rounded-lg border border-neutral-200 p-3.5 dark:border-neutral-700 ${
                      !isActive ? 'opacity-70' : ''
                    }`}
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{item.name}</span>
                          {renderStatus(item.status)}
                          <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                            {`${item.key_prefix}••••••••`}
                          </code>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {item.scopes.map((s) => (
                            <Tag
                              key={s}
                              color={
                                s.startsWith('admin:') ||
                                s.startsWith('moderation:')
                                  ? 'purple'
                                  : 'blue'
                              }
                              className="m-0 font-mono text-xs"
                            >
                              {s}
                            </Tag>
                          ))}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
                          <span>
                            {`${t('api_keys_created')}: ${formatDate(item.createtime)}`}
                          </span>
                          <span>
                            {`${t('api_keys_expires')}: ${
                              item.expires_at === 0
                                ? t('api_keys_permanent')
                                : formatDate(item.expires_at)
                            }`}
                          </span>
                          <span>
                            {`${t('api_keys_last_used')}: ${
                              item.last_used_at
                                ? `${formatDateTime(item.last_used_at)}${item.last_used_ip ? ` (${item.last_used_ip})` : ''}`
                                : t('api_keys_never_used')
                            }`}
                          </span>
                        </div>
                      </div>
                      {isActive && (
                        <Button
                          size="small"
                          danger
                          icon={<StopOutlined />}
                          loading={revokingId === item.id}
                          onClick={() => handleForceRevoke(item)}
                        >
                          {t('api_keys_revoke_action')}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
              <Text type="secondary" className="text-xs">
                {t('api_keys_admin_note')}
              </Text>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
