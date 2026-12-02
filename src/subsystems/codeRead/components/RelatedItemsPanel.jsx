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
  const [form, setForm] = useState({ open: false, id: null, defaults: {} })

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

  const openAdd = () => setForm({ open: true, id: null, defaults: { [parentKey]: parentId } })
  const openEdit = (id) => setForm({ open: true, id, defaults: {} })
  const closeForm = () => setForm((prev) => ({ ...prev, open: false }))

  return (
    <div className='code-read-related-panel'>
      <div className='code-read-relation-panel-head'>
        <h3>{title || meta?.label || '关联列表'}</h3>
        {editable && parentId ? (
          <Button size='small' type='primary' icon={<PlusOutlined />} onClick={openAdd}>
            新增
          </Button>
        ) : null}
      </div>
      {!parentId ? (
        <div className='code-read-hint'>保存当前对象后可添加关联条目。</div>
      ) : (
        <PagedTitleList
          items={items}
          onItemClick={(item) => {
            if (editable) openEdit(item.id)
            else setViewId(item.id)
          }}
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
        onEdit={editable && viewId ? () => { openEdit(viewId); setViewId(null) } : undefined}
      />
      <GenericFormDrawer
        collection={collection}
        open={form.open}
        itemId={form.id}
        defaults={form.defaults}
        onClose={closeForm}
        onSaved={() => { load(); closeForm() }}
      />
    </div>
  )
}
