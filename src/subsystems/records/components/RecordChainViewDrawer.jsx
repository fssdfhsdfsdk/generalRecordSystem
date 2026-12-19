import React, { useEffect, useState } from 'react'
import {
  App as AntApp,
  Button,
  Drawer,
  Empty,
  Popconfirm,
  Skeleton,
  Space,
  Tooltip,
} from 'antd'
import {
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  FileTextOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import { api } from '../../../api'
import { navigate } from '../../../router'
import { copyText } from '../../../clipboard'
import { formatDate, formatShortDate } from '../../../utils'
import Markdown from '../../../components/Markdown'
import TagPill from '../../../components/TagPill'
import TitleText from '../../../components/TitleText'
import EmptyState from '../../../components/EmptyState'
import RecordViewDrawer from './RecordViewDrawer'

export default function RecordChainViewDrawer({
  open,
  chainId,
  onClose,
  onEdit,
  onDeleted,
}) {
  const { message } = AntApp.useApp()
  const [chain, setChain] = useState(null)
  const [loading, setLoading] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)
  const [recordViewId, setRecordViewId] = useState(null)

  useEffect(() => {
    if (!open || !chainId) return undefined
    let alive = true
    setLoading(true)
    setChain(null)
    api.getRecordChain(chainId)
      .then((data) => { if (alive) setChain(data) })
      .catch((error) => { if (alive) message.error(error.message) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [open, chainId, reloadToken, message])

  const handleDelete = async () => {
    if (!chain) return
    try {
      await api.deleteRecordChain(chain.id)
      message.success('记录链已删除，记录本身会保留')
      onDeleted?.(chain)
      onClose?.()
    } catch (error) {
      message.error(error.message)
    }
  }

  const handleCopyField = async (field) => {
    if (!String(field.value || '').trim()) return
    try {
      await copyText(field.value)
      message.success(`已复制「${field.name}」`)
    } catch {
      message.error('复制失败，请检查浏览器剪贴板权限')
    }
  }

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        width={820}
        className="record-view-drawer"
        title={
          <div className="drawer-heading">
            <span className="drawer-heading-kicker">记录链详情</span>
            <span className="drawer-heading-title">{chain?.type_name || '载入中'}</span>
          </div>
        }
        extra={chain ? (
          <Space size={8}>
            {onEdit ? (
              <Button icon={<EditOutlined />} onClick={() => onEdit(chain)}>编辑</Button>
            ) : null}
            <Popconfirm
              title="删除这条记录链？"
              description="仅解除记录归属，不会删除记录本身。"
              okText="删除"
              cancelText="取消"
              okButtonProps={{ danger: true }}
              onConfirm={handleDelete}
            >
              <Button danger type="text" icon={<DeleteOutlined />}>删除</Button>
            </Popconfirm>
          </Space>
        ) : null}
      >
        {loading ? (
          <div className="drawer-loading">
            <Skeleton active paragraph={{ rows: 2 }} />
            <Skeleton active paragraph={{ rows: 6 }} />
          </div>
        ) : chain ? (
          <div className="record-view">
            <div className="record-view-head">
              <div className="record-type-line">
                <span>{chain.type_name}</span>
                <span className="dot-separator">·</span>
                <span>创建于 {formatDate(chain.created_at)}</span>
                {chain.updated_at !== chain.created_at ? (
                  <>
                    <span className="dot-separator">·</span>
                    <span>更新于 {formatDate(chain.updated_at)}</span>
                  </>
                ) : null}
              </div>
              <TitleText
                as="h2"
                className="record-view-title"
                text={chain.title}
                maxChars={100}
              />
              <div className="record-tag-row">
                {chain.tags?.length ? chain.tags.map((tag) => (
                  <TagPill
                    key={tag}
                    name={tag}
                    onClick={() => {
                      onClose?.()
                      navigate(`/tags/${encodeURIComponent(tag)}`)
                    }}
                  />
                )) : <span className="muted-text">未添加标签</span>}
              </div>
            </div>

            <div className="record-field-list">
              {(chain.fields || []).map((field, index) => (
                <section className="record-field" key={field.field_id}>
                  <div className="record-field-head">
                    <div className="record-field-name">
                      <span className="field-index">{String(index + 1).padStart(2, '0')}</span>
                      {field.name}
                    </div>
                    <Tooltip title={field.value?.trim() ? '复制字段内容' : '字段为空'}>
                      <Button
                        type="text"
                        size="small"
                        className="record-field-copy"
                        icon={<CopyOutlined />}
                        disabled={!String(field.value || '').trim()}
                        onClick={() => handleCopyField(field)}
                      />
                    </Tooltip>
                  </div>
                  <Markdown value={field.value} />
                </section>
              ))}
            </div>

            <section className="record-chain-section">
              <div className="record-chain-section-head">
                <h3><FileTextOutlined /> 包含记录</h3>
                <span className="muted-text">共 {chain.records?.length || 0} 条</span>
              </div>
              {chain.records?.length ? (
                <div className="record-chain-record-list">
                  {chain.records.map((record) => (
                    <button
                      key={record.id}
                      type="button"
                      className="record-chain-record-item"
                      onClick={() => setRecordViewId(record.id)}
                    >
                      <span className="record-chain-record-title">
                        <TitleText text={record.title} maxChars={48} />
                      </span>
                      <span className="record-chain-record-meta">
                        {record.type_name} · {formatShortDate(record.updated_at)}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有关联记录" />
              )}
            </section>
          </div>
        ) : (
          <EmptyState
            title="无法载入记录链"
            description="它可能已被删除，或后端服务暂时不可用。"
            action={
              <Button icon={<ReloadOutlined />} onClick={() => setReloadToken((t) => t + 1)}>
                重新载入
              </Button>
            }
          />
        )}
      </Drawer>

      {recordViewId ? (
        <RecordViewDrawer
          open
          recordId={recordViewId}
          onClose={() => setRecordViewId(null)}
          onDeleted={() => setReloadToken((t) => t + 1)}
        />
      ) : null}
    </>
  )
}
