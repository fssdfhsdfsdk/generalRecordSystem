import React, { useEffect, useState } from 'react'
import { Card, Col, Row, Skeleton, Statistic, message } from 'antd'
import {
  BookOutlined, ClusterOutlined, ExperimentOutlined, FileTextOutlined,
  NodeIndexOutlined, ProjectOutlined, QuestionCircleOutlined,
} from '@ant-design/icons'
import PageHeader from '../../../components/PageHeader'
import { navigate } from '../../../router'
import codeReadApi from '../api'
import { SECTIONS } from '../codeReadMeta'

const EMPTY = {
  repositories: 0, modules: 0, nodes: 0, sessions: 0, notes: 0,
  questions: 0, open_questions: 0, hypotheses: 0, pending_hypotheses: 0,
  knowledge: 0, topics: 0, relations: 0, tags: 0,
}

export default function OverviewPage() {
  const [stats, setStats] = useState(EMPTY)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    codeReadApi.stats().then((data) => { if (active) setStats({ ...EMPTY, ...data }) })
      .catch((error) => message.error(error.message))
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const metrics = [
    { key: 'repositories', label: '阅读对象', icon: <BookOutlined /> },
    { key: 'modules', label: '模块', icon: <ProjectOutlined /> },
    { key: 'nodes', label: '代码片段', icon: <NodeIndexOutlined /> },
    { key: 'sessions', label: '阅读会话', icon: <FileTextOutlined /> },
    { key: 'open_questions', label: '待解答问题', icon: <QuestionCircleOutlined /> },
    { key: 'pending_hypotheses', label: '待验证假设', icon: <ExperimentOutlined /> },
    { key: 'relations', label: '网络关系', icon: <ClusterOutlined /> },
  ]

  if (loading) return <Skeleton active paragraph={{ rows: 8 }} />

  return (
    <div className='code-read-page'>
      <PageHeader eyebrow='第七子系统' title='代码阅读'
        description='把仓库、模块、代码片段、知识与阅读记录连成一张可回溯的网络。' />
      <Row gutter={[16, 16]} className='code-read-metrics'>
        {metrics.map((item) => (
          <Col key={item.key} xs={12} sm={8} md={6} lg={4}>
            <Card size='small' className='code-read-metric-card' onClick={() => navigate('/code-read')}>
              <Statistic title={item.label} value={stats[item.key] || 0} prefix={item.icon} />
            </Card>
          </Col>
        ))}
      </Row>
      {SECTIONS.map((section) => (
        <section key={section.key} className='code-read-section'>
          <h2>{section.key}</h2>
          <Row gutter={[16, 16]}>
            {section.items.map((key) => {
              const label = {
                repositories: '阅读对象', modules: '模块地图', nodes: '代码片段', sessions: '阅读会话',
                notes: '阅读笔记', questions: '待解答问题', hypotheses: '假设', verifications: '验证与证据',
                phenomena: '现象映射', difficulties: '困难与阻塞', 'test-cases': 'UT 用例',
                knowledge: '知识节点', topics: '主题节点（架构/设计模式）', intents: '意图与目标',
              }[key]
              return (
                <Col key={key} xs={24} sm={12} md={8}>
                  <Card hoverable size='small' onClick={() => navigate(`/code-read/${key}`)}>
                    <Card.Meta title={label} description={`当前 ${stats[key] || 0} 条记录`} />
                  </Card>
                </Col>
              )
            })}
          </Row>
        </section>
      ))}
      <section className='code-read-section'>
        <h2>关系与配置</h2>
        <Row gutter={[16, 16]}>
          {[
            ['repository-relations', '仓库关系'],
            ['node-relations', '代码片段关系'],
            ['network', '网络关系总览'],
            ['tags', '标签管理'],
            ['review-list', '复习清单'],
            ['templates', '模板管理'],
          ].map(([path, label]) => (
            <Col key={path} xs={24} sm={12} md={8}>
              <Card hoverable size='small' onClick={() => navigate(`/code-read/${path}`)}>
                <Card.Meta title={label} />
              </Card>
            </Col>
          ))}
        </Row>
      </section>
    </div>
  )
}
