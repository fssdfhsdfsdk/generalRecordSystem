import React, { useEffect, useState } from 'react'
import { Button, Empty, Table, Tag, message } from 'antd'
import PageHeader from '../../../components/PageHeader'
import TitleText from '../../../components/TitleText'
import codeReadApi from '../api'
import { ENTITY_TYPES, COLLECTIONS } from '../codeReadMeta'
import { navigate } from '../../../router'

export default function ReviewListPage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setLoading(true)
    codeReadApi.reviewList()
      .then((data) => setItems(data.items || []))
      .catch((error) => message.error(error.message))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className='code-read-page'>
      <PageHeader eyebrow='沉淀与检索' title='复习清单'
        description='久未更新、掌握度低于 3 或仍有待解答问题的条目会进入清单。' />
      {!items.length && !loading ? <Empty description='暂无需要复习的内容' /> : null}
      <Table rowKey={(record) => `${record.entity_type}-${record.id}`} loading={loading} dataSource={items}
        pagination={{ pageSize: 10, showSizeChanger: true, pageSizeOptions: [10, 20, 50] }}
        columns={[
          { title: '类型', dataIndex: 'entity_type', width: 120, render: (value) => <Tag>{ENTITY_TYPES[value] || value}</Tag> },
          { title: '标题', dataIndex: 'title', render: (value, record) => <TitleText text={value || `条目 ${record.id}`} /> },
          { title: '原因', dataIndex: 'reason' },
          { title: '最近更新', dataIndex: 'updated_at' },
          { title: '操作', key: 'actions', width: 100, render: (_, record) => {
            const collection = Object.keys(COLLECTIONS).find(
              (key) => COLLECTIONS[key].entityType === record.entity_type,
            )
            if (!collection) return null
            return <Button size='small' onClick={() => navigate(`/code-read/${collection}`)}>前往</Button>
          } },
        ]} />
    </div>
  )
}
