import React, { useEffect, useMemo, useState } from 'react'
import { Button, Layout, Menu, Spin, Tooltip } from 'antd'
import {
  BookOutlined,
  CalendarOutlined,
  CodeOutlined,
  DatabaseOutlined,
  ClusterOutlined,
  EditOutlined,
  ExperimentOutlined,
  FileTextOutlined,
  FlagOutlined,
  GithubOutlined,
  HomeOutlined,
  LinkOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  ProjectOutlined,
  QuestionCircleOutlined,
  ReadOutlined,
  SettingOutlined,
  TagsOutlined,
  ToolOutlined,
} from '@ant-design/icons'
import { navigate, parseTags, useRoute } from '../router'
import { useAppData } from './AppDataContext'
import {
  breadcrumb,
  docTypeFromSegments,
  pageTitle,
  planTypeFromSegments,
  subsystemOf,
} from './navigation'
import { typeVisual } from '../subsystems/records/components/TypeIcon'
import { PLAN_TYPES } from '../subsystems/plans/planMeta'
import MainPage from './MainPage'
import DbGroupSwitcher from './DbGroupSwitcher'
import RecordsHomePage from '../subsystems/records/pages/HomePage'
import RecordsPage from '../subsystems/records/pages/RecordsPage'
import RecordChainsPage from '../subsystems/records/pages/RecordChainsPage'
import RecordChainTypesPage from '../subsystems/records/pages/RecordChainTypesPage'
import TagsPage from '../subsystems/records/pages/TagsPage'
import TagFilterPage from '../subsystems/records/pages/TagFilterPage'
import TypesPage from '../subsystems/records/pages/TypesPage'
import PlanOverviewPage from '../subsystems/plans/pages/PlanOverviewPage'
import PlanListPage from '../subsystems/plans/pages/PlanListPage'
import PlanTagsPage from '../subsystems/plans/pages/PlanTagsPage'
import PlanTagFilterPage from '../subsystems/plans/pages/PlanTagFilterPage'
import PlanFuzzyTagPage from '../subsystems/plans/pages/PlanFuzzyTagPage'
import DocsOverviewPage from '../subsystems/docs/pages/DocsOverviewPage'
import DocListPage from '../subsystems/docs/pages/DocListPage'
import DocContentPage from '../subsystems/docs/pages/DocContentPage'
import DocEditPage from '../subsystems/docs/pages/DocEditPage'
import DocTypesPage from '../subsystems/docs/pages/DocTypesPage'
import DocTagsPage from '../subsystems/docs/pages/DocTagsPage'
import NotesListPage from '../subsystems/docs/pages/NotesListPage'
import NoteTagsPage from '../subsystems/docs/pages/NoteTagsPage'
import NoteTypesPage from '../subsystems/docs/pages/NoteTypesPage'
import RepositoryListPage from '../subsystems/repositories/pages/RepositoryListPage'
import RepositoryTagsPage from '../subsystems/repositories/pages/RepositoryTagsPage'
import RepositoryLanguagesPage from '../subsystems/repositories/pages/RepositoryLanguagesPage'
import RepositoryFuzzyTagPage from '../subsystems/repositories/pages/RepositoryFuzzyTagPage'
import ToolListPage from '../subsystems/tools/pages/ToolListPage'
import ToolFuzzyTagPage from '../subsystems/tools/pages/ToolFuzzyTagPage'
import ToolTagsPage from '../subsystems/tools/pages/ToolTagsPage'
import ToolPlatformsPage from '../subsystems/tools/pages/ToolPlatformsPage'
import QkOverviewPage from '../subsystems/qk/pages/QkOverviewPage'
import QuestionListPage from '../subsystems/qk/pages/QuestionListPage'
import KnowledgeListPage from '../subsystems/qk/pages/KnowledgeListPage'
import QkTagsPage from '../subsystems/qk/pages/TagsPage'
import QkTypeManagePage from '../subsystems/qk/pages/TypeManagePage'
import QkRelationManagePage from '../subsystems/qk/pages/RelationManagePage'
import CodeReadOverviewPage from '../subsystems/codeRead/pages/OverviewPage'
import CodeReadListPage from '../subsystems/codeRead/pages/GenericListPage'
import CodeReadRelationsPage from '../subsystems/codeRead/pages/RelationsPage'
import CodeReadNetworkPage from '../subsystems/codeRead/pages/NetworkPage'
import CodeReadTagsPage from '../subsystems/codeRead/pages/TagsPage'
import CodeReadTagFuzzyPage from '../subsystems/codeRead/pages/TagFuzzyPage'
import CodeReadVocabPage from '../subsystems/codeRead/pages/VocabPage'
import CodeReadTemplatesPage from '../subsystems/codeRead/pages/TemplatesPage'
import CodeReadReviewPage from '../subsystems/codeRead/pages/ReviewListPage'
import { COLLECTIONS, VOCAB_KINDS } from '../subsystems/codeRead/codeReadMeta'

const { Sider, Header, Content } = Layout

const CODE_READ_COLLECTION_KEYS = new Set(Object.keys(COLLECTIONS))
const CODE_READ_VOCAB_KEYS = new Set(VOCAB_KINDS.map((item) => item.key))
const CODE_READ_GRAPH_ROUTES = {
  'repository-relations': 'repository',
  'module-relations': 'module',
  'node-relations': 'node',
  'knowledge-relations': 'knowledge',
  'topic-relations': 'topic',
  'exercise-relations': 'exercise',
  'exercise-knowledge-relations': 'exercise_knowledge',
  'cross-relations': 'cross',
}

const CODE_READ_RECORD_SEGMENTS = new Set([
  'notes', 'questions', 'hypotheses', 'verifications', 'phenomena',
  'difficulties', 'test-cases',
])
const CODE_READ_KNOWLEDGE_SEGMENTS = new Set([
  'knowledge', 'topics', 'intents', 'review-list', 'tags', 'tag-search', 'tag-filter',
])
const CODE_READ_EXERCISE_SEGMENTS = new Set([
  'exercises', 'exercise-answers', 'exercise-ref-answers', 'answer-thoughts',
  'exercise-relations', 'exercise-knowledge-relations',
])

const QK_TYPE_KEYS = new Set([
  'question-node-types',
  'question-domain-types',
  'knowledge-node-types',
  'knowledge-domain-types',
])
const QK_GRAPH_KEYS = new Set([
  'question-relations',
  'knowledge-relations',
  'question-knowledge-relations',
])

function parseListParam(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

export default function AppShell() {
  const route = useRoute()
  const { types, typesLoading, docTypes, docTypesLoading, recordChainTypes } =
    useAppData()
  const [mobile, setMobile] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [openKeys, setOpenKeys] = useState([])

  const subsystem = subsystemOf(route.segments)
  const title = pageTitle(route.segments, types, docTypes, recordChainTypes)
  const crumbs = breadcrumb(route.segments, types, docTypes, recordChainTypes)

  useEffect(() => {
    if (mobile) setCollapsed(true)
  }, [route.path, mobile])

  useEffect(() => {
    const width = mobile || collapsed ? 0 : 252
    document.documentElement.style.setProperty('--app-sider-width', `${width}px`)
  }, [mobile, collapsed])

  const selectedKey = useMemo(() => {
    if (route.segments[0] === 'type') return `/type/${route.segments[1]}`
    if (route.segments[0] === 'tags') return '/tags'
    if (route.segments[0] === 'tag-search') return '/tag-search'
    if (route.segments[0] === 'manage') return '/manage'
    if (route.segments[0] === 'record-chains') {
      if (route.segments[1] === 'type' && route.segments[2]) {
        return `/record-chains/type/${route.segments[2]}`
      }
      return '/record-chains'
    }
    if (route.segments[0] === 'record-chain-types') return '/record-chain-types'
    if (route.segments[0] === 'records') return '/records'
    if (route.segments[0] === 'plans') {
      if (route.segments[1] === 'tag-search') return '/plans/tag-search'
      if (route.segments[1] === 'tags') return '/plans/tags'
      const type = planTypeFromSegments(route.segments)
      if (type) return type.path
      return '/plans'
    }
    if (route.segments[0] === 'docs') {
      if (route.segments[1] === 'notes') {
        if (route.segments[2] === 'types') return '/docs/notes/types'
        if (route.segments[2] === 'tag-search') return '/docs/notes/tag-search'
        if (route.segments[2] === 'tags') return '/docs/notes/tags'
        return '/docs/notes'
      }
      if (route.segments[1] === 'types') return '/docs/types'
      if (route.segments[1] === 'tag-search') return '/docs/tag-search'
      if (route.segments[1] === 'tags') return '/docs/tags'
      if (route.segments[1] === 'type') return `/docs/type/${route.segments[2]}`
      return '/docs'
    }
    if (route.segments[0] === 'repositories') {
      if (route.segments[1] === 'languages') return '/repositories/languages'
      if (route.segments[1] === 'tag-search') return '/repositories/tag-search'
      if (route.segments[1] === 'tags') return '/repositories/tags'
      return '/repositories'
    }
    if (route.segments[0] === 'tools') {
      if (route.segments[1] === 'platforms') return '/tools/platforms'
      if (route.segments[1] === 'tag-search') return '/tools/tag-search'
      if (route.segments[1] === 'tags') return '/tools/tags'
      return '/tools'
    }
    if (route.segments[0] === 'qk') {
      const second = route.segments[1]
      if (second && (QK_TYPE_KEYS.has(second) || QK_GRAPH_KEYS.has(second))) {
        return `/qk/${second}`
      }
      if (second === 'tags') return '/qk/tags'
      if (second === 'questions') return '/qk/questions'
      if (second === 'knowledge') return '/qk/knowledge'
      return '/qk'
    }
    if (route.segments[0] === 'code-read') {
      const second = route.segments[1]
      if (second === 'tag-search') return '/code-read/tag-search'
      if (second === 'tag-filter') return '/code-read/tags'
      if (second === 'vocab') return `/code-read/vocab/${route.segments[2]}`
      if (second === 'network' || CODE_READ_GRAPH_ROUTES[second]) return `/code-read/${second}`
      if (CODE_READ_COLLECTION_KEYS.has(second)) return `/code-read/${second}`
      return '/code-read'
    }
    return '/'
  }, [route.segments])

  const codeReadOpenKey = useMemo(() => {
    if (subsystem !== 'code-read') return ''
    const second = route.segments[1]
    if (!second) return ''
    if (second === 'vocab') {
      return String(route.segments[2] || '').startsWith('exercise-')
        ? 'code-read-exercises'
        : 'code-read-relations'
    }
    if (CODE_READ_RECORD_SEGMENTS.has(second)) return 'code-read-records'
    if (CODE_READ_KNOWLEDGE_SEGMENTS.has(second)) return 'code-read-knowledge'
    if (CODE_READ_EXERCISE_SEGMENTS.has(second)) return 'code-read-exercises'
    if (CODE_READ_GRAPH_ROUTES[second] || second === 'network' || second === 'templates') {
      return 'code-read-relations'
    }
    return ''
  }, [subsystem, route.segments])

  const recordChainsOpenKey = useMemo(() => {
    if (subsystem !== 'records') return ''
    return route.segments[0] === 'record-chains' ? 'record-chains-group' : ''
  }, [subsystem, route.segments])

  useEffect(() => {
    if (codeReadOpenKey) setOpenKeys([codeReadOpenKey])
  }, [codeReadOpenKey])

  useEffect(() => {
    if (!recordChainsOpenKey) return
    setOpenKeys((keys) =>
      keys.includes(recordChainsOpenKey) ? keys : [...keys, recordChainsOpenKey],
    )
  }, [recordChainsOpenKey])

  const menuItems = useMemo(() => {
    const items = [
      {
        key: 'home',
        type: 'group',
        label: '入口',
        children: [
          { key: '/', icon: <HomeOutlined />, label: '主页面' },
        ],
      },
    ]

    if (subsystem === 'records') {
      const recordItems = [
        { key: '/records', icon: <BookOutlined />, label: '记录总览' },
      ]
      if (types.length) {
        recordItems.push({
          key: 'record-types',
          type: 'group',
          label: '记录类型',
          children: types.map((type) => {
            const visual = typeVisual(type.name)
            return {
              key: `/type/${type.id}`,
              icon: <span className={`menu-dot type-tone-${visual.tone}`} />,
              label: (
                <span className="menu-type-label">
                  <span className="menu-type-name">{type.name}</span>
                  <span className="menu-type-count">{type.record_count}</span>
                </span>
              ),
            }
          }),
        })
      }
      recordItems.push(
        {
          key: 'record-chains-group',
          icon: <LinkOutlined />,
          label: '记录链',
          children: [
            { key: '/record-chains', icon: <LinkOutlined />, label: '全部记录链' },
            ...recordChainTypes.map((type) => {
              const visual = typeVisual(type.name)
              return {
                key: `/record-chains/type/${type.id}`,
                icon: <span className={`menu-dot type-tone-${visual.tone}`} />,
                label: (
                  <span className="menu-type-label">
                    <span className="menu-type-name">{type.name}</span>
                    <span className="menu-type-count">{type.chain_count}</span>
                  </span>
                ),
              }
            }),
          ],
        },
        { key: '/record-chain-types', icon: <SettingOutlined />, label: '记录链类型' },
        { key: '/tags', icon: <TagsOutlined />, label: '标签库' },
        { key: '/tag-search', icon: <TagsOutlined />, label: '标签模糊搜索' },
        { key: '/manage', icon: <SettingOutlined />, label: '类型管理' },
      )
      items.push({
        key: 'records',
        type: 'group',
        label: '通用记录',
        children: recordItems,
      })
    } else if (subsystem === 'plans') {
      items.push({
        key: 'plans',
        type: 'group',
        label: '计划管理',
        children: [
          {
            key: '/plans',
            icon: <ProjectOutlined />,
            label: '计划总览',
          },
          ...PLAN_TYPES.map((type) => ({
            key: type.path,
            icon: <CalendarOutlined />,
            label: type.label,
          })),
          { key: '/plans/tags', icon: <FlagOutlined />, label: '计划标签' },
          {
            key: '/plans/tag-search',
            icon: <TagsOutlined />,
            label: '标签模糊搜索',
          },
        ],
      })
    } else if (subsystem === 'docs') {
      const docItems = [
        { key: '/docs', icon: <ReadOutlined />, label: '文档总览' },
      ]
      if (docTypes.length) {
        docItems.push({
          key: 'doc-types',
          type: 'group',
          label: '文档类型',
          children: docTypes.map((type) => ({
            key: `/docs/type/${type.id}`,
            icon: <FileTextOutlined />,
            label: (
              <span className="menu-type-label">
                <span className="menu-type-name">{type.name}</span>
                <span className="menu-type-count">{type.document_count}</span>
              </span>
            ),
          })),
        })
      }
      docItems.push(
        { key: '/docs/tags', icon: <TagsOutlined />, label: '文档标签' },
        {
          key: '/docs/tag-search',
          icon: <TagsOutlined />,
          label: '标签模糊搜索',
        },
        { key: '/docs/types', icon: <SettingOutlined />, label: '类型管理' },
      )
      items.push({
        key: 'docs',
        type: 'group',
        label: '书籍与文档',
        children: docItems,
      })
      items.push({
        key: 'doc-notes',
        type: 'group',
        label: '笔记管理',
        children: [
          { key: '/docs/notes', icon: <EditOutlined />, label: '笔记列表' },
          {
            key: '/docs/notes/tags',
            icon: <TagsOutlined />,
            label: '笔记标签',
          },
          {
            key: '/docs/notes/tag-search',
            icon: <TagsOutlined />,
            label: '标签模糊搜索',
          },
          {
            key: '/docs/notes/types',
            icon: <SettingOutlined />,
            label: '类型管理',
          },
        ],
      })
    } else if (subsystem === 'repositories') {
      items.push({
        key: 'repositories',
        type: 'group',
        label: '仓库管理',
        children: [
          {
            key: '/repositories',
            icon: <GithubOutlined />,
            label: '仓库列表',
          },
          {
            key: '/repositories/languages',
            icon: <TagsOutlined />,
            label: '编程语言管理',
          },
          {
            key: '/repositories/tags',
            icon: <TagsOutlined />,
            label: '仓库标签管理',
          },
          {
            key: '/repositories/tag-search',
            icon: <TagsOutlined />,
            label: '标签模糊搜索',
          },
        ],
      })
    } else if (subsystem === 'tools') {
      items.push({
        key: 'tools',
        type: 'group',
        label: '工具管理',
        children: [
          { key: '/tools', icon: <ToolOutlined />, label: '工具列表' },
          {
            key: '/tools/platforms',
            icon: <TagsOutlined />,
            label: '支持平台管理',
          },
          {
            key: '/tools/tags',
            icon: <TagsOutlined />,
            label: '工具标签管理',
          },
          {
            key: '/tools/tag-search',
            icon: <TagsOutlined />,
            label: '标签模糊搜索',
          },
        ],
      })
    } else if (subsystem === 'qk') {
      items.push({
        key: 'qk-questions',
        type: 'group',
        label: '习题管理',
        children: [
          { key: '/qk/questions', icon: <QuestionCircleOutlined />, label: '习题页面' },
          {
            key: '/qk/question-relations',
            icon: <ClusterOutlined />,
            label: '习题关系管理',
          },
          {
            key: '/qk/question-knowledge-relations',
            icon: <LinkOutlined />,
            label: '习题知识关系管理',
          },
          {
            key: '/qk/question-node-types',
            icon: <SettingOutlined />,
            label: '习题节点类型管理',
          },
          {
            key: '/qk/question-domain-types',
            icon: <SettingOutlined />,
            label: '习题领域类型管理',
          },
          { key: '/qk/tags', icon: <TagsOutlined />, label: '习题标签管理' },
          {
            key: '/qk/tags/search',
            icon: <TagsOutlined />,
            label: '习题标签模糊搜索',
          },
        ],
      })
      items.push({
        key: 'qk-knowledge',
        type: 'group',
        label: '知识管理',
        children: [
          { key: '/qk/knowledge', icon: <ReadOutlined />, label: '知识页面' },
          {
            key: '/qk/knowledge-relations',
            icon: <ClusterOutlined />,
            label: '知识关系管理',
          },
          {
            key: '/qk/knowledge-node-types',
            icon: <SettingOutlined />,
            label: '知识节点类型管理',
          },
          {
            key: '/qk/knowledge-domain-types',
            icon: <SettingOutlined />,
            label: '知识领域类型管理',
          },
        ],
      })
      items.push({
        key: 'qk-tags',
        type: 'group',
        label: '标签管理',
        children: [
          { key: '/qk/tags', icon: <TagsOutlined />, label: '标签管理' },
          {
            key: '/qk/tags/search',
            icon: <TagsOutlined />,
            label: '标签模糊搜索',
          },
        ],
      })
    } else if (subsystem === 'code-read') {
      const link = (path, label, icon) => ({ key: `/code-read/${path}`, icon, label })
      items.push({
        key: 'code-read-core',
        type: 'group',
        label: '代码阅读',
        children: [
          link('', '子系统总览', <CodeOutlined />),
          link('repositories', '阅读对象', <BookOutlined />),
          link('modules', '模块地图', <ProjectOutlined />),
          link('nodes', '代码片段', <CodeOutlined />),
          link('sessions', '阅读会话', <CalendarOutlined />),
        ],
      })
      items.push({
        key: 'code-read-records',
        type: 'submenu',
        label: <span><FileTextOutlined /> 记录与验证</span>,
        children: [
          link('notes', '阅读笔记', <FileTextOutlined />),
          link('questions', '待解答问题', <QuestionCircleOutlined />),
          link('hypotheses', '假设', <ExperimentOutlined />),
          link('verifications', '验证与证据', <ExperimentOutlined />),
          link('phenomena', '现象映射', <LinkOutlined />),
          link('difficulties', '困难与阻塞', <FlagOutlined />),
          link('test-cases', 'UT 用例', <ExperimentOutlined />),
        ],
      })
      items.push({
        key: 'code-read-knowledge',
        type: 'submenu',
        label: <span><ReadOutlined /> 沉淀与检索</span>,
        children: [
          link('knowledge', '知识节点', <ReadOutlined />),
          link('topics', '主题节点', <BookOutlined />),
          link('intents', '意图与目标', <EditOutlined />),
          link('review-list', '复习清单', <ReadOutlined />),
          link('tags', '标签管理', <TagsOutlined />),
          link('tag-search', '标签模糊搜索', <TagsOutlined />),
        ],
      })
      items.push({
        key: 'code-read-exercises',
        type: 'submenu',
        label: <span><QuestionCircleOutlined /> 习题管理</span>,
        children: [
          link('exercises', '习题页面', <QuestionCircleOutlined />),
          link('exercise-answers', '我的答案', <EditOutlined />),
          link('exercise-ref-answers', '参考答案', <BookOutlined />),
          link('exercise-relations', '习题关系管理', <ClusterOutlined />),
          link('exercise-knowledge-relations', '习题知识关系管理', <ClusterOutlined />),
          link('vocab/exercise-node-types', '习题节点类型管理', <SettingOutlined />),
          link('vocab/exercise-domain-types', '习题领域类型管理', <SettingOutlined />),
        ],
      })
      items.push({
        key: 'code-read-relations',
        type: 'submenu',
        label: <span><ClusterOutlined /> 关系与配置</span>,
        children: [
          link('repository-relations', '仓库关系', <ClusterOutlined />),
          link('module-relations', '模块关系', <ClusterOutlined />),
          link('node-relations', '代码片段关系', <ClusterOutlined />),
          link('knowledge-relations', '知识关系', <ClusterOutlined />),
          link('topic-relations', '主题关系', <ClusterOutlined />),
          link('cross-relations', '跨实体网络关系', <ClusterOutlined />),
          link('network', '网络关系总览', <ClusterOutlined />),
          link('templates', '模板管理', <SettingOutlined />),
          ...VOCAB_KINDS.filter((item) => !item.key.startsWith('exercise-')).map(
            (item) => link(`vocab/${item.key}`, `${item.label}管理`, <SettingOutlined />),
          ),
        ],
      })
    } else {
      items.push({
        key: 'systems',
        type: 'group',
        label: '子系统',
        children: [
          { key: '/records', icon: <BookOutlined />, label: '通用记录' },
          { key: '/plans', icon: <CalendarOutlined />, label: '计划管理' },
          { key: '/docs', icon: <ReadOutlined />, label: '书籍与文档' },
          {
            key: '/repositories',
            icon: <GithubOutlined />,
            label: '仓库管理',
          },
          { key: '/tools', icon: <ToolOutlined />, label: '工具管理' },
          {
            key: '/qk',
            icon: <ExperimentOutlined />,
            label: '习题与知识管理',
          },
          {
            key: '/code-read',
            icon: <CodeOutlined />,
            label: '代码阅读',
          },
        ],
      })
    }
    return items
  }, [subsystem, types, docTypes, recordChainTypes])

  const renderPage = () => {
    if (!route.segments.length) return <MainPage />
    if (route.segments[0] === 'record-chains') {
      const chainTypeId =
        route.segments[1] === 'type' && route.segments[2] ? route.segments[2] : null
      return (
        <RecordChainsPage
          key={`record-chains:${chainTypeId || 'all'}`}
          initialTypeId={chainTypeId}
        />
      )
    }
    if (route.segments[0] === 'record-chain-types') return <RecordChainTypesPage />
    if (route.segments[0] === 'records') return <RecordsHomePage />
    if (route.segments[0] === 'type' && route.segments[1]) {
      return <RecordsPage key={route.segments[1]} typeId={route.segments[1]} />
    }
    if (route.segments[0] === 'tags') {
      if (route.segments.length > 1) {
        return <TagFilterPage query={route.segments.slice(1).join('/')} />
      }
      return <TagsPage />
    }
    if (route.segments[0] === 'tag-search') {
      const fuzzyQuery = route.segments.slice(1).join('/')
      return (
        <TagFilterPage
          key={`tag-search:${fuzzyQuery}`}
          fuzzy
          query={fuzzyQuery}
        />
      )
    }
    if (route.segments[0] === 'manage') return <TypesPage />
    if (route.segments[0] === 'plans') {
      if (route.segments.length === 1) return <PlanOverviewPage />
      if (route.segments[1] === 'tag-search') {
        const fuzzyQuery = route.segments.slice(2).join('/')
        return (
          <PlanFuzzyTagPage
            key={`plans-tag-search:${fuzzyQuery}`}
            query={fuzzyQuery}
          />
        )
      }
      if (route.segments[1] === 'tags') {
        if (route.segments.length > 2) {
          return <PlanTagFilterPage query={route.segments.slice(2).join('/')} />
        }
        return <PlanTagsPage />
      }
      const type = planTypeFromSegments(route.segments)
      if (type) return <PlanListPage key={type.key} type={type.key} />
    }
    if (route.segments[0] === 'repositories') {
      if (route.segments[1] === 'languages') return <RepositoryLanguagesPage />
      if (route.segments[1] === 'tag-search') {
        const fuzzyQuery = route.segments.slice(2).join('/')
        return (
          <RepositoryFuzzyTagPage
            key={`repositories-tag-search:${fuzzyQuery}`}
            query={fuzzyQuery}
          />
        )
      }
      if (route.segments[1] === 'tags') return <RepositoryTagsPage />
      return (
        <RepositoryListPage
          key={`repositories:${route.query.toString()}`}
          initialTags={parseListParam(route.query.get('tags'))}
          initialLanguages={parseListParam(route.query.get('languages'))}
        />
      )
    }
    if (route.segments[0] === 'tools') {
      if (route.segments[1] === 'platforms') return <ToolPlatformsPage />
      if (route.segments[1] === 'tag-search') {
        const fuzzyQuery = route.segments.slice(2).join('/')
        return (
          <ToolFuzzyTagPage
            key={`tools-tag-search:${fuzzyQuery}`}
            query={fuzzyQuery}
          />
        )
      }
      if (route.segments[1] === 'tags') return <ToolTagsPage />
      return (
        <ToolListPage
          key={`tools:${route.query.toString()}`}
          initialTags={parseListParam(route.query.get('tags'))}
          initialPlatforms={parseListParam(route.query.get('platforms'))}
        />
      )
    }
    if (route.segments[0] === 'docs') {
      if (route.segments.length === 1) return <DocsOverviewPage />
      if (route.segments[1] === 'notes') {
        if (route.segments[2] === 'types') return <NoteTypesPage />
        if (route.segments[2] === 'tag-search') {
          const fuzzyQuery = route.segments.slice(3).join('/')
          return (
            <NotesListPage
              key={`docs-notes-tag-search:${fuzzyQuery}`}
              fuzzyTagMode
              initialTagQ={fuzzyQuery}
            />
          )
        }
        if (route.segments[2] === 'tags') {
          if (route.segments.length > 3) {
            const tagQuery = route.segments.slice(3).join('/')
            return (
              <NotesListPage
                key={`docs-notes-tags:${tagQuery}`}
                tagMode
                initialTags={parseTags(tagQuery)}
              />
            )
          }
          return <NoteTagsPage />
        }
        return (
          <NotesListPage
            key={`docs-notes:${route.query.toString()}`}
            initialDocId={route.query.get('doc_id')}
          />
        )
      }
      if (route.segments[1] === 'types') return <DocTypesPage />
      if (route.segments[1] === 'tag-search') {
        const fuzzyQuery = route.segments.slice(2).join('/')
        return (
          <DocListPage
            key={`docs-tag-search:${fuzzyQuery}`}
            tagMode
            fuzzyTagMode
            initialTagQ={fuzzyQuery}
          />
        )
      }
      if (route.segments[1] === 'tags') {
        if (route.segments.length > 2) {
          const tagQuery = route.segments.slice(2).join('/')
          return (
            <DocListPage
              key={`docs-tags:${tagQuery}`}
              tagMode
              initialTags={parseTags(tagQuery)}
            />
          )
        }
        return <DocTagsPage />
      }
      if (route.segments[1] === 'new') {
        return (
          <DocEditPage
            key={route.query.get('type') || 'new'}
            defaultTypeId={route.query.get('type')}
          />
        )
      }
      if (route.segments[1] === 'type' && route.segments[2]) {
        const type = docTypeFromSegments(route.segments, docTypes)
        if (!docTypesLoading && !type) {
          return (
            <div className="not-found">
              <div className="not-found-code">404</div>
              <h1>文档类型不存在</h1>
              <p>它可能已经被删除，或者地址有误。</p>
              <Button type="primary" onClick={() => navigate('/docs/types')}>
                前往类型管理
              </Button>
            </div>
          )
        }
        return (
          <DocListPage
            key={route.segments[2]}
            typeId={route.segments[2]}
            initialTags={parseTags(route.query.get('tags'))}
          />
        )
      }
      if (route.segments[2] === 'edit' && route.segments[1]) {
        return <DocEditPage key={route.segments[1]} documentId={route.segments[1]} />
      }
      if (route.segments[1]) {
        return <DocContentPage key={route.segments[1]} documentId={route.segments[1]} />
      }
    }
    if (route.segments[0] === 'code-read') {
      const second = route.segments[1]
      if (!second) return <CodeReadOverviewPage />
      if (second === 'tag-search') {
        return (
          <CodeReadTagFuzzyPage
            key={`code-read-tag-search:${route.segments.slice(2).join('/')}`}
            query={route.segments.slice(2).join('/')}
          />
        )
      }
      if (second === 'tag-filter') {
        const keyName = route.query.get('type') || 'nodes'
        return (
          <CodeReadListPage
            key={`code-read-tag-filter:${route.segments.slice(2).join('/')}:${keyName}`}
            collection={CODE_READ_COLLECTION_KEYS.has(keyName) ? keyName : 'nodes'}
            initialTags={parseTags(route.segments.slice(2).join('/'))}
            tagMode
          />
        )
      }
      if (second === 'tags') return <CodeReadTagsPage />
      if (second === 'review-list') return <CodeReadReviewPage />
      if (second === 'templates') return <CodeReadTemplatesPage />
      if (second === 'vocab') {
        const kind = route.segments[2]
        return <CodeReadVocabPage key={kind} kind={CODE_READ_VOCAB_KEYS.has(kind) ? kind : 'layers'} />
      }
      if (second === 'network') return <CodeReadNetworkPage />
      if (CODE_READ_GRAPH_ROUTES[second]) {
        return <CodeReadRelationsPage key={second} graph={CODE_READ_GRAPH_ROUTES[second]} />
      }
      if (CODE_READ_COLLECTION_KEYS.has(second)) {
        return (
          <CodeReadListPage
            key={`${second}:${route.query.toString()}`}
            collection={second}
            initialTags={parseListParam(route.query.get('tags'))}
            initialTagQ={route.query.get('tag_q') || ''}
            tagMode={!!route.query.get('tag_q')}
          />
        )
      }
      return <CodeReadOverviewPage />
    }
    if (route.segments[0] === 'qk') {
      if (route.segments.length === 1) return <QkOverviewPage />
      const second = route.segments[1]
      if (second === 'questions') {
        return (
          <QuestionListPage
            key={`qk-questions:${route.query.toString()}`}
            initialTags={parseListParam(route.query.get('tags'))}
            initialFocus={route.query.get('focus')}
          />
        )
      }
      if (second === 'knowledge') {
        return (
          <KnowledgeListPage
            key={`qk-knowledge:${route.query.toString()}`}
            initialTags={parseListParam(route.query.get('tags'))}
            initialFocus={route.query.get('focus')}
          />
        )
      }
      if (second === 'tags') {
        return (
          <QkTagsPage
            key={`qk-tags:${route.segments.slice(2).join('/')}`}
            initialQuery={route.segments[2] === 'search' ? route.segments.slice(3).join('/') : ''}
          />
        )
      }
      if (QK_TYPE_KEYS.has(second)) {
        return <QkTypeManagePage key={second} category={second} />
      }
      if (QK_GRAPH_KEYS.has(second)) {
        return <QkRelationManagePage key={second} graph={second} />
      }
      return <QkOverviewPage />
    }
    return (
      <div className="not-found">
        <div className="not-found-code">404</div>
        <h1>这里没有内容</h1>
        <p>页面地址可能写错了，或者内容已经被移动。</p>
        <Button type="primary" onClick={() => navigate('/')}>
          回到主页面
        </Button>
      </div>
    )
  }

  const closeMobileMenu = () => {
    if (mobile) setCollapsed(true)
  }

  return (
    <Layout className="app-shell">
      {mobile && !collapsed ? (
        <div className="sider-mask" onClick={() => setCollapsed(true)} />
      ) : null}
      <Sider
        width={252}
        className="app-sider"
        collapsible
        collapsed={collapsed}
        collapsedWidth={0}
        trigger={null}
        breakpoint="lg"
        onBreakpoint={(broken) => {
          setMobile(broken)
          setCollapsed(broken)
        }}
      >
        <div className="sider-inner">
          <button
            type="button"
            className="brand"
            onClick={() => {
              navigate('/')
              closeMobileMenu()
            }}
          >
            <span className="brand-mark">拾</span>
            <span className="brand-copy">
              <span className="brand-name">拾录</span>
              <span className="brand-sub">
                RECORDS · PLANS · DOCS · REPOS · TOOLS · Q/K
              </span>
            </span>
          </button>

          <div className="sider-nav">
            {(typesLoading && subsystem === 'records') ||
            (docTypesLoading && subsystem === 'docs') ? (
              <div className="sider-loading">
                <Spin size="small" />
              </div>
            ) : (
              <Menu
                theme="dark"
                mode="inline"
                selectedKeys={[selectedKey]}
                openKeys={openKeys}
                onOpenChange={setOpenKeys}
                items={menuItems}
                onClick={({ key }) => {
                  if (!key.startsWith('/')) return
                  navigate(key)
                  closeMobileMenu()
                }}
              />
            )}
          </div>

          <div className="sider-footer">
            <div className="sider-footer-row">
              <DatabaseOutlined />
              <span>SQLite · 七库隔离</span>
            </div>
            <div className="sider-footer-meta">
              records.db / plans.db / docs.db / repository.db / tools.db / qk.db
            </div>
          </div>
        </div>
      </Sider>

      <Layout className="app-main">
        <Header className="app-header">
          <div className="header-left">
            <Tooltip title={collapsed ? '展开侧边栏' : '收起侧边栏'}>
              <Button
                className="mobile-menu-button"
                type="text"
                aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'}
                aria-expanded={!collapsed}
                icon={
                  collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />
                }
                onClick={() => setCollapsed((value) => !value)}
              />
            </Tooltip>
            <div className="header-crumb">
              <span className="crumb-root">{crumbs[0]}</span>
              <span className="crumb-slash">/</span>
              {crumbs.length > 2 ? (
                <>
                  <span className="crumb-section">{crumbs[1]}</span>
                  <span className="crumb-slash">/</span>
                </>
              ) : null}
              <span className="crumb-current">
                {crumbs[crumbs.length - 1]}
              </span>
            </div>
          </div>
          <div className="header-right">
            <DbGroupSwitcher compact />
            <Tooltip title="每组都包含 records.db / plans.db / docs.db / repository.db / tools.db / question_and_knowledge.db，组内六库隔离">
              <span className="status-pill">
                <span className="status-dot" />
                六库隔离
              </span>
            </Tooltip>
          </div>
        </Header>

        <Content className="app-content">
          <div className="content-inner">{renderPage()}</div>
        </Content>
      </Layout>
    </Layout>
  )
}
