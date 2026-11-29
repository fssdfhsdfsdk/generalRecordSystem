import React, { useEffect, useState } from 'react'
import { Button, Input, Popconfirm, Space, Table, message } from 'antd'
import PageHeader from '../../../components/PageHeader'
import TagPill from '../../../components/TagPill'
import codeReadApi from '../api'
import { navigate } from '../../../router'

export default function TagsPage() {
  const [items, setItems] = useState([])
  const [q, setQ] = useState('')
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)

  const load = () => {
    setLoading(true)
    codeReadApi.listTags({ q, sort: 'count' })
      .then((data) => setItems(data.items || []))
      .catch((error) => message.error(error.message))
      .finally(() => setLoading(false))
  }
  useEffect(load, [q])

  const create = async () => {
    if (!name.trim()) return message.warning('请输入标签名称')
    try {
      await codeReadApi.createTag({ name })
      setName('')
      message.success('已创建')
      load()
    } catch (error) { message.error(error.message) }
  }
  const rename = async (record) => {
    const next = window.prompt('新标签名称', record.name)
    if (!next || next === record.name) return
    try {
      await codeReadApi.renameTag(record.id, { name: next })
      message.success('已重命名')
      load()
    } catch (error) { message.error(error.message) }
  }
  const remove = async (id) => {
    try {
      await codeReadApi.removeTag(id)
      message.success('已删除')
      load()
    } catch (error) { message.error(error.message) }
  }
  const cleanup = async () => {
    try {
      const result = await codeReadApi.cleanupTags()
      message.success(`已清理 ${result.deleted} 个孤立标签`)
      load()
    } catch (error) { message.error(error.message) }
  }

  return (
    <div className='code-read-page'>
      <PageHeader eyebrow='沉淀与检索' title='标签管理'
        description='代码阅读子系统独立标签词库；点击标签可前往模糊搜索。'
        extra={<Button danger onClick={cleanup}>清理孤立标签</Button>} />
      <div className='code-read-filters'>
        <Input.Search allowClear placeholder='查找标签' value={q} onChange={(e) => setQ(e.target.value)} />
        <Space.Compact style={{ width: 320 }}>
          <Input placeholder='新标签名称' value={name} onChange={(e) => setName(e.target.value)} />
          <Button type='primary' onClick={create}>新增</Button>
        </Space.Compact>
      </div>
      <Table rowKey='id' loading={loading} dataSource={items} pagination={{ pageSize: 20, showSizeChanger: true, pageSizeOptions: [10, 20, 50] }}
        columns={[
          { title: '标签', dataIndex: 'name', render: (value) => <TagPill name={value} onClick={() => navigate(`/code-read/tag-search/${encodeURIComponent(value)}`)} /> },
          { title: '引用数', dataIndex: 'count', sorter: (a, b) => a.count - b.count },
          { title: '操作', key: 'actions', width: 180, render: (_, record) => (
            <Space size='small'>
              <Button size='small' onClick={() => rename(record)}>重命名</Button>
              <Popconfirm title='确认删除标签？' onConfirm={() => remove(record.id)}>
                <Button size='small' danger>删除</Button>
              </Popconfirm>
            </Space>
          ) },
        ]} />
    </div>
  )
}
