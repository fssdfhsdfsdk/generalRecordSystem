import React, { useEffect, useMemo, useState } from 'react'
import { Button, Input, Popconfirm, Select, Space, Table, Tag, message } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import PageHeader from '../../../components/PageHeader'
import TitleText from '../../../components/TitleText'
import TagPill from '../../../components/TagPill'
import { formatShortDate } from '../../../utils'
import codeReadApi from '../api'
import { collectionMeta, hasRelations } from '../codeReadMeta'
import GenericFormDrawer from '../components/GenericFormDrawer'
import GenericViewDrawer from '../components/GenericViewDrawer'
import RelationDrawer from '../components/RelationDrawer'
import UrlLink, { httpUrl } from '../components/UrlLink'

export default function GenericListPage({ collection, initialTags = [], initialTagQ = '', tagMode = false }) {
  const meta = collectionMeta(collection)
  const [q, setQ] = useState('')
  const [contentQ, setContentQ] = useState('')
  const [tagQ, setTagQ] = useState(initialTagQ)
  const [tags, setTags] = useState(initialTags)
  const [filters, setFilters] = useState({})
  const [sort, setSort] = useState('updated_desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [viewId, setViewId] = useState(null)
  const [relationTarget, setRelationTarget] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [tagOptions, setTagOptions] = useState([])
  const [filterOptions, setFilterOptions] = useState({})

  useEffect(() => {
    codeReadApi.listTags({ sort: 'name' })
      .then((data) => setTagOptions((data.items || []).map((item) => item.name)))
      .catch(() => {})
  }, [refreshKey])

  useEffect(() => {
    if (!meta) return
    let active = true
    const declared = [
      ...meta.filters.map((item) => (item.vocab ? `v:${item.vocab}` : item.source ? `s:${item.source}` : '')),
      ...meta.columns.map((item) => (item.vocab ? `v:${item.vocab}` : item.source ? `s:${item.source}` : '')),
      ...(meta.sources || []).map((source) => `s:${source}`),
    ]
    const keys = [...new Set(declared.filter(Boolean))]
    Promise.all(keys.map(async (key) => {
      if (key.startsWith('v:')) {
        const data = await codeReadApi.listVocab(key.slice(2))
        return [key, (data.items || []).map((item) => ({ value: item.id, label: item.name, name: item.name }))]
      }
      const source = key.slice(2)
      const data = await codeReadApi.list(source, { limit: 500 })
      const titleKey = source === 'repositories' || source === 'nodes' || source === 'modules' ? 'name' : 'title'
      return [key, (data.items || []).map((item) => {
        const name = item[titleKey] || '未命名'
        return { value: item.id, label: `${name} #${item.id}`, name, parent_id: item.parent_id }
      })]
    })).then((entries) => {
      if (active) setFilterOptions(Object.fromEntries(entries))
    }).catch(() => {})
    return () => { active = false }
  }, [meta, refreshKey])

  useEffect(() => {
    if (!meta) return
    let active = true
    setLoading(true)
    codeReadApi.list(collection, {
      q,
      content_q: contentQ,
      tag_q: tagQ,
      tags,
      sort,
      limit: pageSize,
      offset: (page - 1) * pageSize,
      ...filters,
    }).then((data) => {
      if (!active) return
      setRows(data.items || [])
      setTotal(data.total || 0)
    }).catch((error) => message.error(error.message))
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [collection, meta, q, contentQ, tagQ, tags.join(','), JSON.stringify(filters), sort, page, pageSize, refreshKey])

  const reload = () => setRefreshKey((value) => value + 1)
  const remove = async (id) => {
    try {
      await codeReadApi.remove(collection, id)
      message.success('已删除')
      reload()
    } catch (error) {
      message.error(error.message)
    }
  }

  const columns = useMemo(() => {
    if (!meta) return []
    const sourceName = (source, id) =>
      (filterOptions[`s:${source}`] || []).find((item) => item.value === id)?.name
    const base = meta.columns.map((column) => ({
      title: column.label,
      dataIndex: column.key,
      key: column.key,
      render: (value, record) => {
        if (column.composite === 'module') {
          const repo = sourceName('repositories', record.repository_id)
          const repoText = repo ? `(${repo})` : record.repository_id ? `(#${record.repository_id})` : '(无)'
          const moduleMap = new Map(
            (filterOptions['s:modules'] || []).map((item) => [item.value, item]),
          )
          const ancestors = []
          const seen = new Set()
          let current = record.parent_id
          while (current && !seen.has(current)) {
            seen.add(current)
            const module = moduleMap.get(current)
            if (!module) break
            ancestors.unshift(module.name)
            current = module.parent_id
          }
          const chain = ancestors.length ? `...${ancestors.join('::')}` : ''
          const text = `${repoText}${chain}::${record.name || '未命名'}`
          return (
            <Button type='link' size='small' className='code-read-title-button'
              onClick={() => setViewId(record.id)}>
              <TitleText text={text} />
            </Button>
          )
        }
        if (column.link) {
          const titleText = record[meta.titleField] || value || '未命名'
          if (collection === 'exercises') {
            const answerCount = Number(record.answer_count || 0)
            return (
              <div className='code-read-exercise-title-cell'>
                <Button type='link' size='small' className='code-read-title-button'
                  onClick={() => setViewId(record.id)}>
                  <TitleText text={titleText} />
                </Button>
                <div className='code-read-exercise-answer-meta'>
                  回答数量：{answerCount} 个
                  {answerCount > 0 && record.latest_answer_at
                    ? ` · 最近回答：${formatShortDate(record.latest_answer_at)}`
                    : ''}
                </div>
              </div>
            )
          }
          return (
            <Button type='link' size='small' className='code-read-title-button'
              onClick={() => setViewId(record.id)}>
              <TitleText text={titleText} />
            </Button>
          )
        }
        if (column.type === 'date') return <span className='code-read-muted'>{value || ''}</span>
        if (column.type === 'mastery') return <Tag color={Number(value) >= 4 ? 'green' : 'default'}>{value || 1}</Tag>
        if (column.type === 'bool') return value ? '是' : '否'
        if (column.type === 'location') return <span>{record.file_path}{record.line_start ? `:${record.line_start}` : ''}</span>
        if (column.source) {
          return <TitleText text={sourceName(column.source, value) || '-'} maxChars={80} />
        }
        if (column.vocab) {
          const options = filterOptions[`v:${column.vocab}`] || []
          return options.find((item) => item.value === value)?.label || value || '-'
        }
        if (typeof value === 'string' && httpUrl(value)) {
          return <UrlLink value={value} label='打开链接' />
        }
        return <TitleText text={value || '-'} maxChars={80} />
      },
    }))
    return [
      ...base,
      {
        title: '标签',
        key: 'tags',
        render: (_, record) => (
          <div className='code-read-row-tags'>
            {(record.tags || []).map((tag) => (
              <TagPill key={tag} name={tag} size='sm'
                onClick={() => setTags((prev) => prev.includes(tag) ? prev : [...prev, tag])} />
            ))}
          </div>
        ),
      },
      {
        title: '操作',
        key: 'actions',
        width: hasRelations(meta.entityType) ? 260 : 190,
        render: (_, record) => (
          <Space size='small' wrap>
            {hasRelations(meta.entityType) ? (
              <Button size='small' onClick={() => setRelationTarget(record)}>关系</Button>
            ) : null}
            <Button size='small' onClick={() => setViewId(record.id)}>查看</Button>
            <Button size='small' onClick={() => { setEditingId(record.id); setFormOpen(true) }}>编辑</Button>
            <Popconfirm title='确认删除？' onConfirm={() => remove(record.id)}>
              <Button size='small' danger>删除</Button>
            </Popconfirm>
          </Space>
        ),
      },
    ]
  }, [meta, filterOptions, collection])

  if (!meta) return <div className='not-found'><h1>页面不存在</h1></div>

  return (
    <div className='code-read-page'>
      <PageHeader
        eyebrow='代码阅读'
        title={meta.label}
        description={meta.description}
        extra={<Button type='primary' icon={<PlusOutlined />} onClick={() => { setEditingId(null); setFormOpen(true) }}>新建</Button>}
      >
        {tags.length || tagQ ? (
          <div className='code-read-active-filters'>
            {tags.map((tag) => (
              <TagPill key={tag} name={tag} size='sm' onClick={() => setTags(tags.filter((item) => item !== tag))} />
            ))}
            {tagQ ? <Tag closable onClose={() => setTagQ('')}>模糊标签：{tagQ}</Tag> : null}
          </div>
        ) : null}
      </PageHeader>
      <div className='code-read-filters'>
        <Input.Search allowClear placeholder='名称 / 标题搜索' value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
        <Input.Search allowClear placeholder='正文 / 描述搜索' value={contentQ} onChange={(e) => { setContentQ(e.target.value); setPage(1) }} />
        <Input.Search allowClear placeholder='标签模糊搜索（空格分隔 AND）' value={tagQ} onChange={(e) => { setTagQ(e.target.value); setPage(1) }} />
        <Select
          mode='multiple'
          allowClear
          placeholder='精确标签（AND）'
          value={tags}
          onChange={(value) => { setTags(value || []); setPage(1) }}
          options={tagOptions.map((tag) => ({ value: tag, label: tag }))}
        />
        {meta.filters.map((filter) => (
          <Select
            key={filter.key}
            allowClear
            showSearch
            optionFilterProp='label'
            placeholder={filter.label}
            value={filters[filter.key] || undefined}
            onChange={(value) => { setFilters((prev) => ({ ...prev, [filter.key]: value })); setPage(1) }}
            options={
              filter.options
                ? filter.options
                : filterOptions[filter.vocab ? `v:${filter.vocab}` : `s:${filter.source}`] || []
            }
          />
        ))}
        <Select
          value={sort}
          onChange={(value) => { setSort(value); setPage(1) }}
          options={[
            { value: 'updated_desc', label: '最近更新' },
            { value: 'created_desc', label: '最近创建' },
            { value: 'title_asc', label: '标题升序' },
            { value: 'mastery_desc', label: '掌握度降序' },
          ]}
        />
      </div>
      {tagMode && !tagQ ? <div className='code-read-hint'>请输入模糊标签关键词后再查看结果。</div> : null}
      <Table
        rowKey='id'
        size='middle'
        loading={loading}
        dataSource={rows}
        columns={columns}
        scroll={{ x: 900 }}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          pageSizeOptions: [10, 20, 50],
          showTotal: (count) => `共 ${count} 条`,
          onChange: (next, size) => {
            if (size !== pageSize) {
              setPageSize(size)
              setPage(1)
            } else {
              setPage(next)
            }
          },
        }}
      />
      <GenericFormDrawer
        collection={collection}
        open={formOpen}
        itemId={editingId}
        onClose={() => setFormOpen(false)}
        onSaved={reload}
      />
      <GenericViewDrawer
        collection={collection}
        itemId={viewId}
        open={!!viewId}
        onClose={() => setViewId(null)}
        onDeleted={reload}
        onEdit={() => { setEditingId(viewId); setViewId(null); setFormOpen(true) }}
      />
      <RelationDrawer
        entityType={meta?.entityType}
        entityId={relationTarget?.id}
        open={!!relationTarget}
        onClose={() => setRelationTarget(null)}
      />
    </div>
  )
}
