import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  App as AntApp,
  Button,
  Drawer,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
} from 'antd'
import {
  DeleteOutlined,
  LinkOutlined,
  PlusOutlined,
  SaveOutlined,
} from '@ant-design/icons'
import { api } from '../../../api'
import { navigate } from '../../../router'
import { formatShortDate } from '../../../utils'
import MarkdownEditor from '../../../components/MarkdownEditor'
import TagSelect from '../../../components/TagSelect'
import TitleText from '../../../components/TitleText'
import RecordFormDrawer from './RecordFormDrawer'

export default function RecordChainFormDrawer({
  open,
  chain,
  initialTypeId = null,
  onClose,
  onSaved,
}) {
  const { message, modal } = AntApp.useApp()
  const [form] = Form.useForm()
  const [types, setTypes] = useState([])
  const [recordTypes, setRecordTypes] = useState([])
  const [, setDetail] = useState(null)
  const [selectedTypeId, setSelectedTypeId] = useState(null)
  const [records, setRecords] = useState([])
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(false)
  const dirtyRef = useRef(false)

  const [existingOpen, setExistingOpen] = useState(false)
  const [allRecords, setAllRecords] = useState([])
  const [recordTypeFilter, setRecordTypeFilter] = useState(null)
  const [recordSearch, setRecordSearch] = useState('')
  const [selectedRecordIds, setSelectedRecordIds] = useState([])
  const [addingRecords, setAddingRecords] = useState(false)

  const [newRecordTypeOpen, setNewRecordTypeOpen] = useState(false)
  const [newRecordTypeId, setNewRecordTypeId] = useState(null)
  const [recordFormType, setRecordFormType] = useState(null)

  const isEdit = Boolean(chain?.id)
  const selectedType = useMemo(
    () => types.find((item) => item.id === selectedTypeId) || null,
    [types, selectedTypeId],
  )

  useEffect(() => {
    if (!open) return undefined
    let alive = true
    setLoading(true)
    setDetail(null)
    setRecords([])
    dirtyRef.current = false
    Promise.all([
      api.listRecordChainTypes(),
      api.listTypes(),
      chain?.id ? api.getRecordChain(chain.id) : Promise.resolve(null),
    ]).then(([typeData, recordTypeData, chainDetail]) => {
      if (!alive) return
      const chainTypes = typeData.types || []
      setTypes(chainTypes)
      setRecordTypes(recordTypeData.types || [])
      setDetail(chainDetail)
      const preferredType = chainTypes.find(
        (item) => String(item.id) === String(initialTypeId),
      )
      const activeTypeId =
        chainDetail?.type_id || chain?.type_id || preferredType?.id || chainTypes[0]?.id || null
      setSelectedTypeId(activeTypeId)
      setRecords(chainDetail?.records || [])
      const fields = chainTypes.find((item) => item.id === activeTypeId)?.fields || []
      const values = {
        title: chainDetail?.title || '',
        tags: chainDetail?.tags || [],
        type_id: activeTypeId,
      }
      fields.forEach((field) => {
        const existing = chainDetail?.fields?.find((item) => item.field_id === field.id)
        values[`field_${field.id}`] = existing?.value || ''
      })
      form.resetFields()
      form.setFieldsValue(values)
    }).catch((error) => {
      if (alive) message.error(error.message)
    }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [open, chain?.id, initialTypeId, form, message])

  const reloadDetail = async () => {
    if (!chain?.id) return
    const data = await api.getRecordChain(chain.id)
    setDetail(data)
    setRecords(data.records || [])
  }

  const handleTypeChange = (typeId) => {
    setSelectedTypeId(typeId)
    const nextType = types.find((item) => item.id === typeId)
    const values = {}
    ;(nextType?.fields || []).forEach((field) => { values[`field_${field.id}`] = '' })
    form.setFieldsValue(values)
    dirtyRef.current = true
  }

  const handleClose = () => {
    if (saving) return
    if (!dirtyRef.current) {
      onClose?.()
      return
    }
    modal.confirm({
      title: '放弃未保存的修改？',
      content: '关闭后，本次填写的内容不会被保留。',
      okText: '放弃修改',
      cancelText: '继续编辑',
      okButtonProps: { danger: true },
      onOk: () => onClose?.(),
    })
  }

  const handleSave = async () => {
    try {
      const values = await form.validateFields()
      setSaving(true)
      const fields = (selectedType?.fields || []).map((field) => ({
        field_id: field.id,
        value: values[`field_${field.id}`] || '',
      }))
      const payload = {
        type_id: Number(values.type_id || selectedTypeId),
        title: values.title.trim(),
        tags: values.tags || [],
        fields,
      }
      if (!isEdit) payload.record_ids = records.map((item) => item.id)
      const saved = isEdit
        ? await api.updateRecordChain(chain.id, payload)
        : await api.createRecordChain(payload)
      dirtyRef.current = false
      message.success(isEdit ? '记录链已更新' : '记录链已创建')
      onSaved?.(saved)
      onClose?.()
    } catch (error) {
      if (error?.errorFields) return
      message.error(error.message)
    } finally {
      setSaving(false)
    }
  }

  const openExistingModal = async () => {
    setExistingOpen(true)
    setRecordTypeFilter(null)
    setRecordSearch('')
    setSelectedRecordIds([])
    try {
      const data = await api.listRecords({})
      setAllRecords(data.records || [])
    } catch (error) {
      message.error(error.message)
    }
  }

  const filteredRecords = useMemo(() => {
    const keyword = recordSearch.trim().toLocaleLowerCase()
    const linkedIds = new Set(records.map((item) => item.id))
    return allRecords.filter((item) => {
      if (linkedIds.has(item.id)) return false
      if (recordTypeFilter && item.type_id !== recordTypeFilter) return false
      if (keyword && !String(item.title || '').toLocaleLowerCase().includes(keyword)) return false
      return true
    })
  }, [allRecords, recordSearch, recordTypeFilter, records])

  const confirmAddExisting = async () => {
    if (!selectedRecordIds.length) return
    setAddingRecords(true)
    try {
      if (isEdit) {
        await api.addRecordChainRecords(chain.id, selectedRecordIds)
        await reloadDetail()
      } else {
        const picked = allRecords.filter((item) => selectedRecordIds.includes(item.id))
        setRecords((prev) => {
          const seen = new Set(prev.map((item) => item.id))
          return [...prev, ...picked.filter((item) => !seen.has(item.id))]
        })
      }
      message.success(`已关联 ${selectedRecordIds.length} 条记录`)
      setExistingOpen(false)
      dirtyRef.current = true
    } catch (error) {
      message.error(error.message)
    } finally {
      setAddingRecords(false)
    }
  }

  const removeRecord = async (record) => {
    try {
      if (isEdit) {
        await api.removeRecordChainRecord(chain.id, record.id)
        await reloadDetail()
      } else {
        setRecords((prev) => prev.filter((item) => item.id !== record.id))
      }
      message.success('已解除关联')
      dirtyRef.current = true
    } catch (error) {
      message.error(error.message)
    }
  }

  const openNewRecordModal = () => {
    setNewRecordTypeId(recordTypes[0]?.id || null)
    setNewRecordTypeOpen(true)
  }

  const confirmNewRecordType = () => {
    const type = recordTypes.find((item) => item.id === newRecordTypeId)
    if (!type) {
      message.warning('请先选择记录类型')
      return
    }
    setNewRecordTypeOpen(false)
    setRecordFormType(type)
  }

  const handleRecordCreated = async (saved) => {
    if (isEdit) {
      try {
        await api.addRecordChainRecords(chain.id, [saved.id])
        await reloadDetail()
      } catch (error) {
        message.error(error.message)
        return
      }
    } else {
      setRecords((prev) => prev.some((item) => item.id === saved.id) ? prev : [
        ...prev,
        {
          id: saved.id,
          title: saved.title,
          type_name: saved.type_name,
          updated_at: saved.updated_at,
        },
      ])
    }
    dirtyRef.current = true
    message.success('记录已创建并加入记录链')
  }

  return (
    <>
      <Drawer
        open={open}
        onClose={handleClose}
        width={900}
        maskClosable={false}
        className="record-form-drawer"
        title={
          <div className="drawer-heading">
            <span className="drawer-heading-kicker">{isEdit ? '编辑记录链' : '新建记录链'}</span>
            <span className="drawer-heading-title">{chain?.title || selectedType?.name || '记录链'}</span>
          </div>
        }
        footer={
          <div className="drawer-footer">
            <span className="muted-text">
              {isEdit ? '修改会立即写入本地 SQLite' : '保存后会写入本地 SQLite'}
            </span>
            <Space>
              <Button onClick={handleClose} disabled={saving}>取消</Button>
              <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={handleSave}>
                保存记录链
              </Button>
            </Space>
          </div>
        }
      >
        {!loading && !types.length ? (
          <Alert
            type="warning"
            showIcon
            message="还没有记录链类型"
            description="请先创建记录链类型并定义字段，再回来创建记录链。"
            action={<Button size="small" onClick={() => navigate('/record-chain-types')}>去创建</Button>}
          />
        ) : (
          <Form
            form={form}
            layout="vertical"
            requiredMark={false}
            onValuesChange={() => { dirtyRef.current = true }}
          >
            <div className="form-card">
              <Form.Item
                name="title"
                label="标题"
                rules={[
                  { required: true, whitespace: true, message: '请填写标题' },
                  { max: 255, message: '标题不能超过 255 个字符' },
                ]}
              >
                <Input size="large" maxLength={255} showCount placeholder="给这条记录链起个标题" />
              </Form.Item>
              <Form.Item
                name="type_id"
                label="记录链类型"
                extra={isEdit ? '记录链类型创建后不可修改' : '类型决定下方字段结构'}
                rules={[{ required: true, message: '请选择记录链类型' }]}
              >
                <Select
                  disabled={isEdit}
                  onChange={handleTypeChange}
                  options={types.map((item) => ({ value: item.id, label: item.name }))}
                />
              </Form.Item>
              <Form.Item name="tags" label="标签（共享记录标签库）">
                <TagSelect />
              </Form.Item>
            </div>

            <div className="form-section-label">
              <span>链路内容</span>
              <span className="form-section-hint">字段由记录链类型定义，支持 Markdown</span>
            </div>
            <div className="form-card field-form-card">
              {(selectedType?.fields || []).map((field, index) => (
                <Form.Item
                  key={field.id}
                  name={`field_${field.id}`}
                  className="field-form-item"
                  label={
                    <span className="field-form-label">
                      <span className="field-index">{String(index + 1).padStart(2, '0')}</span>
                      {field.field_name}
                    </span>
                  }
                >
                  <MarkdownEditor />
                </Form.Item>
              ))}
              {!selectedType?.fields?.length ? (
                <div className="muted-text">该类型尚未定义字段。</div>
              ) : null}
            </div>

            <div className="form-section-label">
              <span>包含记录</span>
              <span className="form-section-hint">
                可关联不同记录类型的记录 · 当前 {records.length} 条
              </span>
            </div>
            <div className="form-card">
              {records.length ? (
                <div className="record-chain-edit-list">
                  {records.map((record) => (
                    <div key={record.id} className="record-chain-edit-item">
                      <div className="record-chain-edit-main">
                        <TitleText text={record.title} maxChars={60} />
                        <span className="muted-text">
                          {record.type_name} · {formatShortDate(record.updated_at)}
                        </span>
                      </div>
                      <Popconfirm
                        title="从记录链中移除这条记录？"
                        description="记录本身不会被删除。"
                        okText="移除"
                        cancelText="取消"
                        onConfirm={() => removeRecord(record)}
                      >
                        <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="muted-text chain-empty-records">还没有记录，点击下方按钮添加。</div>
              )}
              <Space wrap style={{ marginTop: 12 }}>
                <Button icon={<LinkOutlined />} onClick={openExistingModal}>
                  添加已有记录
                </Button>
                <Button icon={<PlusOutlined />} onClick={openNewRecordModal}>
                  新建记录
                </Button>
              </Space>
            </div>
          </Form>
        )}
      </Drawer>

      <Modal
        open={existingOpen}
        onCancel={() => setExistingOpen(false)}
        onOk={confirmAddExisting}
        confirmLoading={addingRecords}
        okText="添加所选记录"
        cancelText="取消"
        title="添加已有记录"
        width={640}
      >
        <Space direction="vertical" style={{ width: '100%' }} size={12}>
          <Input.Search
            allowClear
            value={recordSearch}
            onChange={(event) => setRecordSearch(event.target.value)}
            placeholder="按标题搜索已有记录"
          />
          <Select
            allowClear
            placeholder="按记录类型筛选"
            value={recordTypeFilter || undefined}
            onChange={(value) => setRecordTypeFilter(value ?? null)}
            options={recordTypes.map((item) => ({ value: item.id, label: item.name }))}
            style={{ width: '100%' }}
          />
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            value={selectedRecordIds}
            onChange={setSelectedRecordIds}
            placeholder="选择要关联的记录（可多选）"
            options={filteredRecords.map((item) => ({
              value: item.id,
              label: `${item.title} · ${item.type_name}`,
            }))}
            style={{ width: '100%' }}
          />
          <span className="muted-text">可选记录 {filteredRecords.length} 条</span>
        </Space>
      </Modal>

      <Modal
        open={newRecordTypeOpen}
        onCancel={() => setNewRecordTypeOpen(false)}
        onOk={confirmNewRecordType}
        okText="下一步：填写记录"
        cancelText="取消"
        title="选择要新建的记录类型"
      >
        <Select
          style={{ width: '100%' }}
          value={newRecordTypeId || undefined}
          onChange={setNewRecordTypeId}
          options={recordTypes.map((item) => ({ value: item.id, label: item.name }))}
        />
      </Modal>

      {recordFormType ? (
        <RecordFormDrawer
          open={Boolean(recordFormType)}
          typeId={recordFormType.id}
          typeName={recordFormType.name}
          fields={recordFormType.fields}
          record={null}
          onClose={() => setRecordFormType(null)}
          onSaved={handleRecordCreated}
        />
      ) : null}
    </>
  )
}
