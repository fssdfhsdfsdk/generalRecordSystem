export const GRAPHS = [
  { key: 'repository', label: '仓库关系', entityType: 'repository' },
  { key: 'module', label: '模块关系', entityType: 'module' },
  { key: 'node', label: '代码片段关系', entityType: 'node' },
  { key: 'knowledge', label: '知识关系', entityType: 'knowledge' },
  { key: 'topic', label: '主题关系', entityType: 'topic' },
  { key: 'exercise', label: '习题关系', entityType: 'exercise' },
  { key: 'exercise_knowledge', label: '习题知识关系', entityType: 'exercise' },
  { key: 'cross', label: '跨实体网络关系', entityType: '' },
]

export const ENTITY_TYPES = {
  repository: '阅读对象',
  module: '模块',
  node: '代码片段',
  knowledge: '知识',
  topic: '主题',
  session: '阅读记录',
  note: '阅读笔记',
  question: '阅读问题',
  hypothesis: '假设',
  verification: '验证与证据',
  test_case: 'UT 用例',
  phenomenon: '现象映射',
  difficulty: '困难与阻塞',
  intent: '意图/目标',
  template: '模板',
  exercise: '习题',
  exercise_answer: '我的答案',
  answer_thought: '思维链',
  exercise_ref_answer: '参考答案',
}

export const VOCAB_KINDS = [
  { key: 'layers', label: '架构层' },
  { key: 'targets', label: '运行时环境' },
  { key: 'granularities', label: '代码级别' },
  { key: 'node-kinds', label: '节点类型' },
  { key: 'note-types', label: '笔记类型' },
  { key: 'knowledge-types', label: '知识类型' },
  { key: 'topic-types', label: '主题类型' },
  { key: 'languages', label: '编程语言' },
  { key: 'exercise-node-types', label: '习题节点类型' },
  { key: 'exercise-domain-types', label: '习题领域类型' },
]

const f = (key, label, type = 'text', extra = {}) => ({ key, label, type, ...extra })
const md = (key, label, section = '核心内容') =>
  f(key, label, 'markdown', { section })

export const COLLECTIONS = {
  repositories: {
    label: '阅读对象', entityType: 'repository', titleField: 'name',
    description: '登记被阅读的仓库、本地路径与分层体系。',
    columns: [
      { key: 'name', label: '名称', link: true },
      { key: 'local_path', label: '本地路径' },
      { key: 'remote_url', label: '远程地址' },
      { key: 'updated_at', label: '更新时间', type: 'date' },
    ],
    filters: [{ key: 'layer_id', label: '架构层', vocab: 'layers' }],
    fields: [
      f('name', '仓库名称', 'text', { required: true, section: '基本信息' }),
      f('local_path', '本地路径', 'text', { section: '基本信息' }),
      f('remote_url', '远程地址', 'text', { section: '基本信息' }),
      f('default_layer_id', '默认架构层', 'vocab', { vocab: 'layers', section: '基本信息' }),
      f('languages', '编程语言', 'vocabMulti', { vocab: 'languages', section: '基本信息' }),
      md('architecture', '分层体系说明'),
      md('description_md', '描述'),
      md('evaluation_md', '评价（优点/缺点）'),
      f('tags', '标签', 'tags', { section: '标签' }),
    ],
  },
  modules: {
    label: '模块地图', entityType: 'module', titleField: 'name',
    description: '按目录、组件与架构层组织源码认知地图。',
    sources: ['repositories', 'modules'],
    columns: [
      { key: 'name', label: '模块', link: true, composite: 'module' },
      { key: 'path', label: '路径' },
      { key: 'layer_id', label: '架构层', vocab: 'layers' },
      { key: 'target_id', label: '运行时', vocab: 'targets' },
      { key: 'mastery', label: '掌握度', type: 'mastery' },
      { key: 'updated_at', label: '更新时间', type: 'date' },
    ],
    filters: [
      { key: 'repository_id', label: '阅读对象', source: 'repositories' },
      { key: 'layer_id', label: '架构层', vocab: 'layers' },
      { key: 'target_id', label: '运行时', vocab: 'targets' },
      { key: 'reading_status', label: '阅读状态', options: [
        { value: 'unread', label: '未阅读' }, { value: 'reading', label: '进行中' },
        { value: 'done', label: '已读完' }, { value: 'reread', label: '需重读' },
      ] },
    ],
    fields: [
      f('repository_id', '所属阅读对象', 'source', { source: 'repositories', required: true, section: '基本信息' }),
      f('parent_id', '父模块', 'source', { source: 'modules', section: '基本信息' }),
      f('name', '模块名称', 'text', { required: true, section: '基本信息' }),
      f('path', '目录路径', 'text', { section: '基本信息' }),
      f('layer_id', '架构层', 'vocab', { vocab: 'layers', section: '基本信息' }),
      f('target_id', '运行时环境', 'vocab', { vocab: 'targets', section: '基本信息' }),
      f('mastery', '掌握度 1-5', 'number', { section: '基本信息' }),
      f('reading_status', '阅读状态', 'select', { section: '基本信息', options: [
        { value: 'unread', label: '未阅读' }, { value: 'reading', label: '进行中' },
        { value: 'done', label: '已读完' }, { value: 'reread', label: '需重读' },
      ] }),
      md('responsibility_md', '职责（功能维度）'),
      md('structure_md', '结构维度'),
      md('intent_md', '意图维度'),
      md('internal_md', '内部意义', '内外与依赖'),
      md('external_md', '外部意义', '内外与依赖'),
      md('dependency_rule_md', '依赖限制', '内外与依赖'),
      md('blackbox_md', '黑盒化接口', '内外与依赖'),
      f('tags', '标签', 'tags', { section: '标签' }),
    ],
  },
  nodes: {
    label: '代码片段', entityType: 'node', titleField: 'name',
    description: '记录函数、接口、结构体等任意粒度的代码节点。',
    columns: [
      { key: 'name', label: '名称', link: true },
      { key: 'repository_id', label: '阅读对象', source: 'repositories' },
      { key: 'module_id', label: '模块名', source: 'modules' },
      { key: 'signature', label: '签名' },
      { key: 'file_path', label: '文件与行号', type: 'location' },
      { key: 'mastery', label: '掌握度', type: 'mastery' },
      { key: 'updated_at', label: '更新时间', type: 'date' },
    ],
    filters: [
      { key: 'repository_id', label: '阅读对象', source: 'repositories' },
      { key: 'module_id', label: '所属模块', source: 'modules' },
      { key: 'granularity_id', label: '代码级别', vocab: 'granularities' },
      { key: 'kind_id', label: '节点类型', vocab: 'node-kinds' },
    ],
    fields: [
      f('repository_id', '所属阅读对象', 'source', { source: 'repositories', required: true, section: '基本信息' }),
      f('module_id', '所属模块', 'source', { source: 'modules', section: '基本信息' }),
      f('granularity_id', '代码级别', 'vocab', { vocab: 'granularities', section: '基本信息' }),
      f('kind_id', '节点类型', 'vocab', { vocab: 'node-kinds', section: '基本信息' }),
      f('name', '名称', 'text', { required: true, section: '基本信息' }),
      f('signature', '签名', 'text', { section: '基本信息' }),
      f('file_path', '文件路径', 'text', { section: '基本信息' }),
      f('line_start', '起始行', 'number', { section: '基本信息' }),
      f('line_end', '结束行', 'number', { section: '基本信息' }),
      f('level', '调用级别 N', 'number', { section: '基本信息' }),
      f('summary', '一句话摘要', 'text', { section: '基本信息' }),
      f('mastery', '掌握度 1-5', 'number', { section: '基本信息' }),
      f('is_key_path', '是否核心路径', 'bool', { section: '基本信息' }),
      md('inputs_md', '输入'),
      md('outputs_md', '输出'),
      md('data_flow_md', '数据流'),
      md('control_flow_md', '控制流'),
      md('boundary_md', '边界条件'),
      md('exception_md', '异常传播'),
      md('resource_md', '资源与并发', '意图与原理'),
      md('purpose_md', '设计目的', '意图与原理'),
      md('principle_md', '原理映射', '意图与原理'),
      md('meaning_md', '意义映射 / 等价物', '意图与原理'),
      md('blackbox_md', '黑盒化结论', '意图与原理'),
      f('tags', '标签', 'tags', { section: '标签' }),
    ],
  },
  sessions: {
    label: '阅读会话', entityType: 'session', titleField: 'title',
    description: '目标驱动的分层阅读 SOP、时间盒与收敛结论。',
    columns: [
      { key: 'title', label: '标题', link: true },
      { key: 'repository_id', label: '阅读对象', source: 'repositories' },
      { key: 'status', label: '状态' },
      { key: 'timebox_minutes', label: '时间盒(分)' },
      { key: 'actual_minutes', label: '实际(分)' },
      { key: 'updated_at', label: '更新时间', type: 'date' },
    ],
    filters: [
      { key: 'repository_id', label: '阅读对象', source: 'repositories' },
      { key: 'status', label: '状态', options: [
        { value: 'planned', label: '计划中' }, { value: 'active', label: '进行中' },
        { value: 'done', label: '已完成' }, { value: 'abandoned', label: '已放弃' },
      ] },
    ],
    fields: [
      f('repository_id', '所属阅读对象', 'source', { source: 'repositories', required: true, section: '基本信息' }),
      f('title', '标题', 'text', { required: true, section: '基本信息' }),
      f('status', '状态', 'select', { section: '基本信息', options: [
        { value: 'planned', label: '计划中' }, { value: 'active', label: '进行中' },
        { value: 'done', label: '已完成' }, { value: 'abandoned', label: '已放弃' },
      ] }),
      f('timebox_minutes', '时间盒（分钟）', 'number', { section: '基本信息' }),
      f('actual_minutes', '实际耗时（分钟）', 'number', { section: '基本信息' }),
      f('strategy', '阅读策略', 'json', { section: '基本信息' }),
      f('objects', '理解对象', 'json', { section: '基本信息' }),
      f('granularity', '阅读粒度', 'json', { section: '基本信息' }),
      md('goal_md', '阅读目标'),
      md('scope_md', '① 定边界', 'SOP 五步'),
      md('entry_md', '② 找入口', 'SOP 五步'),
      md('run_debug_md', '③ 跑通与调试', 'SOP 五步'),
      md('main_path_md', '④ 主干图（Mermaid）', 'SOP 五步'),
      md('dive_md', '⑤ 按需深潜计划', 'SOP 五步'),
      md('relevant_md', '相关清单', '产出与结论'),
      md('irrelevant_md', '无视清单', '产出与结论'),
      md('convergence_md', '收敛程度', '产出与结论'),
      md('conclusion_md', '结论', '产出与结论'),
      f('tags', '标签', 'tags', { section: '标签' }),
    ],
  },
  notes: {
    label: '阅读笔记', entityType: 'note', titleField: 'title',
    columns: [
      { key: 'title', label: '标题', link: true },
      { key: 'location', label: '代码位置' },
      { key: 'updated_at', label: '更新时间', type: 'date' },
    ],
    filters: [
      { key: 'repository_id', label: '阅读对象', source: 'repositories' },
      { key: 'node_id', label: '代码片段', source: 'nodes' },
      { key: 'type_id', label: '笔记类型', vocab: 'note-types' },
      { key: 'is_resolved', label: '是否已解决', options: [
        { value: '1', label: '已解决' }, { value: '0', label: '未解决' },
      ] },
    ],
    fields: [
      f('title', '标题', 'text', { required: true, section: '基本信息' }),
      f('repository_id', '阅读对象', 'source', { source: 'repositories', section: '基本信息' }),
      f('node_id', '代码片段', 'source', { source: 'nodes', section: '基本信息' }),
      f('session_id', '阅读会话', 'source', { source: 'sessions', section: '基本信息' }),
      f('type_id', '笔记类型', 'vocab', { vocab: 'note-types', section: '基本信息' }),
      f('location', '代码位置', 'text', { section: '基本信息' }),
      f('is_resolved', '疑问已解除', 'bool', { section: '基本信息' }),
      md('content_md', '笔记正文（KV / TODRead / UNDORead）'),
      f('tags', '标签', 'tags', { section: '标签' }),
    ],
  },
  questions: {
    label: '待解答问题', entityType: 'question', titleField: 'title',
    columns: [
      { key: 'title', label: '问题', link: true },
      { key: 'status', label: '状态' },
      { key: 'priority', label: '优先级' },
      { key: 'updated_at', label: '更新时间', type: 'date' },
    ],
    filters: [
      { key: 'status', label: '状态', options: [
        { value: 'open', label: '待解答' }, { value: 'answered', label: '已解答' },
        { value: 'abandoned', label: '已放弃' },
      ] },
    ],
    fields: [
      f('title', '标题', 'text', { required: true, section: '基本信息' }),
      f('status', '状态', 'select', { section: '基本信息', options: [
        { value: 'open', label: '待解答' }, { value: 'answered', label: '已解答' },
        { value: 'abandoned', label: '已放弃' },
      ] }),
      f('priority', '优先级 1-5', 'number', { section: '基本信息' }),
      f('repository_id', '阅读对象', 'source', { source: 'repositories', section: '基本信息' }),
      f('node_id', '代码片段', 'source', { source: 'nodes', section: '基本信息' }),
      f('session_id', '阅读会话', 'source', { source: 'sessions', section: '基本信息' }),
      md('question_md', '问题（TODRead）'),
      md('reason_md', '为什么需要弄清'),
      md('answer_md', '解答', '结论'),
      f('undo_mark', '解除标记（UNDORead）', 'text', { section: '结论' }),
      f('tags', '标签', 'tags', { section: '标签' }),
    ],
  },
  hypotheses: {
    label: '假设', entityType: 'hypothesis', titleField: 'statement_md',
    columns: [
      { key: 'statement_md', label: '假设', link: true },
      { key: 'status', label: '状态' },
      { key: 'updated_at', label: '更新时间', type: 'date' },
    ],
    filters: [{ key: 'status', label: '状态', options: [
      { value: 'pending', label: '待验证' }, { value: 'confirmed', label: '成立' },
      { value: 'refuted', label: '推翻' }, { value: 'abandoned', label: '放弃' },
    ] }],
    fields: [
      f('statement_md', '假设陈述', 'text', { required: true, section: '基本信息' }),
      f('status', '状态', 'select', { section: '基本信息', options: [
        { value: 'pending', label: '待验证' }, { value: 'confirmed', label: '成立' },
        { value: 'refuted', label: '推翻' }, { value: 'abandoned', label: '放弃' },
      ] }),
      f('repository_id', '阅读对象', 'source', { source: 'repositories', section: '基本信息' }),
      f('node_id', '代码片段', 'source', { source: 'nodes', section: '基本信息' }),
      f('session_id', '阅读会话', 'source', { source: 'sessions', section: '基本信息' }),
      md('condition_md', '触发条件'),
      f('tags', '标签', 'tags', { section: '标签' }),
    ],
  },
  verifications: {
    label: '验证与证据', entityType: 'verification', titleField: 'title',
    columns: [
      { key: 'title', label: '标题', link: true },
      { key: 'type', label: '证据类型' },
      { key: 'result', label: '结果' },
      { key: 'updated_at', label: '更新时间', type: 'date' },
    ],
    filters: [{ key: 'type', label: '证据类型', options: [
      { value: 'code', label: '代码证据' }, { value: 'debug', label: '调试' },
      { value: 'log', label: '日志' }, { value: 'ut', label: 'UT' },
      { value: 'demo', label: '运行 Demo' }, { value: 'doc', label: '文档' },
      { value: 'git', label: 'Git 历史' }, { value: 'discussion', label: '讨论' },
    ] }],
    fields: [
      f('title', '标题', 'text', { required: true, section: '基本信息' }),
      f('type', '证据类型', 'select', { section: '基本信息', options: [
        { value: 'code', label: '代码证据' }, { value: 'debug', label: '调试' },
        { value: 'log', label: '日志' }, { value: 'ut', label: 'UT' },
        { value: 'demo', label: '运行 Demo' }, { value: 'doc', label: '文档' },
        { value: 'git', label: 'Git 历史' }, { value: 'discussion', label: '讨论' },
      ] }),
      f('result', '结果', 'select', { section: '基本信息', options: [
        { value: 'pass', label: '通过' }, { value: 'fail', label: '失败' },
        { value: 'unknown', label: '未知' },
      ] }),
      f('evidence_location', '证据位置', 'text', { section: '基本信息' }),
      f('hypothesis_id', '关联假设', 'source', { source: 'hypotheses', section: '基本信息' }),
      f('question_id', '关联问题', 'source', { source: 'questions', section: '基本信息' }),
      f('session_id', '阅读会话', 'source', { source: 'sessions', section: '基本信息' }),
      md('content_md', '证据内容'),
      f('tags', '标签', 'tags', { section: '标签' }),
    ],
  },
  'test-cases': {
    label: 'UT 用例', entityType: 'test_case', titleField: 'title',
    columns: [
      { key: 'title', label: '标题', link: true },
      { key: 'level', label: '层级' },
      { key: 'passed', label: '通过', type: 'bool' },
    ],
    filters: [],
    fields: [
      f('title', '标题', 'text', { required: true, section: '基本信息' }),
      f('level', '测试层级', 'select', { section: '基本信息', options: [
        { value: 'stub', label: '打桩' }, { value: 'ut', label: 'UT' },
        { value: 'integration', label: '集成' }, { value: 'e2e', label: '端到端' },
      ] }),
      f('node_id', '代码片段', 'source', { source: 'nodes', section: '基本信息' }),
      f('verification_id', '关联验证', 'source', { source: 'verifications', section: '基本信息' }),
      f('passed', '是否通过', 'bool', { section: '基本信息' }),
      md('arrange_md', 'Arrange'),
      md('act_md', 'Act'),
      md('assert_md', 'Assert'),
      md('expected_md', '预期现象'),
      md('actual_md', '实际现象'),
    ],
  },
  phenomena: {
    label: '现象映射', entityType: 'phenomenon', titleField: 'title',
    columns: [
      { key: 'title', label: '标题', link: true },
      { key: 'level', label: '层级' },
      { key: 'direction', label: '方向' },
    ],
    filters: [],
    fields: [
      f('title', '标题', 'text', { required: true, section: '基本信息' }),
      f('level', '现象层级', 'text', { section: '基本信息' }),
      f('direction', '方向', 'select', { section: '基本信息', options: [
        { value: 'code_to_phenomenon', label: '代码 → 现象' },
        { value: 'phenomenon_to_code', label: '现象 → 代码' },
      ] }),
      f('node_id', '代码片段', 'source', { source: 'nodes', section: '基本信息' }),
      f('session_id', '阅读会话', 'source', { source: 'sessions', section: '基本信息' }),
      md('trigger_md', '触发条件'),
      md('expected_md', '预期现象'),
      md('actual_md', '实际现象'),
      md('related_issue_md', '关联 issue / bug'),
    ],
  },
  difficulties: {
    label: '困难与阻塞', entityType: 'difficulty', titleField: 'title',
    columns: [
      { key: 'title', label: '标题', link: true },
      { key: 'category', label: '分类' },
      { key: 'status', label: '状态' },
      { key: 'recurrence_count', label: '复发次数' },
    ],
    filters: [{ key: 'status', label: '状态', options: [
      { value: 'open', label: '未解决' }, { value: 'resolved', label: '已解决' },
      { value: 'parked', label: '搁置' },
    ] }],
    fields: [
      f('title', '标题', 'text', { required: true, section: '基本信息' }),
      f('category', '分类', 'text', { section: '基本信息' }),
      f('status', '状态', 'select', { section: '基本信息', options: [
        { value: 'open', label: '未解决' }, { value: 'resolved', label: '已解决' },
        { value: 'parked', label: '搁置' },
      ] }),
      f('recurrence_count', '复发次数', 'number', { section: '基本信息' }),
      f('node_id', '代码片段', 'source', { source: 'nodes', section: '基本信息' }),
      md('description_md', '困难描述'),
      md('strategy_md', '应对策略', '处理'),
      md('resolution_md', '解决结论', '处理'),
    ],
  },
  knowledge: {
    label: '知识节点', entityType: 'knowledge', titleField: 'title',
    columns: [
      { key: 'title', label: '标题', link: true },
      { key: 'summary', label: '一句话摘要' },
      { key: 'difficulty', label: '难度' },
      { key: 'updated_at', label: '更新时间', type: 'date' },
    ],
    filters: [
      { key: 'type_id', label: '知识类型', vocab: 'knowledge-types' },
      { key: 'difficulty', label: '难度', options: [1, 2, 3, 4, 5].map((v) => ({ value: v, label: String(v) })) },
    ],
    fields: [
      f('title', '标题', 'text', { required: true, section: '基本信息' }),
      f('summary', '一句话摘要', 'text', { section: '基本信息' }),
      f('difficulty', '难度 1-5', 'number', { section: '基本信息' }),
      f('type_id', '知识类型', 'vocab', { vocab: 'knowledge-types', section: '基本信息' }),
      md('content_md', '知识正文'),
      md('understanding_md', '我的理解'),
      md('reference_sources_md', '参考来源'),
      f('tags', '标签', 'tags', { section: '标签' }),
    ],
  },
  topics: {
    label: '主题节点', entityType: 'topic', titleField: 'title',
    description: '架构、设计模式、算法、原理等可参与网络关系的主题实体。',
    columns: [
      { key: 'title', label: '标题', link: true },
      { key: 'summary', label: '摘要' },
      { key: 'updated_at', label: '更新时间', type: 'date' },
    ],
    filters: [
      { key: 'repository_id', label: '阅读对象', source: 'repositories' },
      { key: 'type_id', label: '主题类型', vocab: 'topic-types' },
    ],
    fields: [
      f('title', '标题', 'text', { required: true, section: '基本信息' }),
      f('summary', '一句话摘要', 'text', { section: '基本信息' }),
      f('type_id', '主题类型', 'vocab', { vocab: 'topic-types', section: '基本信息' }),
      f('repository_id', '阅读对象', 'source', { source: 'repositories', section: '基本信息' }),
      md('content_md', '主题正文'),
      md('understanding_md', '我的理解'),
      md('reference_sources_md', '参考来源'),
      f('tags', '标签', 'tags', { section: '标签' }),
    ],
  },
  intents: {
    label: '意图与目标', entityType: 'intent', titleField: 'title',
    columns: [
      { key: 'title', label: '标题', link: true },
      { key: 'kind', label: '类型' },
      { key: 'updated_at', label: '更新时间', type: 'date' },
    ],
    filters: [{ key: 'kind', label: '类型', options: [
      { value: 'intent', label: '设计意图' }, { value: 'goal', label: '阅读目标' },
      { value: 'constraint', label: '隐含约束' }, { value: 'tradeoff', label: '权衡取舍' },
      { value: 'why', label: '为什么这样写' },
    ] }],
    fields: [
      f('title', '标题', 'text', { required: true, section: '基本信息' }),
      f('kind', '类型', 'select', { section: '基本信息', options: [
        { value: 'intent', label: '设计意图' }, { value: 'goal', label: '阅读目标' },
        { value: 'constraint', label: '隐含约束' }, { value: 'tradeoff', label: '权衡取舍' },
        { value: 'why', label: '为什么这样写' },
      ] }),
      f('repository_id', '阅读对象', 'source', { source: 'repositories', section: '基本信息' }),
      f('session_id', '阅读会话', 'source', { source: 'sessions', section: '基本信息' }),
      md('content_md', '内容'),
      f('tags', '标签', 'tags', { section: '标签' }),
    ],
  },
  exercises: {
    label: '习题', entityType: 'exercise', titleField: 'title',
    description: '从习题与知识管理复制的习题模型：题干、我的答案历史与思维链、参考答案；知识节点复用代码阅读已有知识。',
    columns: [
      { key: 'title', label: '标题', link: true },
      { key: 'node_type_id', label: '节点类型', vocab: 'exercise-node-types' },
      { key: 'domain_type_id', label: '领域类型', vocab: 'exercise-domain-types' },
      { key: 'difficulty', label: '难度' },
      { key: 'updated_at', label: '更新时间', type: 'date' },
    ],
    filters: [
      { key: 'repository_id', label: '阅读对象', source: 'repositories' },
      { key: 'node_type_id', label: '节点类型', vocab: 'exercise-node-types' },
      { key: 'domain_type_id', label: '领域类型', vocab: 'exercise-domain-types' },
      { key: 'difficulty', label: '难度', options: [1, 2, 3, 4, 5].map((v) => ({ value: v, label: String(v) })) },
    ],
    fields: [
      f('title', '标题', 'text', { required: true, section: '基本信息' }),
      f('node_type_id', '节点类型', 'vocab', { vocab: 'exercise-node-types', section: '基本信息' }),
      f('domain_type_id', '领域类型', 'vocab', { vocab: 'exercise-domain-types', section: '基本信息' }),
      f('difficulty', '难度 1-5', 'number', { section: '基本信息' }),
      f('repository_id', '阅读对象', 'source', { source: 'repositories', section: '基本信息' }),
      md('question_md', '题目'),
      f('tags', '标签', 'tags', { section: '标签' }),
    ],
    childPanels: [
      { collection: 'exercise-answers', parentKey: 'exercise_id', label: '我的答案' },
      { collection: 'exercise-ref-answers', parentKey: 'exercise_id', label: '参考答案' },
    ],
  },
  'exercise-answers': {
    label: '我的答案', entityType: 'exercise_answer', titleField: 'title',
    columns: [
      { key: 'title', label: '标题', link: true },
      { key: 'answer_status', label: '答案状态' },
      { key: 'updated_at', label: '更新时间', type: 'date' },
    ],
    filters: [
      { key: 'exercise_id', label: '所属习题', source: 'exercises' },
      { key: 'answer_status', label: '答案状态', options: [
        { value: 'correct', label: '正确' }, { value: 'wrong', label: '错误' },
        { value: 'unknown', label: '未知' },
      ] },
    ],
    fields: [
      f('exercise_id', '所属习题', 'source', { source: 'exercises', required: true, section: '基本信息' }),
      f('title', '标题', 'text', { required: true, section: '基本信息' }),
      f('answer_status', '答案状态', 'select', { section: '基本信息', options: [
        { value: 'correct', label: '正确' }, { value: 'wrong', label: '错误' },
        { value: 'unknown', label: '未知' },
      ] }),
      md('answer_md', '我的答案'),
      f('tags', '标签', 'tags', { section: '标签' }),
    ],
    childPanels: [
      { collection: 'answer-thoughts', parentKey: 'answer_id', label: '思维链' },
    ],
  },
  'answer-thoughts': {
    label: '思维链', entityType: 'answer_thought', titleField: 'title',
    columns: [
      { key: 'title', label: '标题', link: true },
      { key: 'updated_at', label: '更新时间', type: 'date' },
    ],
    filters: [{ key: 'answer_id', label: '所属答案', source: 'exercise-answers' }],
    fields: [
      f('answer_id', '所属答案', 'source', { source: 'exercise-answers', required: true, section: '基本信息' }),
      f('title', '标题', 'text', { required: true, section: '基本信息' }),
      md('thought_md', '我的思考'),
      f('tags', '标签', 'tags', { section: '标签' }),
    ],
  },
  'exercise-ref-answers': {
    label: '参考答案', entityType: 'exercise_ref_answer', titleField: 'title',
    columns: [
      { key: 'title', label: '标题', link: true },
      { key: 'updated_at', label: '更新时间', type: 'date' },
    ],
    filters: [{ key: 'exercise_id', label: '所属习题', source: 'exercises' }],
    fields: [
      f('exercise_id', '所属习题', 'source', { source: 'exercises', required: true, section: '基本信息' }),
      f('title', '标题', 'text', { required: true, section: '基本信息' }),
      md('ref_answer_md', '参考答案'),
      md('my_thought_md', '我的想法'),
      f('tags', '标签', 'tags', { section: '标签' }),
    ],
  },
}

export const SECTIONS = [
  { key: '代码阅读', items: ['repositories', 'modules', 'nodes', 'sessions'] },
  { key: '记录与验证', items: ['notes', 'questions', 'hypotheses', 'verifications', 'phenomena', 'difficulties', 'test-cases'] },
  { key: '沉淀与检索', items: ['knowledge', 'topics', 'intents'] },
  { key: '习题管理', items: ['exercises', 'exercise-answers', 'exercise-ref-answers', 'answer-thoughts'] },
]

export const templateSeeds = [
  { name: '五步阅读 SOP', kind: 'session_sop', payload: {
    steps: ['定边界', '找入口', '跑通并调试', '画主干图', '按需深潜'],
  } },
  { name: '分层架构（VS Code 示例）', kind: 'architecture', payload: {
    layers: ['base', 'platform', 'editor', 'workbench', 'code'],
    targets: ['common', 'browser', 'node', 'electron-sandbox', 'electron-main'],
  } },
  { name: '输入输出笔记规范', kind: 'note_spec', payload: { skeleton: '描述：\n参数：\n外部：\n返回值：\n并发：\n测试场景：' } },
  { name: '化栈为面', kind: 'note_spec', payload: { skeleton: '组件清单：\n组件 I/O：\n白盒内部原理：\n依赖耦合：' } },
]

export function collectionMeta(key) {
  return COLLECTIONS[key] || null
}

export function collectionForEntityType(entityType) {
  return Object.keys(COLLECTIONS).find(
    (key) => COLLECTIONS[key].entityType === entityType,
  ) || null
}

export const RELATION_ENTITY_TYPES = new Set(
  Object.values(COLLECTIONS)
    .map((item) => item.entityType)
    .filter((type) => type && type !== 'template'),
)

export function hasRelations(entityType) {
  return RELATION_ENTITY_TYPES.has(entityType)
}

export function graphMeta(key) {
  return GRAPHS.find((item) => item.key === key) || GRAPHS[GRAPHS.length - 1]
}
