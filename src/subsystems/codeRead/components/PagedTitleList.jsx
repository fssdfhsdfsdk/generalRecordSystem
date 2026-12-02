import React, { useState } from 'react'
import { Button, Empty, Pagination, Popconfirm, Tooltip } from 'antd'
import { DeleteOutlined, EditOutlined } from '@ant-design/icons'
import TitleText from '../../../components/TitleText'
import { formatShortDate } from '../../../utils'

export default function PagedTitleList({ items = [], onItemClick, onEdit, onDelete, deleteTitle = '确认删除？', emptyText = '暂无内容' }) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  if (!items.length) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />
  const current = items.slice((page - 1) * pageSize, page * pageSize)
  return (
    <div className='code-read-paged-list'>
      {current.map((item) => (
        <div
          key={`${item.id}-${item.other_title || item.title || item.name}`}
          className='code-read-paged-row'
        >
          <div className='code-read-paged-item-body'>
            <Button
              type='text'
              className='code-read-paged-item'
              disabled={!onItemClick}
              onClick={() => onItemClick?.(item)}
            >
              <TitleText text={item.other_title || item.title || item.name || `条目 ${item.id}`} />
            </Button>
            {item.updated_at || item.created_at ? (
              <span className='code-read-paged-time'>
                {formatShortDate(item.updated_at || item.created_at)}
              </span>
            ) : null}
          </div>
          <div className='code-read-paged-actions'>
            {onEdit ? (
              <Tooltip title='编辑'>
                <Button
                  type='text'
                  size='small'
                  icon={<EditOutlined />}
                  aria-label='编辑条目'
                  onClick={(event) => { event.stopPropagation(); onEdit(item) }}
                />
              </Tooltip>
            ) : null}
            {onDelete ? (
              <Popconfirm title={deleteTitle} onConfirm={() => onDelete(item)}>
                <Button
                  type='text'
                  size='small'
                  danger
                  icon={<DeleteOutlined />}
                  aria-label='删除条目'
                  onClick={(event) => event.stopPropagation()}
                />
              </Popconfirm>
            ) : null}
          </div>
        </div>
      ))}
      <Pagination
        size='small'
        current={page}
        pageSize={pageSize}
        total={items.length}
        showSizeChanger
        pageSizeOptions={[5, 10, 20, 50]}
        onChange={(next, size) => {
          if (size !== pageSize) {
            setPageSize(size)
            setPage(1)
          } else {
            setPage(next)
          }
        }}
      />
    </div>
  )
}
