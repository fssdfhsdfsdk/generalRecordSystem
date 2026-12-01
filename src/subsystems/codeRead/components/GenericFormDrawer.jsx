import React, { useEffect, useState } from 'react'
import { Button, Drawer, Input, InputNumber, Modal, Select, Space, Switch, message } from 'antd'
import codeReadApi from '../api'
import MarkdownEditor from '../../../components/MarkdownEditor'
import FuzzyTagSelect from '../../../components/FuzzyTagSelect'
import { collectionMeta } from '../codeReadMeta'
import RelationPanel from './RelationPanel'
import RelatedItemsPanel from './RelatedItemsPanel'

function toForm(item, meta) {
  const form = {}
  ;(meta?.fields || []).forEach((field) => {
    const value = item?.[field.key]
    if (field.type === 'json') {
      form[field.key] = value === undefined || value === null || value === ''
        ? '[]'
        : typeof value === 'string' ? value : JSON.stringify(value, null, 2)
    } else if (field.type === 'tags' || field.type === 'vocabMulti') {
      form[field.key] = Array.isArray(value) ? value : []
    } else {
      form[field.key] = value ?? ''
    }
  })
  return form
}

export default function GenericFormDrawer({ collection, open, itemId, onClose, onSaved, defaults = {} }) {
  const meta = collectionMeta(collection)
  const [form, setForm] = useState({})
  const [saving, setSaving] = useState(false)
  const [options, setOptions] = useState({})
  const [tags, setTags] = useState([])
  const [activeId, setActiveId] = useState(itemId)

  useEffect(() => {
    if (!open || !meta) return
    let active = true
    setActiveId(itemId)
    const load = async () => {
      const item = itemId ? await codeReadApi.get(collection, itemId) : null
      if (!active) return
      setForm(toForm(item || defaults, meta))
      const needVocab = [...new Set(meta.fields.filter((f) => f.vocab).map((f) => f.vocab))]
      const needSources = [...new Set(meta.fields.filter((f) => f.source).map((f) => f.source))]
      const entries = await Promise.all([
        ...needVocab.map(async (kind) => [kind, (await codeReadApi.listVocab(kind)).items || []]),
        ...needSources.map(async (source) => [source, (await codeReadApi.list(source, { limit: 500 })).items || []]),
        codeReadApi.listTags({ sort: 'name' }).then((data) => ['__tags', data.items || []]),
      ])
      if (!active) return
      setOptions(Object.fromEntries(entries.filter(([key]) => key !== '__tags')))
      setTags((entries.find(([key]) => key === '__tags') || [])[1] || [])
    }
    load().catch((error) => message.error(error.message))
    return () => { active = false }
  }, [open, itemId, collection, meta])

  const setValue = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))

  const renderField = (field) => {
    const value = form[field.key]
    const onChange = (next) => setValue(field.key, next)
    if (field.type === 'markdown') {
      return <MarkdownEditor value={value} onChange={onChange} />
    }
    if (field.type === 'bool') {
      return <Switch checked={!!value} onChange={onChange} />
    }
    if (field.type === 'number') {
      return (
        <InputNumber
          style={{ width: '100%' }}
          min={0}
          value={value === '' ? undefined : Number(value) || 0}
          onChange={(next) => onChange(next ?? 0)}
        />
      )
    }
    if (field.type === 'json') {
      return (
        <Input.TextArea
          rows={3}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder='JSON 数组或对象，例如 ["top_down", "bottom_up"]'
        />
      )
    }
    if (field.type === 'tags') {
      return (
        <FuzzyTagSelect
          value={Array.isArray(value) ? value : []}
          onChange={onChange}
          options={tags.map((tag) => tag.name)}
          maxOptions={10}
        />
      )
    }
    if (field.type === 'vocab' || field.type === 'vocabMulti') {
      const list = options[field.vocab] || []
      const mapped = list.map((item) => ({ value: item.id, label: item.name }))
      return (
        <Select
          allowClear
          mode={field.type === 'vocabMulti' ? 'multiple' : undefined}
          value={field.type === 'vocabMulti' ? (Array.isArray(value) ? value : []) : (value || undefined)}
          onChange={(next) => onChange(field.type === 'vocabMulti' ? next || [] : next ?? '')}
          options={mapped}
          placeholder={`选择${field.label}`}
        />
      )
    }
    if (field.type === 'source') {
      const list = options[field.source] || []
      const titleKey = field.source === 'repositories' ? 'name' :
        field.source === 'nodes' ? 'name' :
        field.source === 'hypotheses' ? 'statement_md' : 'title'
      return (
        <Select
          allowClear
          showSearch
          optionFilterProp='label'
          value={value || undefined}
          onChange={(next) => onChange(next ?? '')}
          options={list.map((item) => ({
            value: item.id,
            label: `${item[titleKey] || item.name || item.title || '未命名'} #${item.id}`,
          }))}
          placeholder={`选择${field.label}`}
        />
      )
    }
    if (field.type === 'select') {
      return (
        <Select
          allowClear
          value={value || undefined}
          onChange={(next) => onChange(next ?? '')}
          options={field.options || []}
          placeholder={`选择${field.label}`}
        />
      )
    }
    return (
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={field.required ? '必填' : ''}
      />
    )
  }

  const handleSave = async () => {
    if (!meta) return
    const missing = meta.fields.find((field) => field.required && !String(form[field.key] ?? '').trim())
    if (missing) {
      Modal.warning({ title: '请补全必填项', content: `「${missing.label}」不能为空` })
      return
    }
    const payload = {}
    try {
      meta.fields.forEach((field) => {
        let value = form[field.key]
        if (field.type === 'json') {
          value = value ? JSON.parse(value) : []
        } else if (field.type === 'number') {
          value = value === '' || value === null ? undefined : Number(value)
        } else if (field.type === 'source') {
          value = value === '' ? undefined : Number(value)
        } else if (field.type === 'vocab') {
          value = value === '' ? undefined : Number(value)
        } else if (field.type === 'tags' || field.type === 'vocabMulti') {
          value = Array.isArray(value) ? value : []
        }
        if (value !== undefined) payload[field.key] = value
      })
    } catch (error) {
      message.error(error.message || '输入格式不正确')
      return
    }
    setSaving(true)
    try {
      let saved = null
      if (activeId) {
        saved = await codeReadApi.update(collection, activeId, payload)
      } else {
        saved = await codeReadApi.create(collection, payload)
      }
      message.success(activeId ? '已保存' : '已创建，可继续在下方添加关系')
      onSaved?.()
      if (!activeId && saved?.id) {
        setActiveId(saved.id)
      } else {
        onClose?.()
      }
    } catch (error) {
      if (error.message?.includes('JSON')) message.error(error.message)
      else message.error(error.message)
    } finally {
      setSaving(false)
    }
  }

  const sections = [...new Set((meta?.fields || []).map((field) => field.section || '核心内容'))]

  return (
    <Drawer
      title={`${activeId ? '编辑' : '新建'}${meta?.label || ''}`}
      open={open}
      onClose={onClose}
      width={720}
      rootClassName='code-read-drawer-root'
      extra={
        <Space>
          <Button onClick={onClose}>取消</Button>
          <Button type='primary' loading={saving} onClick={handleSave}>保存</Button>
        </Space>
      }
    >
      <div className='code-read-form'>
        {sections.map((section) => (
          <section key={section} className='code-read-form-section'>
            <h3>{section}</h3>
            {(meta?.fields || []).filter((field) => (field.section || '核心内容') === section).map((field) => (
              <label key={field.key} className='code-read-form-field'>
                <span>{field.label}</span>
                {renderField(field)}
              </label>
            ))}
          </section>
        ))}
        <section className='code-read-form-section'>
          <RelationPanel
            entityType={meta?.entityType}
            entityId={activeId}
            editable
          />
        </section>
        {(meta?.childPanels || []).map((panel) => (
          <section key={panel.collection} className='code-read-form-section'>
            <RelatedItemsPanel
              collection={panel.collection}
              parentKey={panel.parentKey}
              parentId={activeId}
              title={panel.label}
              editable
            />
          </section>
        ))}
      </div>
    </Drawer>
  )
}
