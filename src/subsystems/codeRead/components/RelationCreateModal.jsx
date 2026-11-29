import React, { useEffect, useState } from 'react'
import { Button, Input, Modal, Select, message } from 'antd'
import codeReadApi from '../api'
import { COLLECTIONS, ENTITY_TYPES, GRAPHS } from '../codeReadMeta'

export default function RelationCreateModal({ open, graph, fixedSource, onClose, onCreated }) {
  const [activeGraph, setActiveGraph] = useState(graph || 'cross')
  const [types, setTypes] = useState([])
  const [typeId, setTypeId] = useState()
  const [sourceType, setSourceType] = useState(fixedSource?.type || GRAPHS.find((g) => g.key === graph)?.entityType || 'repository')
  const [targetType, setTargetType] = useState('knowledge')
  const [sourceId, setSourceId] = useState(fixedSource?.id || undefined)
  const [targetId, setTargetId] = useState(undefined)
  const [properties, setProperties] = useState('{}')
  const [candidates, setCandidates] = useState({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setActiveGraph(graph || 'cross')
    setSourceType(fixedSource?.type || GRAPHS.find((g) => g.key === graph)?.entityType || 'repository')
    setSourceId(fixedSource?.id || undefined)
    setTargetId(undefined)
    setTypeId(undefined)
    setProperties('{}')
  }, [open, graph, fixedSource])

  useEffect(() => {
    if (!open) return
    let active = true
    codeReadApi.listRelationTypes(activeGraph).then((data) => {
      if (active) setTypes(data.items || [])
    }).catch((error) => message.error(error.message))
    return () => { active = false }
  }, [open, activeGraph])

  useEffect(() => {
    if (!open || !sourceType || !targetType) return
    let active = true
    Promise.all([sourceType, targetType].map(async (type) => {
      const collection = Object.keys(COLLECTIONS).find(
        (key) => COLLECTIONS[key].entityType === type,
      ) || 'repositories'
      const data = await codeReadApi.list(collection, { limit: 500 })
      return [type, data.items || []]
    })).then((entries) => {
      if (active) setCandidates(Object.fromEntries(entries))
    }).catch(() => {})
    return () => { active = false }
  }, [open, sourceType, targetType])

  const titleOf = (type, item) => {
    const meta = Object.values(COLLECTIONS).find((value) => value.entityType === type)
    const key = meta?.titleField || 'title'
    return `${item[key] || item.title || item.name || '未命名'} #${item.id}`
  }

  const handleOk = async () => {
    if (!typeId || !sourceId || !targetId) {
      message.warning('请选择关系类型、起点与终点')
      return
    }
    let parsed = {}
    try {
      parsed = properties ? JSON.parse(properties) : {}
    } catch {
      message.error('扩展属性必须是合法 JSON')
      return
    }
    setSaving(true)
    try {
      await codeReadApi.createRelation(activeGraph, {
        source_type: sourceType,
        source_id: Number(sourceId),
        target_type: targetType,
        target_id: Number(targetId),
        relation_type_id: Number(typeId),
        properties: parsed,
      })
      message.success('关系已添加')
      onCreated?.()
      onClose?.()
    } catch (error) {
      message.error(error.message)
    } finally {
      setSaving(false)
    }
  }

  const entityOptions = (type) => (candidates[type] || []).map((item) => ({
    value: item.id,
    label: titleOf(type, item),
  }))

  return (
    <Modal
      title='添加关系'
      open={open}
      onCancel={onClose}
      onOk={handleOk}
      confirmLoading={saving}
      okText='保存'
      cancelText='取消'
      width={640}
    >
      <div className='code-read-form'>
        <label className='code-read-form-field'>
          <span>关系图</span>
          <Select
            value={activeGraph}
            onChange={(value) => { setActiveGraph(value); setTypeId(undefined) }}
            options={GRAPHS.map((item) => ({ value: item.key, label: item.label }))}
          />
        </label>
        <label className='code-read-form-field'>
          <span>关系类型</span>
          <Select
            showSearch
            optionFilterProp='label'
            value={typeId}
            onChange={setTypeId}
            options={types.map((item) => ({ value: item.id, label: item.name }))}
          />
        </label>
        <div className='code-read-relation-endpoints'>
          <label className='code-read-form-field'>
            <span>起点类型</span>
            <Select
              value={sourceType}
              disabled={!!fixedSource}
              onChange={setSourceType}
              options={Object.entries(ENTITY_TYPES).map(([value, label]) => ({ value, label }))}
            />
          </label>
          <label className='code-read-form-field'>
            <span>起点（可搜索）</span>
            <Select
              showSearch
              optionFilterProp='label'
              value={sourceId}
              disabled={!!fixedSource}
              onChange={setSourceId}
              options={entityOptions(sourceType)}
            />
          </label>
          <label className='code-read-form-field'>
            <span>终点类型</span>
            <Select value={targetType} onChange={setTargetType}
              options={Object.entries(ENTITY_TYPES).map(([value, label]) => ({ value, label }))} />
          </label>
          <label className='code-read-form-field'>
            <span>终点（可搜索）</span>
            <Select
              showSearch
              optionFilterProp='label'
              value={targetId}
              onChange={setTargetId}
              options={entityOptions(targetType)}
            />
          </label>
        </div>
        <label className='code-read-form-field'>
          <span>扩展属性（JSON）</span>
          <Input.TextArea rows={3} value={properties} onChange={(e) => setProperties(e.target.value)} />
        </label>
      </div>
    </Modal>
  )
}
