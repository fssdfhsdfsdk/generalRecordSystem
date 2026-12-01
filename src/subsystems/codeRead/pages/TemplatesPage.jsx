import React, { useEffect, useState } from 'react'
import { Button, Card, Col, Row, Space, Tag, message } from 'antd'
import PageHeader from '../../../components/PageHeader'
import Markdown from '../../../components/Markdown'
import CopyButton from '../components/CopyButton'
import codeReadApi from '../api'
import { templateSeeds } from '../codeReadMeta'

export default function TemplatesPage() {
  const [items, setItems] = useState([])

  const load = () => {
    codeReadApi.list('templates', { limit: 200 })
      .then((data) => setItems(data.items || []))
      .catch((error) => message.error(error.message))
  }
  useEffect(load, [])

  const copy = async (item) => {
    try {
      await codeReadApi.create('templates', {
        name: `${item.name}（副本）`,
        description_md: item.description_md,
        kind: item.kind,
        payload: item.payload,
      })
      message.success('已复制为自定义模板')
      load()
    } catch (error) { message.error(error.message) }
  }

  const display = items.length ? items : templateSeeds

  return (
    <div className='code-read-page'>
      <PageHeader eyebrow='关系与配置' title='模板管理'
        description='系统模板只读；可复制为自定义模板后继续修改。' />
      <Row gutter={[16, 16]}>
        {display.map((item) => (
          <Col key={item.id || item.name} xs={24} md={12} lg={8}>
            <Card size='small' title={item.name}
              extra={
                <Space size='small'>
                  {item.is_system ? <Tag color='gold'>系统</Tag> : <Tag>自定义</Tag>}
                  {item.description_md ? (
                    <CopyButton text={item.description_md} label='复制模板说明原文' />
                  ) : null}
                </Space>
              }
              actions={[<Button key='copy' type='link' onClick={() => copy(item)}>复制为自定义</Button>]}>
              <Markdown value={item.description_md || ''} />
              <pre className='code-read-template-json'>{JSON.stringify(item.payload || {}, null, 2)}</pre>
            </Card>
          </Col>
        ))}
      </Row>
    </div>
  )
}
