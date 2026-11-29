import React, { useEffect, useState } from 'react'
import { Card, Col, Empty, Row, Skeleton, Tag, message } from 'antd'
import PageHeader from '../../../components/PageHeader'
import TitleText from '../../../components/TitleText'
import codeReadApi from '../api'
import { COLLECTIONS } from '../codeReadMeta'
import { navigate } from '../../../router'

export default function TagFuzzyPage({ query }) {
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!query) {
      setGroups([])
      setLoading(false)
      return
    }
    let active = true
    Promise.all(Object.entries(COLLECTIONS).map(async ([key, meta]) => {
      try {
        const data = await codeReadApi.list(key, { tag_q: query, limit: 200 })
        return { key, label: meta.label, items: data.items || [] }
      } catch {
        return { key, label: meta.label, items: [] }
      }
    })).then((result) => {
      if (active) setGroups(result.filter((group) => group.items.length))
    }).catch((error) => message.error(error.message))
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [query])

  return (
    <div className='code-read-page'>
      <PageHeader eyebrow='沉淀与检索' title='标签模糊搜索'
        description={`多关键词空白分隔并 AND；每个关键词对标签名做包含匹配。当前关键词：${query || '（空）'}`} />
      {loading ? <Skeleton active /> : null}
      {!loading && !groups.length ? <Empty description='没有匹配的记录' /> : null}
      {groups.map((group) => (
        <section key={group.key} className='code-read-section'>
          <h2>{group.label} · {group.items.length}</h2>
          <Row gutter={[12, 12]}>
            {group.items.map((item) => (
              <Col key={item.id} xs={24} md={12} lg={8}>
                <Card size='small' hoverable onClick={() => navigate(`/code-read/${group.key}`)}>
                  <Card.Meta
                    title={<TitleText text={item[COLLECTIONS[group.key].titleField] || `条目 ${item.id}`} />}
                    description={
                      <div className='code-read-tags-row'>
                        {(item.tags || []).map((tag) => <Tag key={tag}>{tag}</Tag>)}
                      </div>
                    }
                  />
                </Card>
              </Col>
            ))}
          </Row>
        </section>
      ))}
    </div>
  )
}
