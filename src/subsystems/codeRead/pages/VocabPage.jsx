import React, { useEffect, useState } from 'react'
import { Button, Input, Popconfirm, Space, Table, message } from 'antd'
import PageHeader from '../../../components/PageHeader'
import codeReadApi from '../api'
import { VOCAB_KINDS } from '../codeReadMeta'

export default function VocabPage({ kind }) {
  const meta = VOCAB_KINDS.find((item) => item.key === kind)
  const [items, setItems] = useState([])
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)

  const load = () => {
    if (!meta) return
    setLoading(true)
    codeReadApi.listVocab(kind)
      .then((data) => setItems(data.items || []))
      .catch((error) => message.error(error.message))
      .finally(() => setLoading(false))
  }
  useEffect(load, [kind, meta])

  const create = async () => {
    if (!name.trim()) return message.warning('请输入名称')
    try {
      await codeReadApi.createVocab(kind, { name, code: code || undefined })
      setName('')
      setCode('')
      message.success('已创建')
      load()
    } catch (error) { message.error(error.message) }
  }
  const rename = async (record) => {
    const next = window.prompt('新名称', record.name)
    if (!next || next === record.name) return
    try {
      await codeReadApi.updateVocab(kind, record.id, { name: next })
      message.success('已保存')
      load()
    } catch (error) { message.error(error.message) }
  }
  const remove = async (id) => {
    try {
      await codeReadApi.removeVocab(kind, id)
      message.success('已删除')
      load()
    } catch (error) { message.error(error.message) }
  }

  if (!meta) return <div className='not-found'><h1>词库不存在</h1></div>

  return (
    <div className='code-read-page'>
      <PageHeader eyebrow='关系与配置' title={`${meta.label}管理`}
        description='系统内置项首次建库写入；删除后重启不会自动恢复。' />
      <div className='code-read-filters'>
        <Input placeholder='名称' value={name} onChange={(e) => setName(e.target.value)} />
        <Input placeholder='标识（可选）' value={code} onChange={(e) => setCode(e.target.value)} />
        <Button type='primary' onClick={create}>新增</Button>
      </div>
      <Table rowKey='id' loading={loading} dataSource={items} pagination={false}
        columns={[
          { title: 'ID', dataIndex: 'id', width: 80 },
          { title: '标识', dataIndex: 'code' },
          { title: '名称', dataIndex: 'name' },
          { title: '说明', dataIndex: 'description' },
          { title: '内置', dataIndex: 'is_system', render: (v) => v ? '系统' : '自定义' },
          { title: '操作', key: 'actions', width: 160, render: (_, record) => (
            <Space size='small'>
              <Button size='small' onClick={() => rename(record)}>改名</Button>
              <Popconfirm title='确认删除？仍被引用的项无法删除' onConfirm={() => remove(record.id)}>
                <Button size='small' danger>删除</Button>
              </Popconfirm>
            </Space>
          ) },
        ]} />
    </div>
  )
}
