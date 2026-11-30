'use client';

import { useState } from 'react';
import {
  Alert,
  Button,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Tag,
} from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { useTranslations } from 'next-intl';
import { adminService } from '@/lib/api/services/admin';
import type { ScriptItem } from '@/lib/api/services/admin';
import { aiReviewService } from '@/lib/api/services/aiReview';
import { scriptService } from '@/lib/api/services/scripts/scripts';
import { useAdminScripts } from '@/lib/api/hooks/admin';
import { APIError } from '@/types/api';
import { useTableStateLocale } from '../../components/tableState';
import { AdminResponsiveList } from '../../components/AdminResponsiveList';
import type {
  AdminCardAction,
  AdminCardSpec,
} from '../../components/AdminResponsiveList';
import { AdminListPage } from '../../components/AdminListPage';
import { AdminTable } from '../../components/AdminTable';
import type { ColumnsType, TableProps } from 'antd/es/table';
import { Link } from '@/i18n/routing';
import dayjs from 'dayjs';
import DeleteScriptModal from './DeleteScriptModal';
import ScoreMultiplierModal from './ScoreMultiplierModal';

type ScriptSortField = 'trending_score';
type ScriptSortOrder = 'asc' | 'desc';
type ScriptStatusFilter = 1 | 2;

const STATUS_ACTIVE = 1;
const STATUS_DELETED = 2;
const PAGE_SIZE = 20;
const SORT_DEFAULT = 'default';

export default function ScriptsClient() {
  const t = useTranslations('admin.scripts');
  const tCard = useTranslations('admin.card');
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [searchField, setSearchField] = useState<
    'name' | 'description' | 'content'
  >('name');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [appliedSearchField, setAppliedSearchField] = useState<
    'name' | 'description' | 'content'
  >('name');
  const [statusFilter, setStatusFilter] = useState<
    ScriptStatusFilter | undefined
  >(undefined);
  const [visibilityModalOpen, setVisibilityModalOpen] = useState(false);
  const [editingScript, setEditingScript] = useState<ScriptItem | null>(null);
  const [newPublic, setNewPublic] = useState(1);
  const [newUnwell, setNewUnwell] = useState(2);
  const [sortField, setSortField] = useState<ScriptSortField | undefined>();
  const [sortOrder, setSortOrder] = useState<ScriptSortOrder | undefined>();
  const [trendingModalOpen, setTrendingModalOpen] = useState(false);
  const [editingTrendingScript, setEditingTrendingScript] =
    useState<ScriptItem | null>(null);
  const [newTrendingScore, setNewTrendingScore] = useState<number | null>(0);
  const [updatingTrendingScore, setUpdatingTrendingScore] = useState(false);
  const [deletingScript, setDeletingScript] = useState<ScriptItem | null>(null);
  const [reviewingScriptId, setReviewingScriptId] = useState<number | null>(
    null,
  );
  const [multiplierTarget, setMultiplierTarget] = useState<{
    id: number;
    name: string;
    multiplier: number;
    expireAt: number;
  } | null>(null);

  const {
    list: data,
    total,
    isLoading,
    isRefreshing,
    error,
    refresh: refreshList,
  } = useAdminScripts({
    page,
    keyword: appliedKeyword,
    status: statusFilter,
    searchField: appliedSearchField,
    sortField,
    sortOrder,
  });
  const tableLocale = useTableStateLocale({
    isLoading,
    error,
    onRetry: refreshList,
  });

  const handleSearch = () => {
    setAppliedKeyword(keyword);
    setAppliedSearchField(searchField);
    setPage(1);
  };

  const handleRestore = async (id: number) => {
    try {
      await adminService.restoreScript(id);
      message.success(t('restore_success'));
      refreshList();
    } catch (err) {
      if (err instanceof APIError) {
        message.error(err.msg);
      }
    }
  };

  const openVisibilityModal = (script: ScriptItem) => {
    setEditingScript(script);
    setNewPublic(script.public);
    setNewUnwell(script.unwell);
    setVisibilityModalOpen(true);
  };

  const openTrendingModal = (script: ScriptItem) => {
    setEditingTrendingScript(script);
    setNewTrendingScore(script.trending_score ?? 0);
    setTrendingModalOpen(true);
  };

  const handleUpdateVisibility = async () => {
    if (!editingScript) return;
    try {
      await Promise.all([
        scriptService.updatePublic(editingScript.id, newPublic),
        scriptService.updateUnwell(editingScript.id, newUnwell),
      ]);
      message.success(t('visibility_success'));
      setVisibilityModalOpen(false);
      setEditingScript(null);
      refreshList();
    } catch (err) {
      if (err instanceof APIError) {
        message.error(err.msg);
      }
    }
  };

  const handleUpdateTrendingScore = async () => {
    if (!editingTrendingScript || newTrendingScore === null) return;
    if (!Number.isFinite(newTrendingScore)) {
      message.error(t('trending_score_invalid'));
      return;
    }
    setUpdatingTrendingScore(true);
    try {
      await adminService.updateScriptTrendingScore(
        editingTrendingScript.id,
        newTrendingScore,
      );
      message.success(t('trending_score_success'));
      setTrendingModalOpen(false);
      setEditingTrendingScript(null);
      refreshList();
    } catch (err) {
      if (err instanceof APIError) {
        message.error(err.msg);
      }
    } finally {
      setUpdatingTrendingScore(false);
    }
  };

  const handleAIReview = async (script: ScriptItem) => {
    setReviewingScriptId(script.id);
    try {
      await aiReviewService.triggerScriptReview(script.id);
      message.success(t('ai_review_success'));
    } catch (err) {
      if (err instanceof APIError) {
        message.error(err.msg);
      }
    } finally {
      setReviewingScriptId(null);
    }
  };

  const handleTableChange: TableProps<ScriptItem>['onChange'] = (
    pagination,
    filters,
    sorter,
  ) => {
    const nextStatus = filters.status?.[0];
    const parsedStatus =
      nextStatus === undefined ? undefined : Number(nextStatus);
    setStatusFilter(
      parsedStatus !== undefined && Number.isFinite(parsedStatus)
        ? (parsedStatus as ScriptStatusFilter)
        : undefined,
    );
    const currentSorter = Array.isArray(sorter) ? sorter[0] : sorter;
    if (currentSorter?.field === 'trending_score' && currentSorter.order) {
      setSortField('trending_score');
      setSortOrder(currentSorter.order === 'ascend' ? 'asc' : 'desc');
    } else {
      setSortField(undefined);
      setSortOrder(undefined);
    }
    setPage(pagination.current || 1);
  };

  const formatTrendingScore = (score: number | undefined) => {
    if (typeof score !== 'number' || !Number.isFinite(score)) return '0';
    return score.toFixed(6).replace(/\.?0+$/, '');
  };

  const getTypeTag = (type: number) => {
    switch (type) {
      case 1:
        return <Tag color="blue">{t('type_userscript')}</Tag>;
      case 2:
        return <Tag color="orange">{t('type_subscribe')}</Tag>;
      case 3:
        return <Tag color="purple">{t('type_library')}</Tag>;
      default:
        return <Tag>{type}</Tag>;
    }
  };

  const getPublicTag = (pub: number) => {
    switch (pub) {
      case 1:
        return <Tag color="green">{t('public_public')}</Tag>;
      case 2:
        return <Tag color="orange">{t('public_unlisted')}</Tag>;
      case 3:
        return <Tag color="red">{t('public_private')}</Tag>;
      default:
        return <Tag>{pub}</Tag>;
    }
  };

  const getStatusTag = (status: number) => {
    if (status === STATUS_ACTIVE)
      return <Tag color="green">{t('status_active')}</Tag>;
    return <Tag color="red">{t('status_deleted')}</Tag>;
  };

  const renderMultiplier = (record: ScriptItem) => {
    const active = record.multiplier_expire_at > dayjs().unix();
    if (!active || record.score_multiplier === 1) {
      return <span style={{ color: '#999' }}>{'—'}</span>;
    }
    return (
      <span>
        {record.score_multiplier.toFixed(2)}
        {' × '}
        <span style={{ color: '#999', fontSize: 12 }}>
          {'('}
          {dayjs.unix(record.multiplier_expire_at).format('YYYY-MM-DD HH:mm')}
          {')'}
        </span>
      </span>
    );
  };

  const statusFilterOptions = [
    { text: t('status_active'), value: STATUS_ACTIVE },
    { text: t('status_deleted'), value: STATUS_DELETED },
  ];

  const columns: ColumnsType<ScriptItem> = [
    {
      title: 'ID',
      dataIndex: 'id',
      key: 'id',
      width: 80,
    },
    {
      title: t('col_name'),
      key: 'name',
      ellipsis: true,
      render: (_: unknown, record: ScriptItem) => (
        <Link href={`/script-show-page/${record.id}`} target="_blank">
          {record.name}
        </Link>
      ),
    },
    {
      title: t('col_author'),
      key: 'username',
      render: (_: unknown, record: ScriptItem) => (
        <Link href={`/users/${record.user_id}`} target="_blank">
          {record.username}
        </Link>
      ),
    },
    {
      title: t('col_type'),
      dataIndex: 'type',
      key: 'type',
      render: (val: number) => getTypeTag(val),
    },
    {
      title: t('col_visibility'),
      key: 'visibility',
      render: (_: unknown, record: ScriptItem) => getPublicTag(record.public),
    },
    {
      title: t('col_status'),
      dataIndex: 'status',
      key: 'status',
      render: (val: number) => getStatusTag(val),
      filters: statusFilterOptions,
      filterMultiple: false,
      filteredValue: statusFilter === undefined ? null : [statusFilter],
    },
    {
      title: t('col_trending_score'),
      dataIndex: 'trending_score',
      key: 'trending_score',
      width: 150,
      sorter: true,
      sortOrder:
        sortField === 'trending_score'
          ? sortOrder === 'asc'
            ? 'ascend'
            : 'descend'
          : undefined,
      render: (val: number) => formatTrendingScore(val),
    },
    {
      title: t('col_score_multiplier'),
      key: 'score_multiplier',
      width: 180,
      render: (_: unknown, record: ScriptItem) => renderMultiplier(record),
    },
    {
      title: t('col_createtime'),
      dataIndex: 'createtime',
      key: 'createtime',
      render: (val: number) => new Date(val * 1000).toLocaleString(),
    },
    {
      title: t('col_actions'),
      key: 'actions',
      render: (_: unknown, record: ScriptItem) => (
        <Space>
          {record.status === STATUS_ACTIVE ? (
            <Button
              type="link"
              size="small"
              danger
              onClick={() => setDeletingScript(record)}
            >
              {t('action_delete')}
            </Button>
          ) : (
            <Popconfirm
              title={t('restore_confirm')}
              onConfirm={() => handleRestore(record.id)}
            >
              <Button type="link" size="small">
                {t('action_restore')}
              </Button>
            </Popconfirm>
          )}
          <Button
            type="link"
            size="small"
            onClick={() => openVisibilityModal(record)}
          >
            {t('action_visibility')}
          </Button>
          <Button
            type="link"
            size="small"
            onClick={() => openTrendingModal(record)}
          >
            {t('action_trending_score')}
          </Button>
          <Popconfirm
            title={t('ai_review_confirm')}
            onConfirm={() => handleAIReview(record)}
          >
            <Button
              type="link"
              size="small"
              loading={reviewingScriptId === record.id}
            >
              {t('action_ai_review')}
            </Button>
          </Popconfirm>
          <Button
            type="link"
            size="small"
            onClick={() =>
              setMultiplierTarget({
                id: record.id,
                name: record.name,
                multiplier: record.score_multiplier,
                expireAt: record.multiplier_expire_at,
              })
            }
          >
            {t('action_set_multiplier')}
          </Button>
        </Space>
      ),
    },
  ];

  // 与操作列同序：主位取第一个安全操作（普通行「修改可见性」，已删除行「恢复」）
  const cardActions = (record: ScriptItem): AdminCardAction[] => [
    record.status === STATUS_ACTIVE
      ? {
          key: 'delete',
          label: t('action_delete'),
          danger: true,
          onClick: () => setDeletingScript(record),
        }
      : {
          key: 'restore',
          label: t('action_restore'),
          confirm: { title: t('restore_confirm') },
          onClick: () => handleRestore(record.id),
        },
    {
      key: 'visibility',
      label: t('action_visibility'),
      onClick: () => openVisibilityModal(record),
    },
    {
      key: 'trending_score',
      label: t('action_trending_score'),
      onClick: () => openTrendingModal(record),
    },
    {
      key: 'ai_review',
      label: t('action_ai_review'),
      confirm: { title: t('ai_review_confirm') },
      loading: reviewingScriptId === record.id,
      onClick: () => handleAIReview(record),
    },
    {
      key: 'set_multiplier',
      label: t('action_set_multiplier'),
      onClick: () =>
        setMultiplierTarget({
          id: record.id,
          name: record.name,
          multiplier: record.score_multiplier,
          expireAt: record.multiplier_expire_at,
        }),
    },
  ];

  const toCard = (record: ScriptItem): AdminCardSpec => ({
    title: (
      <Link href={`/script-show-page/${record.id}`} target="_blank">
        {record.name}
      </Link>
    ),
    subtitle: [
      `#${record.id}`,
      <Link key="author" href={`/users/${record.user_id}`} target="_blank">
        {record.username}
      </Link>,
    ],
    badges: (
      <>
        {getStatusTag(record.status)}
        {getPublicTag(record.public)}
        {getTypeTag(record.type)}
      </>
    ),
    fields: [
      {
        label: t('col_trending_score'),
        value: formatTrendingScore(record.trending_score),
      },
      { label: t('col_score_multiplier'), value: renderMultiplier(record) },
    ],
    time: record.createtime,
    actions: cardActions(record),
  });

  // 表头的趋势分排序在窄屏改为工具栏下拉框，产生与表头相同的查询
  const sortValue = sortField ? `${sortField}:${sortOrder}` : SORT_DEFAULT;
  const handleSortSelect = (value: string) => {
    if (value === SORT_DEFAULT) {
      setSortField(undefined);
      setSortOrder(undefined);
    } else {
      const [field, order] = value.split(':');
      setSortField(field as ScriptSortField);
      setSortOrder(order as ScriptSortOrder);
    }
    setPage(1);
  };
  const sortFieldLabel = t('col_trending_score');

  return (
    <div>
      <AdminListPage
        title={t('title')}
        total={total}
        refresh={{
          rows: data,
          isRefreshing,
          onRefresh: refreshList,
          error,
        }}
        filters={
          <>
            <Select<ScriptStatusFilter>
              placeholder={t('filter_status')}
              aria-label={t('filter_status')}
              allowClear
              className="!w-full md:!w-[120px]"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={[
                { value: STATUS_ACTIVE, label: t('status_active') },
                { value: STATUS_DELETED, label: t('status_deleted') },
              ]}
            />
            <Select
              value={searchField}
              onChange={setSearchField}
              className="!w-full md:!w-[120px]"
              options={[
                { value: 'name', label: t('search_field_name') },
                { value: 'description', label: t('search_field_description') },
                { value: 'content', label: t('search_field_content') },
              ]}
            />
            <Input
              placeholder={t('search_placeholder')}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onPressEnter={handleSearch}
              className="md:!w-[250px]"
            />
            <Button
              type="primary"
              icon={<SearchOutlined />}
              onClick={handleSearch}
            >
              {t('search_button')}
            </Button>
          </>
        }
      >
        <AdminResponsiveList<ScriptItem>
          table={
            <AdminTable
              columns={columns}
              dataSource={data}
              rowKey="id"
              loading={isLoading || isRefreshing}
              locale={tableLocale}
              onChange={handleTableChange}
              pagination={{
                current: page,
                total,
                pageSize: PAGE_SIZE,
              }}
            />
          }
          rows={data}
          rowKey="id"
          card={toCard}
          isLoading={isLoading}
          isRefreshing={isRefreshing}
          error={error}
          onRetry={refreshList}
          pagination={{
            current: page,
            total,
            pageSize: PAGE_SIZE,
            onChange: setPage,
          }}
          mobileToolbar={
            <Select<string>
              aria-label={tCard('sort')}
              value={sortValue}
              onChange={handleSortSelect}
              className="!w-full"
              options={[
                { value: SORT_DEFAULT, label: tCard('sort_default') },
                {
                  value: 'trending_score:desc',
                  label: tCard('sort_desc', { field: sortFieldLabel }),
                },
                {
                  value: 'trending_score:asc',
                  label: tCard('sort_asc', { field: sortFieldLabel }),
                },
              ]}
            />
          }
        />
      </AdminListPage>

      <Modal
        title={t('visibility_title')}
        open={visibilityModalOpen}
        onOk={handleUpdateVisibility}
        onCancel={() => {
          setVisibilityModalOpen(false);
          setEditingScript(null);
        }}
      >
        <div className="py-4 space-y-4">
          <div>
            <div className="mb-2">{t('field_public')}</div>
            <Select
              value={newPublic}
              onChange={setNewPublic}
              style={{ width: '100%' }}
              options={[
                { value: 1, label: t('public_public') },
                { value: 2, label: t('public_unlisted') },
                { value: 3, label: t('public_private') },
              ]}
            />
          </div>
          <div>
            <div className="mb-2">{t('field_unwell')}</div>
            <Select
              value={newUnwell}
              onChange={setNewUnwell}
              style={{ width: '100%' }}
              options={[
                { value: 1, label: t('unwell_yes') },
                { value: 2, label: t('unwell_no') },
              ]}
            />
          </div>
        </div>
      </Modal>

      <Modal
        title={t('trending_score_title')}
        open={trendingModalOpen}
        onOk={handleUpdateTrendingScore}
        confirmLoading={updatingTrendingScore}
        onCancel={() => {
          setTrendingModalOpen(false);
          setEditingTrendingScript(null);
        }}
      >
        <div className="py-4 space-y-4">
          <Alert type="info" showIcon message={t('trending_score_hint')} />
          <div>
            <div className="mb-2">{t('trending_score_label')}</div>
            <InputNumber
              value={newTrendingScore}
              onChange={(value) =>
                setNewTrendingScore(typeof value === 'number' ? value : null)
              }
              precision={6}
              step={0.1}
              style={{ width: '100%' }}
            />
          </div>
        </div>
      </Modal>

      {deletingScript && (
        <DeleteScriptModal
          open={!!deletingScript}
          scriptId={deletingScript.id}
          scriptName={deletingScript.name}
          authorId={deletingScript.user_id}
          authorName={deletingScript.username}
          onCancel={() => setDeletingScript(null)}
          onSuccess={() => {
            setDeletingScript(null);
            refreshList();
          }}
        />
      )}

      {multiplierTarget && (
        <ScoreMultiplierModal
          open
          scriptId={multiplierTarget.id}
          scriptName={multiplierTarget.name}
          initialMultiplier={multiplierTarget.multiplier}
          initialExpireAt={multiplierTarget.expireAt}
          onClose={() => setMultiplierTarget(null)}
          onSaved={refreshList}
        />
      )}
    </div>
  );
}
