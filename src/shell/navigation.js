import { PLAN_TYPES } from '../subsystems/plans/planMeta'

export const RECORDS_PREFIXES = new Set([
  'records',
  'type',
  'tags',
  'tag-search',
  'manage',
  'record-chains',
  'record-chain-types',
])
export const PLANS_PREFIXES = new Set(['plans'])
export const DOCS_PREFIXES = new Set(['docs'])
export const REPOSITORY_PREFIXES = new Set(['repositories'])
export const TOOL_PREFIXES = new Set(['tools'])
export const QK_PREFIXES = new Set(['qk'])
export const CODE_READ_PREFIXES = new Set(['code-read'])

export function subsystemOf(segments) {
  if (!segments.length) return 'home'
  if (RECORDS_PREFIXES.has(segments[0])) return 'records'
  if (PLANS_PREFIXES.has(segments[0])) return 'plans'
  if (DOCS_PREFIXES.has(segments[0])) return 'docs'
  if (REPOSITORY_PREFIXES.has(segments[0])) return 'repositories'
  if (TOOL_PREFIXES.has(segments[0])) return 'tools'
  if (QK_PREFIXES.has(segments[0])) return 'qk'
  if (CODE_READ_PREFIXES.has(segments[0])) return 'code-read'
  return 'unknown'
}

export function planTypeFromSegments(segments) {
  if (segments[0] !== 'plans') return null
  return PLAN_TYPES.find((item) => item.key === segments[1]) || null
}

export function docTypeFromSegments(segments, docTypes = []) {
  if (segments[0] !== 'docs' || segments[1] !== 'type') return null
  return docTypes.find((item) => String(item.id) === segments[2]) || null
}

export function pageTitle(segments, types = [], docTypes = [], chainTypes = []) {
  if (!segments.length) return '主页面'
  if (segments[0] === 'records') return '记录总览'
  if (segments[0] === 'type') {
    const type = types.find((item) => String(item.id) === segments[1])
    return type?.name || '记录'
  }
  if (segments[0] === 'tags') {
    return segments.length > 1 ? '标签筛选' : '标签库'
  }
  if (segments[0] === 'tag-search') return '标签模糊搜索'
  if (segments[0] === 'manage') return '类型管理'
  if (segments[0] === 'record-chains') {
    if (segments[1] === 'type' && segments[2]) {
      const type = chainTypes.find((item) => String(item.id) === segments[2])
      return type?.name || '记录链'
    }
    return '记录链'
  }
  if (segments[0] === 'record-chain-types') return '记录链类型管理'
  if (segments[0] === 'plans') {
    if (segments[1] === 'tag-search') return '计划标签模糊搜索'
    if (segments[1] === 'tags') {
      return segments.length > 2 ? '计划标签筛选' : '计划标签'
    }
    const type = planTypeFromSegments(segments)
    if (type) return type.label
    return '计划总览'
  }
  if (segments[0] === 'docs') {
    if (segments.length === 1) return '书籍与文档'
    if (segments[1] === 'notes') {
      if (segments[2] === 'types') return '笔记类型管理'
      if (segments[2] === 'tag-search') return '笔记标签模糊搜索'
      if (segments[2] === 'tags') {
        return segments.length > 3 ? '笔记标签筛选' : '笔记标签管理'
      }
      return '笔记列表'
    }
    if (segments[1] === 'types') return '文档类型管理'
    if (segments[1] === 'tag-search') return '文档标签模糊搜索'
    if (segments[1] === 'tags') {
      return segments.length > 2 ? '文档标签筛选' : '文档标签管理'
    }
    if (segments[1] === 'new') return '新建文档'
    if (segments[1] === 'type') {
      const type = docTypeFromSegments(segments, docTypes)
      return type?.name || '文档类型'
    }
    if (segments[2] === 'edit') return '编辑文档'
    return '文档内容'
  }
  if (segments[0] === 'repositories') {
    if (segments[1] === 'languages') return '编程语言管理'
    if (segments[1] === 'tag-search') return '仓库标签模糊搜索'
    if (segments[1] === 'tags') return '仓库标签管理'
    return '仓库管理'
  }
  if (segments[0] === 'tools') {
    if (segments[1] === 'platforms') return '支持平台管理'
    if (segments[1] === 'tag-search') return '工具标签模糊搜索'
    if (segments[1] === 'tags') return '工具标签管理'
    return '工具管理'
  }
  if (segments[0] === 'qk') {
    if (segments.length === 1) return '习题与知识管理'
    if (segments[1] === 'questions') return '习题管理'
    if (segments[1] === 'knowledge') return '知识管理'
    if (segments[1] === 'tags') {
      return segments[2] === 'search' ? '标签模糊搜索' : '标签管理'
    }
    if (segments[1] === 'question-relations') return '习题关系管理'
    if (segments[1] === 'knowledge-relations') return '知识关系管理'
    if (segments[1] === 'question-knowledge-relations') return '习题知识关系管理'
    const typeMeta = {
      'question-node-types': '习题节点类型管理',
      'question-domain-types': '习题领域类型管理',
      'knowledge-node-types': '知识节点类型管理',
      'knowledge-domain-types': '知识领域类型管理',
    }
    return typeMeta[segments[1]] || '习题与知识管理'
  }
  if (segments[0] === 'code-read') {
    if (segments.length === 1) return '代码阅读'
    const [second, third] = [segments[1], segments[2]]
    const labels = {
      repositories: '阅读对象', modules: '模块地图', nodes: '代码片段', sessions: '阅读会话',
      notes: '阅读笔记', questions: '待解答问题', hypotheses: '假设', verifications: '验证与证据',
      phenomena: '现象映射', difficulties: '困难与阻塞', 'test-cases': 'UT 用例',
      knowledge: '知识节点', topics: '主题节点', intents: '意图与目标',
      exercises: '习题管理', 'exercise-answers': '我的答案',
      'exercise-ref-answers': '参考答案', 'answer-thoughts': '思维链',
      'exercise-relations': '习题关系管理', 'exercise-knowledge-relations': '习题知识关系管理',
      'repository-relations': '仓库关系', 'module-relations': '模块关系',
      'node-relations': '代码片段关系', 'knowledge-relations': '知识关系',
      'topic-relations': '主题关系', 'cross-relations': '跨实体网络关系', network: '网络关系总览',
      tags: '标签管理', 'tag-search': '标签模糊搜索', 'tag-filter': '标签筛选',
      'review-list': '复习清单', templates: '模板管理', vocab: '词库管理',
    }
    if (second === 'vocab' && third) return `${labels.vocab} · ${third}`
    return labels[second] || '代码阅读'
  }
  return '未找到'
}

export function breadcrumb(segments, types = [], docTypes = [], chainTypes = []) {
  const subsystem = subsystemOf(segments)
  if (subsystem === 'home') return ['拾录', '主页面']
  if (subsystem === 'records') {
    if (segments[0] === 'records') return ['拾录', '通用记录', '记录总览']
    if (segments[0] === 'type') {
      return ['拾录', '通用记录', pageTitle(segments, types, docTypes, chainTypes)]
    }
    if (segments[0] === 'tags') {
      return ['拾录', '通用记录', segments.length > 1 ? '标签筛选' : '标签库']
    }
    if (segments[0] === 'tag-search') return ['拾录', '通用记录', '标签模糊搜索']
    if (segments[0] === 'record-chains') {
      return ['拾录', '通用记录', pageTitle(segments, types, docTypes, chainTypes)]
    }
    if (segments[0] === 'record-chain-types') return ['拾录', '通用记录', '记录链类型管理']
    return ['拾录', '通用记录', '类型管理']
  }
  if (subsystem === 'plans') {
    if (segments[0] === 'plans' && segments.length === 1) {
      return ['拾录', '计划管理', '计划总览']
    }
    if (segments[1] === 'tag-search') return ['拾录', '计划管理', '计划标签模糊搜索']
    if (segments[1] === 'tags') return ['拾录', '计划管理', '计划标签']
    return ['拾录', '计划管理', pageTitle(segments, types, docTypes)]
  }
  if (subsystem === 'docs') {
    if (segments.length === 1) return ['拾录', '书籍与文档', '文档总览']
    if (segments[1] === 'notes') {
      if (segments[2] === 'types') return ['拾录', '书籍与文档', '笔记类型管理']
      if (segments[2] === 'tag-search') {
        return ['拾录', '书籍与文档', '笔记标签模糊搜索']
      }
      if (segments[2] === 'tags') {
        return [
          '拾录',
          '书籍与文档',
          segments.length > 3 ? '笔记标签筛选' : '笔记标签管理',
        ]
      }
      return ['拾录', '书籍与文档', '笔记列表']
    }
    if (segments[1] === 'types') return ['拾录', '书籍与文档', '类型管理']
    if (segments[1] === 'tag-search') {
      return ['拾录', '书籍与文档', '文档标签模糊搜索']
    }
    if (segments[1] === 'tags') {
      return [
        '拾录',
        '书籍与文档',
        segments.length > 2 ? '文档标签筛选' : '标签管理',
      ]
    }
    if (segments[1] === 'type') {
      return ['拾录', '书籍与文档', pageTitle(segments, types, docTypes)]
    }
    if (segments[1] === 'new') return ['拾录', '书籍与文档', '新建文档']
    if (segments[2] === 'edit') return ['拾录', '书籍与文档', '编辑文档']
    return ['拾录', '书籍与文档', '文档内容']
  }
  if (subsystem === 'repositories') {
    return ['拾录', '仓库管理', pageTitle(segments, types, docTypes)]
  }
  if (subsystem === 'tools') {
    return ['拾录', '工具管理', pageTitle(segments, types, docTypes)]
  }
  if (subsystem === 'qk') {
    if (segments.length === 1) return ['拾录', '习题与知识', '子系统总览']
    const section =
      segments[1] === 'questions'
        ? '习题管理'
        : segments[1] === 'knowledge'
          ? '知识管理'
          : segments[1] === 'tags'
            ? '标签管理'
            : '关系与类型管理'
    return ['拾录', '习题与知识', section, pageTitle(segments, types, docTypes)]
  }
  if (subsystem === 'code-read') {
    const second = segments[1]
    const codeSection = [
      'repositories', 'modules', 'nodes', 'sessions',
    ].includes(second)
      ? '代码阅读'
      : [
        'notes', 'questions', 'hypotheses', 'verifications', 'phenomena',
        'difficulties', 'test-cases',
      ].includes(second)
        ? '记录与验证'
        : ['knowledge', 'topics', 'intents', 'review-list', 'tags', 'tag-search', 'tag-filter'].includes(second)
          ? '沉淀与检索'
          : ['exercises', 'exercise-answers', 'exercise-ref-answers', 'answer-thoughts',
            'exercise-relations', 'exercise-knowledge-relations'].includes(second)
            ? '习题管理'
            : '关系与配置'
    return ['拾录', '代码阅读', codeSection, pageTitle(segments, types, docTypes)]
  }
  return ['拾录', '未找到']
}
