'use client';

import { Card, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import { Link } from '@/i18n/routing';
import { useTranslations } from 'next-intl';
import type { AuditLogItem } from '@/lib/api/services/auditLog';
import { useAuditLogList } from '@/lib/api/hooks/auditLog';
import { useResource } from '@/lib/api/hooks/useResource';
import { useSemDateTime } from '@/lib/utils/semdate';
import { AdminRefreshControl } from '../../admin/components/AdminRefreshControl';
import { AdminTable } from '../../admin/components/AdminTable';

const { Title, Text } = Typography;
const PAGE_SIZE = 20;

interface AuditLogListProps {
  initialPage: number;
  initialList: AuditLogItem[];
  initialTotal: number;
}

export default function AuditLogList({
  initialPage,
  initialList,
  initialTotal,
}: AuditLogListProps) {
  const t = useTranslations('admin.audit_logs');
  const semDateTime = useSemDateTime();

  const [currentPage, setCurrentPage] = useState(initialPage);
  // 首屏沿用 SSR 数据（key 传 null，不发客户端请求）；用户点刷新时才把 key
  // 变成真实 key 触发重取，这样既有刷新入口，也不白白多一次首屏请求。
  const [refreshTicket, setRefreshTicket] = useState(0);

  const paramsChanged = currentPage !== initialPage;
  const needsFetch = paramsChanged || refreshTicket > 0;
  const swrParams = needsFetch
    ? {
        page: currentPage,
        size: PAGE_SIZE,
      }
    : null;

  const swr = useAuditLogList(swrParams);
  const { data, isInitialLoading, isRefreshing, error } = useResource(swr, {
    hasInitialData: !needsFetch,
  });
  // 刷新控件直接接 hook 的 mutate；isValidating 才是「旧数据还在、请求在飞」。
  const { mutate, isValidating } = swr;

  const handleRefresh = () => {
    if (swrParams) {
      void mutate();
      return;
    }
    setRefreshTicket((ticket) => ticket + 1);
  };

  // 旧代码在加载期间把 total 兜底成 0，分页器当场塌成一页、表格闪出「暂无数据」
  // 插画，用户直接丢失自己所在的位置。改成始终兜底到上一份成功的数据：
  // 翻页期间 key 在飞时 SWR 的全局 `keepPreviousData` 让旧数据留在原地；
  // 首屏（key 刚发出去、data 还没到）兜底值正好是 SSR 传进来的 initialList/initialTotal。
  const displayList = data?.list ?? initialList;
  const displayTotal = data?.total ?? initialTotal;
  const loading = isInitialLoading || isRefreshing;

  const columns: ColumnsType<AuditLogItem> = [
    {
      title: t('table.time'),
      dataIndex: 'createtime',
      key: 'createtime',
      width: 180,
      render: (val: number) => semDateTime(val),
    },
    {
      title: t('table.operator'),
      dataIndex: 'username',
      key: 'username',
      width: 150,
      render: (username: string, record) => (
        <Link href={`/users/${record.user_id}`}>{username}</Link>
      ),
    },
    {
      title: t('table.target'),
      key: 'target',
      width: 250,
      render: (_, record) => (
        <Link href={`/script-show-page/${record.target_id}`}>
          {record.target_name || `#${record.target_id}`}
        </Link>
      ),
    },
    {
      title: t('table.reason'),
      dataIndex: 'reason',
      key: 'reason',
      ellipsis: true,
      render: (reason: string) => reason || '-',
    },
  ];

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.history.replaceState(null, '', `?page=${page}`);
  };

  return (
    <div className="max-w-6xl mx-auto py-6 px-4">
      <Card className="shadow-sm">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-2">
          <div>
            <Title level={3} className="!mb-1">
              {t('title')}
            </Title>
            <Text type="secondary">{t('description')}</Text>
          </div>
          <AdminRefreshControl
            rows={displayList}
            isRefreshing={isValidating}
            onRefresh={handleRefresh}
            error={error}
          />
        </div>

        <AdminTable
          columns={columns}
          dataSource={displayList}
          rowKey="id"
          loading={loading}
          pagination={{
            current: currentPage,
            pageSize: PAGE_SIZE,
            total: displayTotal,
            onChange: handlePageChange,
            showSizeChanger: false,
          }}
        />
      </Card>
    </div>
  );
}
