import React, { useEffect, useState } from 'react'
import { Button, message } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import codeReadApi from '../api'
import { collectionMeta } from '../codeReadMeta'
import PagedTitleList from './PagedTitleList'
import GenericViewDrawer from './GenericViewDrawer'
import GenericFormDrawer from './GenericFormDrawer'

export default function RelatedItemsPanel({
  collection,
  parentKey,
  parentId,
  title,
  editable = false,
}) {
  const meta = collectionMeta(collection)
  const [items, setItems] = useState([])
  const [viewId, setViewId] = useState(null)
  const [addOpen, setAddOpen] = useState(false)

  const load = () => {
    if (!collection || !parentKey || !parentId) return
    codeReadApi.list(collection, {
      [parentKey]: parentId,
      limit: 500,
      sort: 'created_desc',
    }).then((data) => setItems(data.items || []))
      .catch((error) => message.error(error.message))
  }

  useEffect(load, [collection, parentKey, parentId])

  const remove = async (item) => {
    try {
      await codeReadApi.remove(collection, item.id)
      message.success('已删除')
      load()
    } catch (error) {
      message.error(error.message)
    }
  }

  return (
    <div className='code-read-related-panel'>
      <div className='code-read-relation-panel-head'>
        <h3>{title || meta?.label || '关联列表'}</h3>
        {editable && parentId ? (
          <Button size='small' type='primary' icon={<PlusOutlined />} onClick={() => setAddOpen(true)}>
            新增
          </Button>
        ) : null}
      </div>
      {!parentId ? (
        <div className='code-read-hint'>保存当前对象后可添加关联条目。</div>
      ) : (
        <PagedTitleList
          items={items}
          onItemClick={(item) => setViewId(item.id)}
          onDelete={editable ? remove : undefined}
          deleteTitle='确认删除该条目？'
          emptyText={`暂无${title || meta?.label || '关联条目'}`}
        />
      )}
      <GenericViewDrawer
        collection={collection}
        itemId={viewId}
        open={!!viewId}
        onClose={() => setViewId(null)}
      />
      <GenericFormDrawer
        collection={collection}
        open={addOpen}
        itemId={null}
        defaults={{ [parentKey]: parentId }}
        onClose={() => setAddOpen(false)}
        onSaved={() => { load(); setAddOpen(false) }}
      />
    </div>
  )
}
