import React, { useEffect, useState } from 'react'
import { Button, Form, Input, Modal, Popconfirm, Select, Space, Switch, Table, Tag, message } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import PageHeader from '../../../components/PageHeader'
import TitleText from '../../../components/TitleText'
import codeReadApi from '../api'
import { ENTITY_TYPES, GRAPHS, graphMeta } from '../codeReadMeta'
import RelationCreateModal from '../components/RelationCreateModal'

function RelationTypeModal({ open, graph, value, onClose, onSaved }) {
  const [form] = Form.useForm()
  useEffect(() => {
    if (!open) return
    form.setFieldsValue(value ? {
      ...value,
      allowed_source_types: (value.allowed_source_types || []).join(', '),
      allowed_target_types: (value.allowed_target_types || []).join(', '),
    } : {
      code: '', name: '', description: '', forward_label: '', reverse_label: '',
      is_directed: true, allow_cycle: true,
      allowed_source_types: '', allowed_target_types: '',
    })
  }, [open, value, form])
  const ok = async () => {
    const values = await form.validateFields()
    const parseTypes = (text) => String(text || '').split(/[\s,，]+/).filter(Boolean)
    const payload = {
      ...values,
      allowed_source_types: parseTypes(values.allowed_source_types),
      allowed_target_types: parseTypes(values.allowed_target_types),
      visual_config: value?.visual_config || {},
    }
    try {
      if (value) await codeReadApi.updateRelationType(graph, value.id, payload)
      else await codeReadApi.createRelationType(graph, payload)
      message.success('已保存')
      onSaved?.()
      onClose?.()
    } catch (error) {
      message.error(error.message)
    }
  }
  return (
    <Modal title={value ? '编辑关系类型' : '新增关系类型'} open={open} onCancel={onClose} onOk={ok} width={620}>
      <Form form={form} layout='vertical'>
        <Form.Item name='code' label='标识' rules={[{ required: true, message: '请输入标识' }]}><Input /></Form.Item>
        <Form.Item name='name' label='名称' rules={[{ required: true, message: '请输入名称' }]}><Input /></Form.Item>
        <Form.Item name='description' label='描述'><Input.TextArea rows={2} /></Form.Item>
        <Form.Item name='forward_label' label='正向文案'><Input /></Form.Item>
        <Form.Item name='reverse_label' label='反向文案'><Input /></Form.Item>
        {graph === 'cross' ? (
          <>
            <Form.Item name='allowed_source_types' label='允许的起点类型（逗号分隔，留空表示任意）'><Input /></Form.Item>
            <Form.Item name='allowed_target_types' label='允许的终点类型（逗号分隔，留空表示任意）'><Input /></Form.Item>
          </>
        ) : null}
        <Form.Item name='is_directed' label='有向' valuePropName='checked'><Switch /></Form.Item>
        <Form.Item name='allow_cycle' label='允许成环' valuePropName='checked'><Switch /></Form.Item>
      </Form>
    </Modal>
  )
}

export default function RelationsPage({ graph }) {
  const [types, setTypes] = useState([])
  const [edges, setEdges] = useState([])
  const [typeModal, setTypeModal] = useState(null)
  const [typeEditing, setTypeEditing] = useState(null)
  const [relationModal, setRelationModal] = useState(false)
  const [loading, setLoading] = useState(false)

  const load = () => {
    setLoading(true)
    Promise.all([
      codeReadApi.listRelationTypes(graph),
      codeReadApi.listRelations(graph, { limit: 500 }),
    ]).then(([typeData, edgeData]) => {
      setTypes(typeData.items || [])
      setEdges(edgeData.items || [])
    }).catch((error) => message.error(error.message))
      .finally(() => setLoading(false))
  }

  useEffect(load, [graph])

  const removeType = async (id) => {
    try {
      await codeReadApi.removeRelationType(graph, id)
      message.success('已删除')
      load()
    } catch (error) { message.error(error.message) }
  }
  const removeEdge = async (id) => {
    try {
      await codeReadApi.removeRelation(graph, id)
      message.success('已删除')
      load()
    } catch (error) { message.error(error.message) }
  }

  const meta = graphMeta(graph)

  return (
    <div className='code-read-page'>
      <PageHeader eyebrow='关系与配置' title={meta.label}
        description={graph === 'cross' ? '任意实体对之间的多对多网络关系。' : '同类型实体之间的多对多关系。'}
        extra={<Button type='primary' icon={<PlusOutlined />} onClick={() => setRelationModal(true)}>添加关系</Button>} />
      <section className='code-read-section'>
        <h2>关系类型定义
          <Button size='small' style={{ marginLeft: 12 }} onClick={() => { setTypeEditing(null); setTypeModal(true) }}>新增类型</Button>
        </h2>
        <Table rowKey='id' size='small' loading={loading} dataSource={types} pagination={false}
          scroll={{ x: 900 }}
          columns={[
            { title: '标识', dataIndex: 'code' },
            { title: '名称', dataIndex: 'name' },
            { title: '有向', dataIndex: 'is_directed', render: (v) => v ? '是' : '否' },
            { title: '允许成环', dataIndex: 'allow_cycle', render: (v) => v ? '是' : '否' },
            { title: '正向 / 反向', key: 'labels', render: (_, r) => `${r.forward_label || '-'} / ${r.reverse_label || '-'}` },
            { title: '起点 → 终点', key: 'types', render: (_, r) => graph === 'cross'
              ? `${(r.allowed_source_types || []).join('|') || '任意'} → ${(r.allowed_target_types || []).join('|') || '任意'}` : '固定类型' },
            { title: '内置', dataIndex: 'is_system', render: (v) => v ? <Tag color='gold'>系统</Tag> : '自定义' },
            { title: '操作', key: 'actions', render: (_, record) => (
              <Space size='small'>
                <Button size='small' onClick={() => { setTypeEditing(record); setTypeModal(true) }}>编辑</Button>
                {record.is_system ? null : (
                  <Popconfirm title='确认删除关系类型？' onConfirm={() => removeType(record.id)}>
                    <Button size='small' danger>删除</Button>
                  </Popconfirm>
                )}
              </Space>
            ) },
          ]} />
      </section>
      <section className='code-read-section'>
        <h2>关系边</h2>
        <Table rowKey='id' size='small' loading={loading} dataSource={edges} pagination={{ pageSize: 10, showSizeChanger: true, pageSizeOptions: [10, 20, 50] }}
          scroll={{ x: 1000 }}
          columns={[
            { title: 'ID', dataIndex: 'id', width: 70 },
            { title: '起点', key: 'source', render: (_, r) => `${ENTITY_TYPES[r.source_type] || r.source_type}：${r.source_title || r.source_id}` },
            { title: '关系', dataIndex: 'name' },
            { title: '终点', key: 'target', render: (_, r) => `${ENTITY_TYPES[r.target_type] || r.target_type}：${r.target_title || r.target_id}` },
            { title: '扩展属性', key: 'props', render: (_, r) => <TitleText text={JSON.stringify(r.properties || {})} maxChars={60} /> },
            { title: '操作', key: 'actions', width: 90, render: (_, r) => (
              <Popconfirm title='确认删除关系？' onConfirm={() => removeEdge(r.id)}>
                <Button size='small' danger>删除</Button>
              </Popconfirm>
            ) },
          ]} />
      </section>
      <RelationTypeModal open={!!typeModal} graph={graph} value={typeEditing} onClose={() => setTypeModal(null)} onSaved={load} />
      <RelationCreateModal open={relationModal} graph={graph} onClose={() => setRelationModal(false)} onCreated={load} />
    </div>
  )
}
