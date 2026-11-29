import React, { useEffect, useState } from 'react'
import { Button, Drawer, Popconfirm, Space, Tag, message } from 'antd'
import codeReadApi from '../api'
import { ENTITY_TYPES, GRAPHS } from '../codeReadMeta'
import RelationCreateModal from './RelationCreateModal'
import PagedTitleList from './PagedTitleList'

export default function RelationGroups({ entityType, entityId, open, onClose }) {
  const [groups, setGroups] = useState([])
  const [modalOpen, setModalOpen] = useState(false)
  const [detail, setDetail] = useState(null)

  const load = () => {
    if (!open || !entityId) return
    codeReadApi.entityRelations(entityType, entityId)
      .then((data) => setGroups(data.groups || []))
      .catch((error) => message.error(error.message))
  }

  useEffect(load, [open, entityType, entityId])

  const remove = async (edgeId) => {
    try {
      await codeReadApi.removeRelation(detail?.graph_code || 'cross', edgeId)
      message.success('关系已删除')
      load()
    } catch (error) {
      message.error(error.message)
    }
  }

  const graphOf = (group) => group.code

  return (
    <>
      <Drawer
        title='关系视图'
        open={open}
        onClose={onClose}
        width={640}
        rootClassName='code-read-drawer-root'
        extra={<Button type='primary' onClick={() => setModalOpen(true)}>添加关系</Button>}
      >
        {groups.length === 0 ? <div className='code-read-hint'>暂无关系，点击右上角添加。</div> : null}
        {groups.map((group) => (
          <section key={group.relation_type_id} className='code-read-relation-group'>
            <h3>
              {group.name}
              <Tag color={group.direction === 'out' ? 'blue' : 'geekblue'}>
                {group.direction === 'out' ? group.forward_label : group.reverse_label}
              </Tag>
            </h3>
            <PagedTitleList
              items={group.items}
              onItemClick={(item) => setDetail({ ...item, code: group.code })}
            />
          </section>
        ))}
      </Drawer>
      <RelationCreateModal
        open={modalOpen}
        graph='cross'
        fixedSource={{ type: entityType, id: entityId }}
        onClose={() => setModalOpen(false)}
        onCreated={load}
      />
      <Drawer
        title={detail?.other_title || '关系详情'}
        open={!!detail}
        onClose={() => setDetail(null)}
        width={520}
        rootClassName='code-read-drawer-root'
        extra={
          detail ? (
            <Popconfirm title='确认删除该关系？' onConfirm={() => { remove(detail.id); setDetail(null) }}>
              <Button danger size='small'>删除</Button>
            </Popconfirm>
          ) : null
        }
      >
        {detail ? (
          <div className='code-read-detail-section'>
            <p>关系类型：{detail.code}</p>
            <p>另一端：{ENTITY_TYPES[detail.other_type] || detail.other_type} · {detail.other_title}</p>
            <pre>{JSON.stringify(detail.properties || {}, null, 2)}</pre>
          </div>
        ) : null}
      </Drawer>
    </>
  )
}
