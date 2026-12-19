import React, { useEffect, useState } from 'react'
import {
  Alert,
  App as AntApp,
  Button,
  Card,
  Skeleton,
  Space,
  Tooltip,
} from 'antd'
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SettingOutlined,
} from '@ant-design/icons'
import { api } from '../../../api'
import { useAppData } from '../../../shell/AppDataContext'
import { formatDate } from '../../../utils'
import PageHeader from '../../../components/PageHeader'
import EmptyState from '../../../components/EmptyState'
import RecordChainTypeFormModal from '../components/RecordChainTypeFormModal'

export default function RecordChainTypesPage() {
  const { message, modal } = AntApp.useApp()
  const { reloadRecordChainTypes } = useAppData()
  const [types, setTypes] = useState([])
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingType, setEditingType] = useState(null)

  const load = async () => {
    setLoading(true)
    try {
      const data = await api.listRecordChainTypes()
      setTypes(data.types || [])
      reloadRecordChainTypes()
    } catch (error) {
      message.error(error.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const totalFields = types.reduce((sum, type) => sum + type.fields.length, 0)

  const handleDelete = (type) => {
    modal.confirm({
      title: `删除记录链类型「${type.name}」？`,
      content: (
        <div className="confirm-copy">
          {type.chain_count
            ? <p>该类型下仍有 <strong>{type.chain_count} 条记录链</strong>，需要先删除或迁移这些记录链。</p>
            : <p>该类型尚未被任何记录链使用，可以安全删除。</p>}
        </div>
      ),
      okText: '删除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await api.deleteRecordChainType(type.id)
          message.success('记录链类型已删除')
          await load()
        } catch (error) {
          message.error(error.message)
        }
      },
    })
  }

  return (
    <div className="page types-page">
      <PageHeader
        eyebrow="CHAIN SCHEMA"
        title="记录链类型管理"
        description="定义记录链的字段结构，例如 记录(Q&A)、问题根因、需求记录；类型可随时扩展。"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => {
            setEditingType(null)
            setModalOpen(true)
          }}>
            新建记录链类型
          </Button>
        }
      />

      <div className="manage-summary">
        <div className="manage-summary-item">
          <span>记录链类型</span>
          <strong>{types.length}</strong>
        </div>
        <div className="manage-summary-item">
          <span>字段总数</span>
          <strong>{totalFields}</strong>
        </div>
        <div className="manage-summary-copy">
          <SettingOutlined />
          标题、创建时间与标签由系统统一提供，无需重复定义。
        </div>
      </div>

      <Alert
        type="info"
        showIcon
        className="manage-alert"
        message="记录链类型与记录类型相互独立"
        description="记录链类型只定义记录链自身的字段；链内关联的记录仍然使用各自的记录类型。删除字段会删除所有记录链中该字段的内容。"
      />

      {loading ? (
        <div className="manage-grid">
          {[0, 1, 2].map((item) => (
            <Card className="manage-card" key={item}>
              <Skeleton active paragraph={{ rows: 3 }} />
            </Card>
          ))}
        </div>
      ) : types.length ? (
        <div className="manage-grid">
          {types.map((type) => (
            <Card
              key={type.id}
              className="manage-card"
              title={
                <span className="manage-card-title">
                  <span className="manage-card-name">{type.name}</span>
                  <span className="manage-card-count">{type.chain_count} 条记录链</span>
                </span>
              }
              extra={
                <Space size={2}>
                  <Tooltip title="编辑结构">
                    <Button
                      type="text"
                      size="small"
                      icon={<EditOutlined />}
                      onClick={() => { setEditingType(type); setModalOpen(true) }}
                    />
                  </Tooltip>
                  <Tooltip title="删除类型">
                    <Button
                      type="text"
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      onClick={() => handleDelete(type)}
                    />
                  </Tooltip>
                </Space>
              }
            >
              <div className="manage-card-meta">创建于 {formatDate(type.created_at)}</div>
              <div className="manage-field-list">
                {type.fields.map((field, index) => (
                  <span className="manage-field-chip" key={field.id}>
                    <span className="field-index">{String(index + 1).padStart(2, '0')}</span>
                    {field.field_name}
                  </span>
                ))}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          title="还没有记录链类型"
          description="先定义一个记录链类型，才能创建记录链。"
          action={
            <Button type="primary" icon={<PlusOutlined />} onClick={() => {
              setEditingType(null)
              setModalOpen(true)
            }}>
              新建记录链类型
            </Button>
          }
        />
      )}

      <RecordChainTypeFormModal
        open={modalOpen}
        type={editingType}
        onClose={() => setModalOpen(false)}
        onSaved={load}
      />
    </div>
  )
}
