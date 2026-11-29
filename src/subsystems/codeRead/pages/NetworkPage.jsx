import React, { useEffect, useState } from 'react'
import { Button, Input, Select, Table, Tag, message } from 'antd'
import PageHeader from '../../../components/PageHeader'
import TitleText from '../../../components/TitleText'
import codeReadApi from '../api'
import { ENTITY_TYPES, GRAPHS } from '../codeReadMeta'
import RelationCreateModal from '../components/RelationCreateModal'

export default function NetworkPage() {
  const [graph, setGraph] = useState('')
  const [entityType, setEntityType] = useState('')
  const [entityId, setEntityId] = useState('')
  const [relationTypeId, setRelationTypeId] = useState(undefined)
  const [q, setQ] = useState('')
  const [items, setItems] = useState([])
  const [types, setTypes] = useState([])
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)

  useEffect(() => {
    codeReadApi.listRelationTypes('cross').then((data) => setTypes(data.items || [])).catch(() => {})
  }, [modalOpen])

  useEffect(() => {
    let active = true
    setLoading(true)
    codeReadApi.network({ graph, entity_type: entityType, entity_id: entityId, relation_type_id: relationTypeId, q })
      .then((data) => { if (active) setItems(data.items || []) })
      .catch((error) => message.error(error.message))
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [graph, entityType, entityId, relationTypeId, q, modalOpen])

  return (
    <div className='code-read-page'>
      <PageHeader eyebrow='关系与配置' title='网络关系总览'
        description='按实体类型对、关系类型与关键词检索整个多对多网络。'
        extra={<Button type='primary' onClick={() => setModalOpen(true)}>添加关系</Button>} />
      <div className='code-read-filters'>
        <Select allowClear placeholder='关系图' value={graph || undefined} onChange={(v) => { setGraph(v || ''); setRelationTypeId(undefined) }}
          options={[{ value: '', label: '全部关系图' }, ...GRAPHS.map((g) => ({ value: g.key, label: g.label }))]} />
        <Select allowClear placeholder='实体类型' value={entityType || undefined} onChange={(v) => setEntityType(v || '')}
          options={Object.entries(ENTITY_TYPES).map(([value, label]) => ({ value, label }))} />
        <Input placeholder='实体 ID' value={entityId} onChange={(e) => setEntityId(e.target.value)} />
        <Select allowClear showSearch optionFilterProp='label' placeholder='关系类型' value={relationTypeId} onChange={setRelationTypeId}
          options={types.map((item) => ({ value: item.id, label: item.name }))} />
        <Input.Search allowClear placeholder='起点 / 终点 / 关系名称' value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <Table rowKey='id' loading={loading} dataSource={items} pagination={{ pageSize: 10, showSizeChanger: true, pageSizeOptions: [10, 20, 50] }}
        scroll={{ x: 1000 }}
        columns={[
          { title: '关系图', dataIndex: 'graph_code', width: 100 },
          { title: '起点', key: 'source', render: (_, r) => (
            <span><Tag>{ENTITY_TYPES[r.source_type] || r.source_type}</Tag><TitleText text={r.source_title || String(r.source_id)} /></span>
          ) },
          { title: '关系', dataIndex: 'name' },
          { title: '终点', key: 'target', render: (_, r) => (
            <span><Tag color='blue'>{ENTITY_TYPES[r.target_type] || r.target_type}</Tag><TitleText text={r.target_title || String(r.target_id)} /></span>
          ) },
          { title: '扩展属性', key: 'properties', render: (_, r) => <TitleText text={JSON.stringify(r.properties || {})} maxChars={60} /> },
        ]} />
      <RelationCreateModal open={modalOpen} graph={graph || 'cross'} onClose={() => setModalOpen(false)} onCreated={() => setModalOpen(false)} />
    </div>
  )
}
