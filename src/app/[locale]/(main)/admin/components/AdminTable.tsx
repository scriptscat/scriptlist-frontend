'use client';

import { Table } from 'antd';
import type { TableProps } from 'antd';
import { ADMIN_PAGE_SIZE } from '@/lib/api/hooks/admin';

/**
 * 后台列表的统一表格基座。
 *
 * 各页原来自己写 `<Table …>`，于是密度（默认行高 / small）、宽表处理（只有广告页加了
 * scroll）、每页条数（10 / 20 / 变量）三处各不相同。这里把三件套收成默认值：
 * - 紧凑行高，一屏能多看到 3–4 行；
 * - 列宽按内容撑开、超出容器横向滚动，宽表不再把列压成折行；
 * - 固定 20 条/页，不提供「每页条数」下拉（后台没有按页大小调整的场景，少一个误设旋钮）。
 *
 * 另外：仓库里操作列统一用 `key: 'actions'`。开了横向滚动后，操作列会被推到
 * 视野外，用户要横向拖才能点到按钮 —— 所以最后一列是 `actions` 时自动固定在最右。
 *
 * 页面仍可显式覆盖任一默认值（例如不传 pagination 表示自己控制分页器）。
 */
export function AdminTable<T extends object>({
  pagination,
  scroll,
  size = 'small',
  columns,
  ...rest
}: TableProps<T>) {
  // 操作列固定在右侧：宽表横向滚动时，编辑/删除这类主操作不会被推出视野
  const mergedColumns = columns?.map((column, index) =>
    index === columns.length - 1 && 'key' in column && column.key === 'actions'
      ? { ...column, fixed: 'right' as const }
      : column,
  );

  const mergedPagination =
    pagination === false
      ? (false as const)
      : {
          pageSize: ADMIN_PAGE_SIZE,
          showSizeChanger: false,
          ...pagination,
        };

  return (
    <Table<T>
      size={size}
      scroll={scroll ?? { x: 'max-content' }}
      pagination={mergedPagination}
      columns={mergedColumns}
      {...rest}
    />
  );
}
