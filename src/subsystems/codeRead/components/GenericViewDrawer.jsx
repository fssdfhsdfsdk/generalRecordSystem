import React, { useEffect, useState } from 'react'
import { Button, Drawer, Popconfirm, Space, Tag, message } from 'antd'
import codeReadApi from '../api'
import Markdown from '../../../components/Markdown'
import TagPill from '../../../components/TagPill'
import EmptyState from '../../../components/EmptyState'
import { formatShortDate } from '../../../utils'
import { collectionForEntityType, collectionMeta } from '../codeReadMeta'
import RelationPanel from './RelationPanel'
import RelatedItemsPanel from './RelatedItemsPanel'
import CopyButton from './CopyButton'
import UrlLink, { httpUrl } from './UrlLink'

export default function GenericViewDrawer({ collection, itemId, open, onClose, onEdit, onDeleted }) {
  const meta = collectionMeta(collection)
  const [item, setItem] = useState(null)
  const [error, setError] = useState('')
  const [vocabLabels, setVocabLabels] = useState({})
  const [related, setRelated] = useState(null)

  useEffect(() => {
    if (!open || !itemId) return
    let active = true
    setItem(null)
    setError('')
    codeReadApi.get(collection, itemId)
      .then((data) => { if (active) setItem(data) })
      .catch((err) => { if (active) setError(err.message) })
    const kinds = [...new Set((meta?.fields || []).filter((field) => field.vocab).map((field) => field.vocab))]
    Promise.all(kinds.map(async (kind) => {
      const data = await codeReadApi.listVocab(kind)
      return [kind, new Map((data.items || []).map((entry) => [entry.id, entry.name]))]
    })).then((entries) => { if (active) setVocabLabels(Object.fromEntries(entries)) })
      .catch(() => {})
    return () => { active = false }
  }, [open, collection, itemId, meta])

  const displayValue = (field, value) => {
    if (field.vocab) {
      const labels = vocabLabels[field.vocab]
      if (Array.isArray(value)) {
        return value.map((id) => labels?.get(id) || `#${id}`).join('、') || '-'
      }
      return labels?.get(value) || String(value)
    }
    if (Array.isArray(value)) return JSON.stringify(value)
    const text = String(value ?? '')
    if (!field.vocab && httpUrl(text)) {
      return <UrlLink value={text} label={field.label} />
    }
    return text
  }

  const handleDelete = async () => {
    try {
      await codeReadApi.remove(collection, itemId)
      message.success('已删除')
      onClose?.()
      onDeleted?.()
    } catch (err) {
      message.error(err.message)
    }
  }

  const handleToQuestion = async () => {
    try {
      await codeReadApi.noteToQuestion(itemId)
      message.success('已转为待解答问题')
    } catch (err) {
      message.error(err.message)
    }
  }

  const sections = item && meta
    ? [...new Set(meta.fields.filter((field) => field.type === 'markdown').map((field) => field.section || '核心内容'))]
    : []

  const labelOf = (key) => meta?.fields?.find((field) => field.key === key)?.label || key

  return (
    <>
      <Drawer
        title={item ? String(item[meta?.titleField] || item.title || item.name || '详情') : '详情'}
        open={open}
        onClose={onClose}
        width={720}
        rootClassName='code-read-drawer-root'
        extra={
          item ? (
            <Space>
              {collection === 'notes' ? <Button size='small' onClick={handleToQuestion}>转为问题</Button> : null}
              {onEdit ? <Button size='small' onClick={onEdit}>编辑</Button> : null}
              <Popconfirm title='确认删除？关联关系与标签会一并清理' onConfirm={handleDelete}>
                <Button size='small' danger>删除</Button>
              </Popconfirm>
            </Space>
          ) : null
        }
      >
        {error ? <EmptyState title='无法加载' description={error} /> : null}
        {!item && !error ? <div className='code-read-hint'>加载中…</div> : null}
        {item ? (
          <div className='code-read-detail'>
            <section className='code-read-detail-section'>
              <h3>基本信息</h3>
              <div className='code-read-detail-grid'>
                {meta?.fields?.filter((field) => field.type !== 'markdown' && field.type !== 'tags' && item[field.key] !== undefined && item[field.key] !== '' && item[field.key] !== null).map((field) => (
                  <div key={field.key} className='code-read-detail-item'>
                    <span className='code-read-detail-label'>{field.label}</span>
                    <span className='code-read-detail-value'>
                      {displayValue(field, item[field.key])}
                    </span>
                  </div>
                ))}
              </div>
            </section>
            <section className='code-read-detail-section'>
              <h3>时间</h3>
              <div className='code-read-detail-grid'>
                <div className='code-read-detail-item'>
                  <span className='code-read-detail-label'>创建时间</span>
                  <span className='code-read-detail-value'>{formatShortDate(item.created_at)}</span>
                </div>
                <div className='code-read-detail-item'>
                  <span className='code-read-detail-label'>更新时间</span>
                  <span className='code-read-detail-value'>{formatShortDate(item.updated_at)}</span>
                </div>
              </div>
            </section>
            {item.tags?.length ? (
              <section className='code-read-detail-section'>
                <h3>标签</h3>
                <div className='code-read-tags-row'>
                  {item.tags.map((tag) => <TagPill key={tag} name={tag} />)}
                </div>
              </section>
            ) : null}
            {item.resources?.length ? (
              <section className='code-read-detail-section'>
                <h3>资源地址</h3>
                <ul className='code-read-resource-list'>
                  {item.resources.map((resource) => (
                    <li key={resource.id}>
                      <UrlLink value={resource.url} label={resource.name || '打开链接'} />
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {sections.map((section) => {
              const fields = meta.fields.filter(
                (field) => field.type === 'markdown' && (field.section || '核心内容') === section && item[field.key],
              )
              if (!fields.length) return null
              return (
                <section key={section} className='code-read-detail-section'>
                  <h3>{section}</h3>
                  {fields.map((field) => (
                    <article key={field.key} className='code-read-detail-block'>
                      <div className='code-read-detail-block-head'>
                        <h4>{labelOf(field.key)}</h4>
                        <CopyButton
                          text={item[field.key]}
                          label={`复制「${labelOf(field.key)}」原文`}
                        />
                      </div>
                      <Markdown value={item[field.key]} />
                    </article>
                  ))}
                </section>
              )
            })}
            <section className='code-read-detail-section'>
              <RelationPanel
                entityType={meta?.entityType}
                entityId={itemId}
                onOpenEntity={(type, id) => {
                  const targetCollection = collectionForEntityType(type)
                  if (targetCollection) setRelated({ collection: targetCollection, id })
                  else message.warning('该类型暂无可展开的详情页面')
                }}
              />
            </section>
            {(meta?.childPanels || []).map((panel) => (
              <section key={panel.collection} className='code-read-detail-section'>
                <RelatedItemsPanel
                  collection={panel.collection}
                  parentKey={panel.parentKey}
                  parentId={itemId}
                  title={panel.label}
                  editable={!!onEdit}
                />
              </section>
            ))}
          </div>
        ) : null}
      </Drawer>
      {related ? (
        <GenericViewDrawer
          collection={related.collection}
          itemId={related.id}
          open={!!related}
          onClose={() => setRelated(null)}
          onDeleted={() => setRelated(null)}
        />
      ) : null}
    </>
  )
}
