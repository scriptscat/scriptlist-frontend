'use client';

import { useState } from 'react';
import { useSWRConfig } from 'swr';
import {
  Alert,
  Button,
  Collapse,
  Drawer,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Switch,
  Tag,
  message,
} from 'antd';
import { RobotOutlined } from '@ant-design/icons';
import { useTranslations } from 'next-intl';
import type { ColumnsType, TableProps } from 'antd/es/table';
import { adminService } from '@/lib/api/services/admin';
import type {
  ScriptAuditDetail,
  ScriptAuditItem,
} from '@/lib/api/services/admin';
import { aiReviewService } from '@/lib/api/services/aiReview';
import { useAdminScriptAudits } from '@/lib/api/hooks/admin';
import {
  resetScriptAuditAIReviewPolling,
  scriptAuditAIReviewKey,
} from '@/lib/api/hooks/useAIReviews';
import { APIError } from '@/types/api';
import { useTableStateLocale } from '../../components/tableState';
import { AdminResponsiveList } from '../../components/AdminResponsiveList';
import type { AdminCardSpec } from '../../components/AdminResponsiveList';
import { AdminListPage, AdminFilterBar } from '../../components/AdminListPage';
import { AdminTable } from '../../components/AdminTable';
import ScriptAuditAIReview from './ScriptAuditAIReview';

const STATUS_PENDING = 1;
const STATUS_APPROVED = 2;
const STATUS_REJECTED = 3;
const SCRIPT_STATUS_AUDIT = 3;
const ACTION_MODAL_Z_INDEX = 1200;

type StatusFilter = 0 | 1 | 2 | 3; // 0 = all

// 脚本当前审核状态筛选，与后端 script_audit_status 对应
const SCRIPT_AUDIT_FILTER_ALL = 0;
const SCRIPT_AUDIT_FILTER_AUDITING = 1;
const SCRIPT_AUDIT_FILTER_NOT_AUDITING = 2;
type ScriptAuditFilter = 0 | 1 | 2;

export default function ScriptAuditsClient() {
  const t = useTranslations('admin.script_audits');
  const [page, setPage] = useState(1);
  const [size] = useState(20);
  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>(STATUS_PENDING);
  const [scriptAuditFilter, setScriptAuditFilter] = useState<ScriptAuditFilter>(
    SCRIPT_AUDIT_FILTER_ALL,
  );
  const [scriptNameInput, setScriptNameInput] = useState('');
  const [scriptNameFilter, setScriptNameFilter] = useState('');

  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<ScriptAuditDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [aiReviewOpen, setAiReviewOpen] = useState(false);
  const [aiReviewNote, setAiReviewNote] = useState('');
  const [aiReviewSubmitting, setAiReviewSubmitting] = useState(false);
  const [approveForm] = Form.useForm<{ reason?: string }>();
  const [rejectForm] = Form.useForm<{ reason: string }>();
  const [submitting, setSubmitting] = useState(false);

  // 与抽屉里的结论卡共用同一个 SWR key，提交后 mutate 即可让卡片立刻重新拉取。
  // 不在这里再调一次 useScriptAuditAIReview：那会多出一个轮询订阅者与定时器。
  const { mutate } = useSWRConfig();

  const {
    list: data,
    total,
    isLoading,
    isRefreshing,
    error,
    refresh: fetchList,
  } = useAdminScriptAudits({
    page,
    size,
    status: statusFilter,
    scriptName: scriptNameFilter,
    scriptAuditStatus: scriptAuditFilter,
  });
  const tableLocale = useTableStateLocale({
    isLoading,
    error,
    onRetry: fetchList,
  });

  const openDetail = async (id: number) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetail(null);
    try {
      const resp = await adminService.getScriptAudit(id);
      setDetail(resp);
    } catch (err) {
      if (err instanceof APIError) message.error(err.msg);
    } finally {
      setDetailLoading(false);
    }
  };

  const openApprove = () => {
    approveForm.resetFields();
    setApproveOpen(true);
  };

  const handleApprove = async () => {
    if (!detail) return;
    const values = await approveForm.validateFields();
    setSubmitting(true);
    try {
      await adminService.approveScriptAudit(detail.id, values.reason?.trim());
      message.success(t('approve_success'));
      setApproveOpen(false);
      setDetailOpen(false);
      fetchList();
    } catch (err) {
      if (err instanceof APIError) message.error(err.msg);
    } finally {
      setSubmitting(false);
    }
  };

  const openReject = () => {
    rejectForm.resetFields();
    setRejectOpen(true);
  };

  const handleReject = async () => {
    if (!detail) return;
    const values = await rejectForm.validateFields();
    setSubmitting(true);
    try {
      await adminService.rejectScriptAudit(detail.id, values.reason);
      message.success(t('reject_success'));
      setRejectOpen(false);
      setDetailOpen(false);
      fetchList();
    } catch (err) {
      if (err instanceof APIError) message.error(err.msg);
    } finally {
      setSubmitting(false);
    }
  };

  const openAIReview = () => {
    setAiReviewOpen(true);
  };

  const closeAIReview = () => {
    setAiReviewOpen(false);
    setAiReviewNote('');
  };

  const handleAIReview = async () => {
    if (!detail) return;
    setAiReviewSubmitting(true);
    try {
      await aiReviewService.triggerAuditReview(
        detail.id,
        aiReviewNote.trim() || undefined,
      );
      message.success(t('ai_review_submit_success'));
      closeAIReview();
      resetScriptAuditAIReviewPolling(detail.id);
      void mutate(scriptAuditAIReviewKey(detail.id));
    } catch (err) {
      if (err instanceof APIError) {
        message.error(err.msg);
      } else {
        message.error(t('ai_review_submit_failed'));
      }
    } finally {
      setAiReviewSubmitting(false);
    }
  };

  const statusTag = (status: number) => {
    if (status === STATUS_PENDING)
      return <Tag color="orange">{t('status_pending')}</Tag>;
    if (status === STATUS_APPROVED)
      return <Tag color="green">{t('status_approved')}</Tag>;
    if (status === STATUS_REJECTED)
      return <Tag color="red">{t('status_rejected')}</Tag>;
    return <Tag>{status}</Tag>;
  };

  const statusFilterOptions = [
    { text: t('status_pending'), value: STATUS_PENDING },
    { text: t('status_approved'), value: STATUS_APPROVED },
    { text: t('status_rejected'), value: STATUS_REJECTED },
  ];

  const scriptAuditFilterOptions = [
    { text: t('script_auditing'), value: SCRIPT_AUDIT_FILTER_AUDITING },
    { text: t('script_not_auditing'), value: SCRIPT_AUDIT_FILTER_NOT_AUDITING },
  ];

  const handleScriptNameSearch = (value: string) => {
    setPage(1);
    setScriptNameFilter(value.trim());
  };

  const handleTableChange: TableProps<ScriptAuditItem>['onChange'] = (
    pagination,
    filters,
  ) => {
    const nextStatus = filters.status?.[0];
    const parsedStatus =
      nextStatus === undefined ? undefined : Number(nextStatus);
    setStatusFilter(
      parsedStatus !== undefined && Number.isFinite(parsedStatus)
        ? (parsedStatus as StatusFilter)
        : 0,
    );
    const nextScriptAudit = Number(filters.script_status?.[0]);
    setScriptAuditFilter(
      nextScriptAudit === SCRIPT_AUDIT_FILTER_AUDITING ||
        nextScriptAudit === SCRIPT_AUDIT_FILTER_NOT_AUDITING
        ? nextScriptAudit
        : SCRIPT_AUDIT_FILTER_ALL,
    );
    setPage(pagination.current || 1);
  };

  const scriptAuditSwitch = (status: number) => (
    <Switch
      checked={status === SCRIPT_STATUS_AUDIT}
      checkedChildren={t('script_auditing')}
      unCheckedChildren={t('script_not_auditing')}
      aria-label={t('col_script_audit_status')}
      disabled
    />
  );

  // 脚本链接（表格与窄屏卡片共用）
  const scriptLink = (row: ScriptAuditItem) => (
    <a
      href={`/script-show-page/${row.script_id}`}
      target="_blank"
      rel="noreferrer"
    >
      {row.script_name || `#${row.script_id}`}
    </a>
  );

  const toCard = (row: ScriptAuditItem): AdminCardSpec => ({
    title: scriptLink(row),
    subtitle: [
      `#${row.id}`,
      `v${row.version}`,
      row.submitter || `#${row.submitter_id}`,
    ],
    badges: statusTag(row.status),
    fields: [
      {
        label: t('col_script_audit_status'),
        value: scriptAuditSwitch(row.script_status),
      },
    ],
    time: row.createtime,
    actions: [
      {
        key: 'review',
        label: t('action_review'),
        onClick: () => openDetail(row.id),
      },
    ],
  });

  const columns: ColumnsType<ScriptAuditItem> = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 80 },
    {
      title: t('col_script'),
      key: 'script',
      render: (_, row) => scriptLink(row),
    },
    {
      title: t('col_version'),
      dataIndex: 'version',
      key: 'version',
      width: 120,
    },
    {
      title: t('col_submitter'),
      key: 'submitter',
      render: (_, row) => (
        <span>{row.submitter || `#${row.submitter_id}`}</span>
      ),
    },
    {
      title: t('col_status'),
      dataIndex: 'status',
      key: 'status',
      render: (s: number) => statusTag(s),
      width: 100,
      filters: statusFilterOptions,
      filterMultiple: false,
      filteredValue: statusFilter === 0 ? null : [statusFilter],
    },
    {
      title: t('col_script_audit_status'),
      dataIndex: 'script_status',
      key: 'script_status',
      width: 120,
      align: 'center',
      filters: scriptAuditFilterOptions,
      filterMultiple: false,
      filteredValue:
        scriptAuditFilter === SCRIPT_AUDIT_FILTER_ALL
          ? null
          : [scriptAuditFilter],
      render: (status: number) => scriptAuditSwitch(status),
    },
    {
      title: t('col_createtime'),
      dataIndex: 'createtime',
      key: 'createtime',
      width: 170,
      render: (v: number) => new Date(v * 1000).toLocaleString(),
    },
    {
      title: t('col_actions'),
      key: 'actions',
      width: 100,
      render: (_, row) => (
        <Button type="link" onClick={() => openDetail(row.id)}>
          {t('action_review')}
        </Button>
      ),
    },
  ];

  return (
    <div>
      <AdminListPage
        title={t('title')}
        total={total}
        refresh={{
          rows: data,
          isRefreshing,
          onRefresh: fetchList,
          error,
        }}
      >
        <AdminFilterBar>
          {/* 「标签：控件」成组，窄屏换行时不分开 */}
          <span className="flex items-center gap-2">
            <span>
              {t('filter_status')}
              {':'}
            </span>
            <Select<StatusFilter>
              aria-label={t('filter_status')}
              value={statusFilter}
              style={{ width: 140 }}
              onChange={(v) => {
                setPage(1);
                setStatusFilter(v);
              }}
              options={[
                { value: 0, label: t('filter_all') },
                { value: STATUS_PENDING, label: t('status_pending') },
                { value: STATUS_APPROVED, label: t('status_approved') },
                { value: STATUS_REJECTED, label: t('status_rejected') },
              ]}
            />
          </span>
          <span className="flex items-center gap-2">
            <span>
              {t('col_script_audit_status')}
              {':'}
            </span>
            <Select<ScriptAuditFilter>
              aria-label={t('col_script_audit_status')}
              value={scriptAuditFilter}
              style={{ width: 140 }}
              onChange={(v) => {
                setPage(1);
                setScriptAuditFilter(v);
              }}
              options={[
                { value: SCRIPT_AUDIT_FILTER_ALL, label: t('filter_all') },
                {
                  value: SCRIPT_AUDIT_FILTER_AUDITING,
                  label: t('script_auditing'),
                },
                {
                  value: SCRIPT_AUDIT_FILTER_NOT_AUDITING,
                  label: t('script_not_auditing'),
                },
              ]}
            />
          </span>
          <Input.Search
            allowClear
            value={scriptNameInput}
            onChange={(e) => {
              setScriptNameInput(e.target.value);
              if (e.target.value === '' && scriptNameFilter !== '') {
                setPage(1);
                setScriptNameFilter('');
              }
            }}
            onSearch={handleScriptNameSearch}
            placeholder={t('filter_script_name_placeholder')}
            className="!w-full md:!w-[260px]"
          />
        </AdminFilterBar>
        <AdminResponsiveList<ScriptAuditItem>
          table={
            <AdminTable<ScriptAuditItem>
              rowKey="id"
              columns={columns}
              dataSource={data}
              loading={isLoading || isRefreshing}
              locale={tableLocale}
              onChange={handleTableChange}
              pagination={{
                current: page,
                pageSize: size,
                total,
                onChange: (p) => setPage(p),
                showSizeChanger: false,
              }}
            />
          }
          rows={data}
          rowKey="id"
          card={toCard}
          isLoading={isLoading}
          isRefreshing={isRefreshing}
          error={error}
          onRetry={fetchList}
          pagination={{
            current: page,
            total,
            pageSize: size,
            onChange: setPage,
          }}
        />
      </AdminListPage>

      <Drawer
        title={t('drawer_title')}
        width={Math.min(
          960,
          typeof window !== 'undefined' ? window.innerWidth - 80 : 960,
        )}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        destroyOnHidden
        loading={detailLoading}
        extra={
          detail ? (
            <Space>
              <Button
                icon={<RobotOutlined />}
                onClick={openAIReview}
                loading={aiReviewSubmitting}
                style={{ color: '#8250df', borderColor: '#d8c2f7' }}
              >
                {t('action_ai_review')}
              </Button>
              {(detail.status === STATUS_PENDING ||
                detail.status === STATUS_REJECTED) && (
                <>
                  {detail.status === STATUS_PENDING && (
                    <Button danger onClick={openReject} disabled={submitting}>
                      {t('action_reject')}
                    </Button>
                  )}
                  <Button
                    type="primary"
                    onClick={openApprove}
                    loading={submitting}
                  >
                    {t('action_approve')}
                  </Button>
                </>
              )}
            </Space>
          ) : null
        }
      >
        {detail && (
          <div className="space-y-4">
            <ScriptAuditAIReview
              auditId={detail.id}
              onTrigger={openAIReview}
              triggering={aiReviewSubmitting}
            />
            <div>
              <b>
                {t('detail_script')}
                {':'}
              </b>{' '}
              <a
                href={`/script-show-page/${detail.script_id}`}
                target="_blank"
                rel="noreferrer"
              >
                {detail.script_name || `#${detail.script_id}`}
              </a>{' '}
              <Tag>{detail.version}</Tag>
              {statusTag(detail.status)}
            </div>
            <div>
              <b>
                {t('detail_submitter')}
                {':'}
              </b>{' '}
              {detail.submitter || `#${detail.submitter_id}`}
            </div>
            {detail.changelog && (
              <div>
                <b>
                  {t('detail_changelog')}
                  {':'}
                </b>
                <pre className="whitespace-pre-wrap text-sm bg-gray-50 dark:bg-zinc-800 p-3 rounded">
                  {detail.changelog}
                </pre>
              </div>
            )}
            {detail.reason && (
              <div>
                <b>
                  {t('detail_reason')}
                  {':'}
                </b>
                <pre className="whitespace-pre-wrap text-sm bg-gray-50 dark:bg-zinc-800 p-3 rounded">
                  {detail.reason}
                </pre>
              </div>
            )}
            <div>
              <b>
                {t('detail_code')}
                {':'}
              </b>
              <pre className="text-xs bg-gray-50 dark:bg-zinc-800 p-3 rounded max-h-[60vh] overflow-auto">
                {detail.code}
              </pre>
            </div>
          </div>
        )}
      </Drawer>

      <Modal
        title={t('approve_modal_title')}
        open={approveOpen}
        zIndex={ACTION_MODAL_Z_INDEX}
        onCancel={() => setApproveOpen(false)}
        onOk={handleApprove}
        confirmLoading={submitting}
        okText={t('action_approve')}
      >
        <Form form={approveForm} layout="vertical">
          <Form.Item name="reason" label={t('approve_reason_label')}>
            <Input.TextArea
              rows={4}
              maxLength={1024}
              showCount
              placeholder={t('approve_reason_placeholder')}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={t('reject_modal_title')}
        open={rejectOpen}
        zIndex={ACTION_MODAL_Z_INDEX}
        onCancel={() => setRejectOpen(false)}
        onOk={handleReject}
        confirmLoading={submitting}
        okButtonProps={{ danger: true }}
        okText={t('action_reject')}
      >
        <Form form={rejectForm} layout="vertical">
          <Form.Item
            name="reason"
            label={t('reject_reason_label')}
            rules={[{ required: true, message: t('reject_reason_required') }]}
          >
            <Input.TextArea
              rows={4}
              placeholder={t('reject_reason_placeholder')}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={t('ai_review_modal_title')}
        open={aiReviewOpen}
        zIndex={ACTION_MODAL_Z_INDEX}
        onCancel={closeAIReview}
        onOk={handleAIReview}
        confirmLoading={aiReviewSubmitting}
        okText={t('action_ai_review')}
        width={640}
      >
        <Space orientation="vertical" size={12} className="w-full">
          <Alert
            type="info"
            showIcon
            title={t('ai_review_modal_alert', {
              name: detail?.script_name ?? '',
              version: detail?.version ?? '',
            })}
          />
          <div>
            <div className="mb-1">{t('ai_review_note_label')}</div>
            <Input.TextArea
              rows={4}
              maxLength={500}
              showCount
              value={aiReviewNote}
              onChange={(e) => setAiReviewNote(e.target.value)}
              placeholder={t('ai_review_note_placeholder')}
            />
            <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {t('ai_review_modal_hint')}
            </div>
          </div>
          <Collapse
            size="small"
            items={[
              {
                key: 'preview',
                label: t('ai_review_modal_preview_toggle'),
                children: (
                  <pre className="whitespace-pre-wrap text-xs font-mono bg-gray-50 dark:bg-zinc-800 p-3 rounded m-0 max-h-60 overflow-auto">
                    {`# 管理员补充说明（平台填写，可信，仅指出重点核查方向）\n\n${
                      aiReviewNote.trim() || '(空)'
                    }`}
                  </pre>
                ),
              },
            ]}
          />
        </Space>
      </Modal>
    </div>
  );
}
