import React, { useEffect, useState } from 'react'
import { Button, Tag, message } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import codeReadApi from '../api'
import PagedTitleList from './PagedTitleList'
import RelationCreateModal from './RelationCreateModal'
import { ENTITY_TYPES } from '../codeReadMeta'

export default function RelationPanel({
  entityType,
  entityId,
  editable = false,
  onOpenEntity,
  onChanged,
}) {
  const [groups, setGroups] = useState([])
  const [modalOpen, setModalOpen] = useState(false)

  const load = () => {
    if (!entityType || !entityId) return
    codeReadApi.entityRelations(entityType, entityId)
      .then((data) => setGroups(data.groups || []))
      .catch((error) => message.error(error.message))
  }

  useEffect(load, [entityType, entityId])

  const remove = async (edge) => {
    try {
      await codeReadApi.removeRelation(edge.graph_code || 'cross', edge.id)
      message.success('关系已删除')
      load()
      onChanged?.()
    } catch (error) {
      message.error(error.message)
    }
  }

  if (!entityId) {
    return (
      <div className='code-read-relation-panel'>
        <h3>关系</h3>
        <div className='code-read-hint'>保存当前对象后即可在此添加关系。</div>
      </div>
    )
  }

  return (
    <div className='code-read-relation-panel'>
      <div className='code-read-relation-panel-head'>
        <h3>关系</h3>
        <Button size='small' type='primary' icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
          添加关系
        </Button>
      </div>
      {groups.length === 0 ? (
        <div className='code-read-hint'>暂无关系，点击“添加关系”建立第一条。</div>
      ) : null}
      {groups.map((group) => (
        <section key={group.relation_type_id} className='code-read-relation-group'>
          <h4>
            {group.name}
            <Tag color={group.direction === 'out' ? 'blue' : 'geekblue'}>
              {group.direction === 'out'
                ? (group.forward_label || '正向')
                : (group.reverse_label || '反向')}
            </Tag>
          </h4>
          <PagedTitleList
            items={group.items}
            onItemClick={onOpenEntity
              ? (item) => onOpenEntity(item.other_type, item.other_id)
              : undefined}
            onDelete={editable ? remove : undefined}
            deleteTitle='确认删除该关系？'
            emptyText='该类型下暂无关系'
          />
          <div className='code-read-relation-meta'>
            另一端类型：{ENTITY_TYPES[group.items[0]?.other_type] || group.items[0]?.other_type || '-'}
          </div>
        </section>
      ))}
      <RelationCreateModal
        open={modalOpen}
        graph='cross'
        fixedSource={{ type: entityType, id: entityId }}
        onClose={() => setModalOpen(false)}
        onCreated={() => { load(); onChanged?.() }}
      />
    </div>
  )
}
