import React, { useCallback, useEffect, useState } from 'react'
import {
  App as AntApp,
  Button,
  Card,
  Input,
  Popconfirm,
  Select,
  Space,
  Table,
  Tooltip,
} from 'antd'
import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  FilterOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import { api } from '../../../api'
import { useAppData } from '../../../shell/AppDataContext'
import { navigate } from '../../../router'
import { formatDate, formatShortDate } from '../../../utils'
import PageHeader from '../../../components/PageHeader'
import EmptyState from '../../../components/EmptyState'
import TagPill from '../../../components/TagPill'
import TitleText from '../../../components/TitleText'
import RecordChainViewDrawer from '../components/RecordChainViewDrawer'
import RecordChainFormDrawer from '../components/RecordChainFormDrawer'

export default function RecordChainsPage({ initialTypeId = null }) {
  const { message } = AntApp.useApp()
  const { reloadRecordChainTypes } = useAppData()
  const [chains, setChains] = useState([])
  const [types, setTypes] = useState([])
  const [tagOptions, setTagOptions] = useState([])
  const [loading, setLoading] = useState(true)
  const [pageSize, setPageSize] = useState(10)
  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [tagQInput, setTagQInput] = useState('')
  const [tagQuery, setTagQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState(() => {
    const value = Number(initialTypeId)
    return Number.isFinite(value) && value > 0 ? value : null
  })
  const [selectedTags, setSelectedTags] = useState([])
  const [viewId, setViewId] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editingChain, setEditingChain] = useState(null)
  const [reloadToken, setReloadToken] = useState(0)

  const loadMeta = useCallback(async () => {
    try {
      const [typeData, tagData] = await Promise.all([
        api.listRecordChainTypes(),
        api.listTags({ sort: 'count' }),
      ])
      setTypes(typeData.types || [])
      setTagOptions(tagData.tags || [])
    } catch (error) {
      message.error(error.message)
    }
  }, [message])

  const loadChains = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api.listRecordChains({
        typeId: typeFilter || undefined,
        q: searchQuery,
        tags: selectedTags,
        tagQ: tagQuery,
      })
      setChains(data.record_chains || [])
    } catch (error) {
      message.error(error.message)
      setChains([])
    } finally {
      setLoading(false)
    }
  }, [typeFilter, searchQuery, selectedTags, tagQuery, message])

  useEffect(() => { loadMeta() }, [loadMeta, reloadToken])
  useEffect(() => { loadChains() }, [loadChains, reloadToken])

  const refresh = async () => {
    setReloadToken((value) => value + 1)
    reloadRecordChainTypes()
  }

  const openCreateForm = () => {
    setEditingChain(null)
    setFormOpen(true)
  }

  const clearFilters = () => {
    setSearchInput('')
    setSearchQuery('')
    setTagQInput('')
    setTagQuery('')
    setTypeFilter(null)
    setSelectedTags([])
  }

  const deleteChain = async (chain) => {
    try {
      await api.deleteRecordChain(chain.id)
      message.success('记录链已删除，记录本身会保留')
      setViewId(null)
      await refresh()
    } catch (error) {
      message.error(error.message)
    }
  }

  const filtersActive = Boolean(searchQuery || tagQuery || selectedTags.length || typeFilter)

  const columns = [
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      render: (_, chain) => (
        <button
          type="button"
          className="table-title-button"
          aria-label={`查看记录链：${chain.title}`}
          onClick={() => setViewId(chain.id)}
        >
          <TitleText text={chain.title} maxChars={48} />
        </button>
      ),
    },
    {
      title: '记录个数',
      dataIndex: 'record_count',
      key: 'record_count',
      width: 110,
      render: (value) => <span className="record-chain-count-badge">{value} 条</span>,
    },
    {
      title: '标签',
      dataIndex: 'tags',
      key: 'tags',
      width: 240,
      responsive: ['md'],
      render: (tags) => (
        <div className="table-tag-list">
          {tags.slice(0, 4).map((tag) => (
            <TagPill
              key={tag}
              name={tag}
              size="sm"
              onClick={() => navigate(`/tags/${encodeURIComponent(tag)}`)}
            />
          ))}
          {tags.length > 4 ? <span className="more-tag">+{tags.length - 4}</span> : null}
          {!tags.length ? <span className="muted-text">—</span> : null}
        </div>
      ),
    },
    {
      title: '更新时间',
      dataIndex: 'updated_at',
      key: 'updated_at',
      width: 150,
      responsive: ['md'],
      render: (value) => (
        <Tooltip title={formatDate(value)}>
          <span className="table-date">{formatShortDate(value)}</span>
        </Tooltip>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 132,
      align: 'right',
      render: (_, chain) => (
        <Space size={0} className="table-actions">
          <Tooltip title="查看">
            <Button type="text" size="small" icon={<EyeOutlined />} onClick={() => setViewId(chain.id)} />
          </Tooltip>
          <Tooltip title="编辑">
            <Button
              type="text"
              size="small"
              icon={<EditOutlined />}
              onClick={() => { setEditingChain(chain); setFormOpen(true) }}
            />
          </Tooltip>
          <Popconfirm
            title="删除这条记录链？"
            description="仅解除记录归属，不会删除记录本身。"
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
            onConfirm={() => deleteChain(chain)}
          >
            <Button type="text" size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div className="page records-page">
      <PageHeader
        eyebrow="RECORD CHAIN"
        title="记录链"
        description="把不同记录类型的内容组织成一条有结构的链路；共享标签库，记录本身保持不变。"
        extra={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={openCreateForm}
          >
            新建记录链
          </Button>
        }
      />

      <Card className="toolbar-card" styles={{ body: { padding: 16 } }}>
        <div className="record-toolbar">
          <Input.Search
            allowClear
            value={searchInput}
            prefix={<SearchOutlined className="input-prefix" />}
            placeholder="搜索记录链标题"
            onChange={(event) => {
              setSearchInput(event.target.value)
              if (!event.target.value) setSearchQuery('')
            }}
            onSearch={(value) => setSearchQuery(value.trim())}
            className="toolbar-search"
          />
          <Input.Search
            allowClear
            value={tagQInput}
            prefix={<SearchOutlined className="input-prefix" />}
            placeholder="标签模糊搜索（空格 AND）"
            onChange={(event) => {
              setTagQInput(event.target.value)
              if (!event.target.value) setTagQuery('')
            }}
            onSearch={(value) => setTagQuery(value.trim())}
            className="toolbar-search"
          />
          <Select
            allowClear
            value={typeFilter || undefined}
            onChange={(value) => setTypeFilter(value ?? null)}
            placeholder="按记录链类型筛选"
            options={types.map((item) => ({ value: item.id, label: item.name }))}
            className="toolbar-search"
          />
          <Select
            mode="multiple"
            allowClear
            value={selectedTags}
            onChange={setSelectedTags}
            placeholder="按标签过滤 · 多标签 AND"
            options={tagOptions.map((tag) => ({
              value: tag.name,
              label: `#${tag.name} (${tag.count})`,
            }))}
            className="toolbar-tags"
            maxTagCount="responsive"
            suffixIcon={<FilterOutlined />}
          />
          <div className="toolbar-tail">
            <span className="result-count">{loading ? '载入中…' : `${chains.length} 条`}</span>
            {filtersActive ? (
              <Button type="link" size="small" onClick={clearFilters}>清除筛选</Button>
            ) : null}
            <Tooltip title="刷新">
              <Button type="text" icon={<ReloadOutlined spin={loading} />} onClick={refresh} />
            </Tooltip>
          </div>
        </div>
      </Card>

      <Card className="table-card" styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={chains}
          loading={loading}
          pagination={{
            pageSize,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50],
            showTotal: (total) => `共 ${total} 条`,
            onChange: (_, size) => setPageSize(size),
          }}
          locale={{
            emptyText: filtersActive ? (
              <EmptyState
                icon={<SearchOutlined />}
                title="没有匹配的记录链"
                description="试试减少标签，或换一个标题关键词。"
                action={<Button onClick={clearFilters}>清除筛选</Button>}
                compact
              />
            ) : (
              <EmptyState
                icon={<PlusOutlined />}
                title="还没有记录链"
                description="创建一条记录链，把相关记录串联起来。"
                action={
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={openCreateForm}
                  >
                    新建记录链
                  </Button>
                }
                compact
              />
            ),
          }}
        />
      </Card>

      <RecordChainViewDrawer
        open={Boolean(viewId)}
        chainId={viewId}
        onClose={() => setViewId(null)}
        onEdit={(chain) => {
          setViewId(null)
          setEditingChain(chain)
          setFormOpen(true)
        }}
        onDeleted={refresh}
      />
      <RecordChainFormDrawer
        open={formOpen}
        chain={editingChain}
        initialTypeId={typeFilter}
        onClose={() => setFormOpen(false)}
        onSaved={refresh}
      />
    </div>
  )
}
