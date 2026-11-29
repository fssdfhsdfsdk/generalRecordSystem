import React, { useState } from 'react'
import { Button, Empty, Pagination } from 'antd'
import TitleText from '../../../components/TitleText'

export default function PagedTitleList({ items = [], onItemClick, emptyText = '暂无内容' }) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  if (!items.length) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />
  const current = items.slice((page - 1) * pageSize, page * pageSize)
  return (
    <div className='code-read-paged-list'>
      {current.map((item) => (
        <Button
          key={`${item.id}-${item.title || item.name || item.other_title}`}
          type='text'
          className='code-read-paged-item'
          onClick={() => onItemClick?.(item)}
        >
          <TitleText text={item.title || item.name || item.other_title || `条目 ${item.id}`} />
        </Button>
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
