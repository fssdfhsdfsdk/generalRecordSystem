"""代码阅读记录系统数据层。

所有表都位于独立的 code_read.db 中，不与其他子系统共享外键。
实体使用注册表 + 通用 CRUD 实现；关系网络使用一张边表 + 按图区分的关系类型表。
"""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path

from ..common import (
    MAX_TAGS,
    ApiError,
    as_int,
    db_session,
    like_pattern,
    now_text,
    optional_text,
    parse_tag_filter,
    unique_tags,
)

GRAPHS = (
    "repository", "module", "node", "knowledge", "topic", "cross",
    "exercise", "exercise_knowledge",
)
GRAPH_TYPES = {
    "repository": ("repository", "repository"),
    "module": ("module", "module"),
    "node": ("node", "node"),
    "knowledge": ("knowledge", "knowledge"),
    "topic": ("topic", "topic"),
    "exercise": ("exercise", "exercise"),
    "exercise_knowledge": ("exercise", "knowledge"),
}

VOCAB = {
    "layers": ("cr_layers", "架构层"),
    "targets": ("cr_targets", "运行时环境"),
    "granularities": ("cr_granularities", "代码级别"),
    "node-kinds": ("cr_node_kinds", "节点类型"),
    "note-types": ("cr_note_types", "笔记类型"),
    "knowledge-types": ("cr_knowledge_types", "知识类型"),
    "topic-types": ("cr_topic_types", "主题类型"),
    "languages": ("cr_repo_languages", "编程语言"),
    "exercise-node-types": ("cr_exercise_node_types", "习题节点类型"),
    "exercise-domain-types": ("cr_exercise_domain_types", "习题领域类型"),
}

VOCAB_TABLES = tuple(table for table, _ in VOCAB.values()) + ("cr_repo_languages",)


def _vocab_sql(table: str) -> str:
    return f"""CREATE TABLE IF NOT EXISTS {table} (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL COLLATE NOCASE UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_system INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);"""


SCHEMA_SQL = "\n".join(
    [_vocab_sql(table) for table in VOCAB_TABLES]
    + [
        """CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_repositories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    local_path TEXT NOT NULL DEFAULT '',
    remote_url TEXT NOT NULL DEFAULT '',
    architecture TEXT NOT NULL DEFAULT '',
    description_md TEXT NOT NULL DEFAULT '',
    evaluation_md TEXT NOT NULL DEFAULT '',
    default_layer_id INTEGER REFERENCES cr_layers(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_resources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_type TEXT NOT NULL DEFAULT 'repository',
    owner_id INTEGER NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0
);""",
        """CREATE TABLE IF NOT EXISTS cr_repo_language_links (
    repository_id INTEGER NOT NULL REFERENCES cr_repositories(id) ON DELETE CASCADE,
    language_id INTEGER NOT NULL REFERENCES cr_repo_languages(id) ON DELETE CASCADE,
    PRIMARY KEY (repository_id, language_id)
);""",
        """CREATE TABLE IF NOT EXISTS cr_modules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repository_id INTEGER NOT NULL REFERENCES cr_repositories(id) ON DELETE CASCADE,
    parent_id INTEGER REFERENCES cr_modules(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    path TEXT NOT NULL DEFAULT '',
    layer_id INTEGER REFERENCES cr_layers(id) ON DELETE SET NULL,
    target_id INTEGER REFERENCES cr_targets(id) ON DELETE SET NULL,
    responsibility_md TEXT NOT NULL DEFAULT '',
    structure_md TEXT NOT NULL DEFAULT '',
    intent_md TEXT NOT NULL DEFAULT '',
    internal_md TEXT NOT NULL DEFAULT '',
    external_md TEXT NOT NULL DEFAULT '',
    dependency_rule_md TEXT NOT NULL DEFAULT '',
    blackbox_md TEXT NOT NULL DEFAULT '',
    mastery INTEGER NOT NULL DEFAULT 1,
    reading_status TEXT NOT NULL DEFAULT 'unread',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_nodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repository_id INTEGER NOT NULL REFERENCES cr_repositories(id) ON DELETE CASCADE,
    module_id INTEGER REFERENCES cr_modules(id) ON DELETE SET NULL,
    granularity_id INTEGER REFERENCES cr_granularities(id) ON DELETE SET NULL,
    kind_id INTEGER REFERENCES cr_node_kinds(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    signature TEXT NOT NULL DEFAULT '',
    file_path TEXT NOT NULL DEFAULT '',
    line_start INTEGER NOT NULL DEFAULT 0,
    line_end INTEGER NOT NULL DEFAULT 0,
    level INTEGER NOT NULL DEFAULT 0,
    summary TEXT NOT NULL DEFAULT '',
    inputs_md TEXT NOT NULL DEFAULT '',
    outputs_md TEXT NOT NULL DEFAULT '',
    data_flow_md TEXT NOT NULL DEFAULT '',
    control_flow_md TEXT NOT NULL DEFAULT '',
    boundary_md TEXT NOT NULL DEFAULT '',
    exception_md TEXT NOT NULL DEFAULT '',
    resource_md TEXT NOT NULL DEFAULT '',
    purpose_md TEXT NOT NULL DEFAULT '',
    principle_md TEXT NOT NULL DEFAULT '',
    meaning_md TEXT NOT NULL DEFAULT '',
    blackbox_md TEXT NOT NULL DEFAULT '',
    mastery INTEGER NOT NULL DEFAULT 1,
    is_key_path INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repository_id INTEGER NOT NULL REFERENCES cr_repositories(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    goal_md TEXT NOT NULL DEFAULT '',
    strategy TEXT NOT NULL DEFAULT '[]',
    objects TEXT NOT NULL DEFAULT '[]',
    granularity TEXT NOT NULL DEFAULT '[]',
    timebox_minutes INTEGER NOT NULL DEFAULT 0,
    actual_minutes REAL NOT NULL DEFAULT 0,
    scope_md TEXT NOT NULL DEFAULT '',
    entry_md TEXT NOT NULL DEFAULT '',
    run_debug_md TEXT NOT NULL DEFAULT '',
    main_path_md TEXT NOT NULL DEFAULT '',
    relevant_md TEXT NOT NULL DEFAULT '',
    irrelevant_md TEXT NOT NULL DEFAULT '',
    dive_md TEXT NOT NULL DEFAULT '',
    convergence_md TEXT NOT NULL DEFAULT '',
    conclusion_md TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'planned',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_session_nodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL REFERENCES cr_sessions(id) ON DELETE CASCADE,
    node_id INTEGER NOT NULL REFERENCES cr_nodes(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT '主干',
    note_md TEXT NOT NULL DEFAULT '',
    UNIQUE(session_id, node_id)
);""",
        """CREATE TABLE IF NOT EXISTS cr_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repository_id INTEGER REFERENCES cr_repositories(id) ON DELETE CASCADE,
    module_id INTEGER REFERENCES cr_modules(id) ON DELETE SET NULL,
    node_id INTEGER REFERENCES cr_nodes(id) ON DELETE SET NULL,
    session_id INTEGER REFERENCES cr_sessions(id) ON DELETE SET NULL,
    type_id INTEGER REFERENCES cr_note_types(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    content_md TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    is_resolved INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repository_id INTEGER REFERENCES cr_repositories(id) ON DELETE CASCADE,
    node_id INTEGER REFERENCES cr_nodes(id) ON DELETE SET NULL,
    session_id INTEGER REFERENCES cr_sessions(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    question_md TEXT NOT NULL DEFAULT '',
    reason_md TEXT NOT NULL DEFAULT '',
    priority INTEGER NOT NULL DEFAULT 3,
    status TEXT NOT NULL DEFAULT 'open',
    answer_md TEXT NOT NULL DEFAULT '',
    undo_mark TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_hypotheses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repository_id INTEGER REFERENCES cr_repositories(id) ON DELETE CASCADE,
    node_id INTEGER REFERENCES cr_nodes(id) ON DELETE SET NULL,
    session_id INTEGER REFERENCES cr_sessions(id) ON DELETE SET NULL,
    statement_md TEXT NOT NULL,
    condition_md TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_verifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repository_id INTEGER REFERENCES cr_repositories(id) ON DELETE CASCADE,
    session_id INTEGER REFERENCES cr_sessions(id) ON DELETE SET NULL,
    hypothesis_id INTEGER REFERENCES cr_hypotheses(id) ON DELETE SET NULL,
    question_id INTEGER REFERENCES cr_questions(id) ON DELETE SET NULL,
    type TEXT NOT NULL DEFAULT 'code',
    title TEXT NOT NULL,
    content_md TEXT NOT NULL DEFAULT '',
    evidence_location TEXT NOT NULL DEFAULT '',
    result TEXT NOT NULL DEFAULT 'unknown',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_test_cases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repository_id INTEGER REFERENCES cr_repositories(id) ON DELETE CASCADE,
    node_id INTEGER REFERENCES cr_nodes(id) ON DELETE SET NULL,
    verification_id INTEGER REFERENCES cr_verifications(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    level TEXT NOT NULL DEFAULT 'ut',
    arrange_md TEXT NOT NULL DEFAULT '',
    act_md TEXT NOT NULL DEFAULT '',
    assert_md TEXT NOT NULL DEFAULT '',
    expected_md TEXT NOT NULL DEFAULT '',
    actual_md TEXT NOT NULL DEFAULT '',
    passed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_phenomena (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repository_id INTEGER REFERENCES cr_repositories(id) ON DELETE CASCADE,
    node_id INTEGER REFERENCES cr_nodes(id) ON DELETE SET NULL,
    session_id INTEGER REFERENCES cr_sessions(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    trigger_md TEXT NOT NULL DEFAULT '',
    expected_md TEXT NOT NULL DEFAULT '',
    actual_md TEXT NOT NULL DEFAULT '',
    level TEXT NOT NULL DEFAULT '片段',
    direction TEXT NOT NULL DEFAULT 'code_to_phenomenon',
    related_issue_md TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_difficulties (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repository_id INTEGER REFERENCES cr_repositories(id) ON DELETE CASCADE,
    node_id INTEGER REFERENCES cr_nodes(id) ON DELETE SET NULL,
    session_id INTEGER REFERENCES cr_sessions(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description_md TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT '意义不明',
    strategy_md TEXT NOT NULL DEFAULT '',
    resolution_md TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    recurrence_count INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_knowledge (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    content_md TEXT NOT NULL DEFAULT '',
    understanding_md TEXT NOT NULL DEFAULT '',
    reference_sources_md TEXT NOT NULL DEFAULT '',
    difficulty INTEGER NOT NULL DEFAULT 1,
    type_id INTEGER REFERENCES cr_knowledge_types(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_topics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repository_id INTEGER REFERENCES cr_repositories(id) ON DELETE CASCADE,
    type_id INTEGER REFERENCES cr_topic_types(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    content_md TEXT NOT NULL DEFAULT '',
    understanding_md TEXT NOT NULL DEFAULT '',
    reference_sources_md TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_intents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repository_id INTEGER REFERENCES cr_repositories(id) ON DELETE CASCADE,
    session_id INTEGER REFERENCES cr_sessions(id) ON DELETE SET NULL,
    kind TEXT NOT NULL DEFAULT 'intent',
    title TEXT NOT NULL,
    content_md TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description_md TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'session_sop',
    payload TEXT NOT NULL DEFAULT '{}',
    is_system INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    created_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_tag_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT NOT NULL,
    entity_id INTEGER NOT NULL,
    tag_id INTEGER NOT NULL REFERENCES cr_tags(id) ON DELETE CASCADE,
    UNIQUE(entity_type, entity_id, tag_id)
);""",
        """CREATE TABLE IF NOT EXISTS cr_relation_types (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    graph_code TEXT NOT NULL,
    code TEXT NOT NULL COLLATE NOCASE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    allowed_source_types TEXT NOT NULL DEFAULT '[]',
    allowed_target_types TEXT NOT NULL DEFAULT '[]',
    is_directed INTEGER NOT NULL DEFAULT 1,
    forward_label TEXT NOT NULL DEFAULT '',
    reverse_label TEXT NOT NULL DEFAULT '',
    allow_cycle INTEGER NOT NULL DEFAULT 1,
    is_system INTEGER NOT NULL DEFAULT 0,
    visual_config TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    UNIQUE(graph_code, code)
);""",
        """CREATE TABLE IF NOT EXISTS cr_relations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    graph_code TEXT NOT NULL,
    source_type TEXT NOT NULL,
    source_id INTEGER NOT NULL,
    target_type TEXT NOT NULL,
    target_id INTEGER NOT NULL,
    relation_type_id INTEGER NOT NULL REFERENCES cr_relation_types(id) ON DELETE CASCADE,
    properties TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    UNIQUE(graph_code, source_type, source_id, target_type, target_id, relation_type_id)
);""",
        """CREATE TABLE IF NOT EXISTS cr_exercises (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repository_id INTEGER REFERENCES cr_repositories(id) ON DELETE CASCADE,
    node_type_id INTEGER REFERENCES cr_exercise_node_types(id) ON DELETE SET NULL,
    domain_type_id INTEGER REFERENCES cr_exercise_domain_types(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    question_md TEXT NOT NULL DEFAULT '',
    difficulty INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_exercise_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exercise_id INTEGER NOT NULL REFERENCES cr_exercises(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    answer_status TEXT NOT NULL DEFAULT 'unknown',
    answer_md TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_answer_thoughts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    answer_id INTEGER NOT NULL REFERENCES cr_exercise_answers(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    thought_md TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE TABLE IF NOT EXISTS cr_exercise_ref_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exercise_id INTEGER NOT NULL REFERENCES cr_exercises(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    ref_answer_md TEXT NOT NULL DEFAULT '',
    my_thought_md TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);""",
        """CREATE INDEX IF NOT EXISTS idx_cr_tag_links_entity ON cr_tag_links(entity_type, entity_id);""",
        """CREATE INDEX IF NOT EXISTS idx_cr_relations_source ON cr_relations(source_type, source_id);""",
        """CREATE INDEX IF NOT EXISTS idx_cr_relations_target ON cr_relations(target_type, target_id);""",
    ]
)


def F(kind="text", required=False, maximum=100000, default=""):
    return {"kind": kind, "required": required, "maximum": maximum, "default": default}


T = lambda maximum=100000: F("text", False, maximum, "")
RT = lambda maximum=255: F("text", True, maximum, "")
I = lambda: F("int", False, 0, None)
N = lambda: F("number", False, 0, None)
J = lambda: F("json", False, 0, [])
B = lambda: F("bool", False, 0, None)

ENTITY_TABLE_BY_TYPE = {
    "repository": "cr_repositories",
    "module": "cr_modules",
    "node": "cr_nodes",
    "session": "cr_sessions",
    "note": "cr_notes",
    "question": "cr_questions",
    "hypothesis": "cr_hypotheses",
    "verification": "cr_verifications",
    "test_case": "cr_test_cases",
    "phenomenon": "cr_phenomena",
    "difficulty": "cr_difficulties",
    "knowledge": "cr_knowledge",
    "topic": "cr_topics",
    "intent": "cr_intents",
    "template": "cr_templates",
    "exercise": "cr_exercises",
    "exercise_answer": "cr_exercise_answers",
    "answer_thought": "cr_answer_thoughts",
    "exercise_ref_answer": "cr_exercise_ref_answers",
}

ENTITIES = {
    "repositories": {
        "table": "cr_repositories", "label": "阅读对象", "type": "repository",
        "title": ["name", "local_path", "remote_url"],
        "content": ["architecture", "description_md", "evaluation_md"],
        "filters": {"layer_id": "default_layer_id"},
        "fields": {
            "name": RT(200), "local_path": T(1000), "remote_url": T(1000),
            "architecture": T(2000), "description_md": T(), "evaluation_md": T(),
            "default_layer_id": I(), "languages": J(),
        },
        "tags": True,
    },
    "modules": {
        "table": "cr_modules", "label": "模块", "type": "module",
        "title": ["name", "path"],
        "content": ["responsibility_md", "structure_md", "intent_md", "internal_md",
                    "external_md", "dependency_rule_md", "blackbox_md"],
        "filters": {"repository_id": "repository_id", "parent_id": "parent_id",
                    "layer_id": "layer_id", "target_id": "target_id",
                    "reading_status": "reading_status", "status": "reading_status"},
        "ranges": {"mastery_min": ("mastery", ">="), "mastery_max": ("mastery", "<=")},
        "fields": {
            "repository_id": F("int", True, 0, 0), "parent_id": I(), "name": RT(200),
            "path": T(1000), "layer_id": I(), "target_id": I(),
            "responsibility_md": T(), "structure_md": T(), "intent_md": T(),
            "internal_md": T(), "external_md": T(), "dependency_rule_md": T(),
            "blackbox_md": T(), "mastery": I(), "reading_status": T(40),
        },
        "tags": True,
    },
    "nodes": {
        "table": "cr_nodes", "label": "代码节点", "type": "node",
        "title": ["name", "signature", "summary", "file_path"],
        "content": ["inputs_md", "outputs_md", "data_flow_md", "control_flow_md",
                    "boundary_md", "exception_md", "resource_md", "purpose_md",
                    "principle_md", "meaning_md", "blackbox_md"],
        "filters": {"repository_id": "repository_id", "module_id": "module_id",
                    "granularity_id": "granularity_id", "kind_id": "kind_id",
                    "level": "level"},
        "ranges": {"mastery_min": ("mastery", ">="), "mastery_max": ("mastery", "<=")},
        "bools": {"is_key_path": "is_key_path"},
        "fields": {
            "repository_id": F("int", True, 0, 0), "module_id": I(), "granularity_id": I(),
            "kind_id": I(), "name": RT(200), "signature": T(1000), "file_path": T(1000),
            "line_start": I(), "line_end": I(), "level": I(), "summary": T(1000),
            "inputs_md": T(), "outputs_md": T(), "data_flow_md": T(),
            "control_flow_md": T(), "boundary_md": T(), "exception_md": T(),
            "resource_md": T(), "purpose_md": T(), "principle_md": T(),
            "meaning_md": T(), "blackbox_md": T(), "mastery": I(), "is_key_path": B(),
        },
        "tags": True,
    },
    "sessions": {
        "table": "cr_sessions", "label": "阅读会话", "type": "session",
        "title": ["title", "goal_md"],
        "content": ["scope_md", "entry_md", "run_debug_md", "main_path_md", "relevant_md",
                    "irrelevant_md", "dive_md", "convergence_md", "conclusion_md"],
        "filters": {"repository_id": "repository_id", "status": "status"},
        "fields": {
            "repository_id": F("int", True, 0, 0), "title": RT(200), "goal_md": T(),
            "strategy": J(), "objects": J(), "granularity": J(),
            "timebox_minutes": I(), "actual_minutes": N(), "scope_md": T(),
            "entry_md": T(), "run_debug_md": T(), "main_path_md": T(),
            "relevant_md": T(), "irrelevant_md": T(), "dive_md": T(),
            "convergence_md": T(), "conclusion_md": T(), "status": T(40),
        },
        "tags": True,
    },
    "notes": {
        "table": "cr_notes", "label": "阅读笔记", "type": "note",
        "title": ["title", "location"], "content": ["content_md"],
        "filters": {"repository_id": "repository_id", "module_id": "module_id",
                    "node_id": "node_id", "session_id": "session_id", "type_id": "type_id"},
        "bools": {"is_resolved": "is_resolved"},
        "fields": {
            "repository_id": I(), "module_id": I(), "node_id": I(), "session_id": I(),
            "type_id": I(), "title": RT(200), "content_md": T(), "location": T(500),
            "is_resolved": B(),
        },
        "tags": True,
    },
    "questions": {
        "table": "cr_questions", "label": "待解答问题", "type": "question",
        "title": ["title"], "content": ["question_md", "reason_md", "answer_md", "undo_mark"],
        "filters": {"repository_id": "repository_id", "node_id": "node_id",
                    "session_id": "session_id", "status": "status", "priority": "priority"},
        "fields": {
            "repository_id": I(), "node_id": I(), "session_id": I(), "title": RT(200),
            "question_md": T(), "reason_md": T(), "priority": I(), "status": T(40),
            "answer_md": T(), "undo_mark": T(500),
        },
        "tags": True,
    },
    "hypotheses": {
        "table": "cr_hypotheses", "label": "假设", "type": "hypothesis",
        "title": ["statement_md"], "content": ["condition_md"],
        "filters": {"repository_id": "repository_id", "node_id": "node_id",
                    "session_id": "session_id", "status": "status"},
        "fields": {
            "repository_id": I(), "node_id": I(), "session_id": I(),
            "statement_md": RT(2000), "condition_md": T(), "status": T(40),
        },
        "tags": True,
    },
    "verifications": {
        "table": "cr_verifications", "label": "验证与证据", "type": "verification",
        "title": ["title", "evidence_location"], "content": ["content_md"],
        "filters": {"repository_id": "repository_id", "session_id": "session_id",
                    "hypothesis_id": "hypothesis_id", "question_id": "question_id",
                    "type": "type", "result": "result"},
        "fields": {
            "repository_id": I(), "session_id": I(), "hypothesis_id": I(), "question_id": I(),
            "type": T(40), "title": RT(200), "content_md": T(),
            "evidence_location": T(1000), "result": T(40),
        },
        "tags": True,
    },
    "test-cases": {
        "table": "cr_test_cases", "label": "UT 用例", "type": "test_case",
        "title": ["title"], "content": ["arrange_md", "act_md", "assert_md",
                                        "expected_md", "actual_md"],
        "filters": {"repository_id": "repository_id", "node_id": "node_id",
                    "verification_id": "verification_id", "level": "level"},
        "fields": {
            "repository_id": I(), "node_id": I(), "verification_id": I(), "title": RT(200),
            "level": T(40), "arrange_md": T(), "act_md": T(), "assert_md": T(),
            "expected_md": T(), "actual_md": T(), "passed": I(),
        },
        "tags": True,
    },
    "phenomena": {
        "table": "cr_phenomena", "label": "现象映射", "type": "phenomenon",
        "title": ["title"], "content": ["trigger_md", "expected_md", "actual_md",
                                        "related_issue_md"],
        "filters": {"repository_id": "repository_id", "node_id": "node_id",
                    "session_id": "session_id", "level": "level", "direction": "direction"},
        "fields": {
            "repository_id": I(), "node_id": I(), "session_id": I(), "title": RT(200),
            "trigger_md": T(), "expected_md": T(), "actual_md": T(), "level": T(40),
            "direction": T(40), "related_issue_md": T(),
        },
        "tags": True,
    },
    "difficulties": {
        "table": "cr_difficulties", "label": "困难与阻塞", "type": "difficulty",
        "title": ["title"], "content": ["description_md", "strategy_md", "resolution_md"],
        "filters": {"repository_id": "repository_id", "node_id": "node_id",
                    "session_id": "session_id", "category": "category", "status": "status"},
        "fields": {
            "repository_id": I(), "node_id": I(), "session_id": I(), "title": RT(200),
            "description_md": T(), "category": T(40), "strategy_md": T(),
            "resolution_md": T(), "status": T(40), "recurrence_count": I(),
        },
        "tags": True,
    },
    "knowledge": {
        "table": "cr_knowledge", "label": "知识节点", "type": "knowledge",
        "title": ["title", "summary"],
        "content": ["content_md", "understanding_md", "reference_sources_md"],
        "filters": {"type_id": "type_id", "difficulty": "difficulty"},
        "fields": {
            "title": RT(200), "summary": T(500), "content_md": T(),
            "understanding_md": T(), "reference_sources_md": T(),
            "difficulty": I(), "type_id": I(),
        },
        "tags": True,
    },
    "topics": {
        "table": "cr_topics", "label": "主题节点", "type": "topic",
        "title": ["title", "summary"],
        "content": ["content_md", "understanding_md", "reference_sources_md"],
        "filters": {"repository_id": "repository_id", "type_id": "type_id"},
        "fields": {
            "repository_id": I(), "type_id": I(), "title": RT(200), "summary": T(500),
            "content_md": T(), "understanding_md": T(), "reference_sources_md": T(),
        },
        "tags": True,
    },
    "intents": {
        "table": "cr_intents", "label": "意图与目标", "type": "intent",
        "title": ["title"], "content": ["content_md"],
        "filters": {"repository_id": "repository_id", "session_id": "session_id",
                    "kind": "kind"},
        "fields": {
            "repository_id": I(), "session_id": I(), "kind": T(40),
            "title": RT(200), "content_md": T(),
        },
        "tags": True,
    },
    "templates": {
        "table": "cr_templates", "label": "阅读模板", "type": "template",
        "title": ["name"], "content": ["description_md"],
        "filters": {"kind": "kind"},
        "fields": {
            "name": RT(200), "description_md": T(), "kind": T(40),
            "payload": J(), "is_system": B(),
        },
        "tags": False,
    },
    "exercises": {
        "table": "cr_exercises", "label": "习题", "type": "exercise",
        "title": ["title"], "content": ["question_md"],
        "filters": {"repository_id": "repository_id", "node_type_id": "node_type_id",
                    "domain_type_id": "domain_type_id", "difficulty": "difficulty"},
        "fields": {
            "repository_id": I(), "node_type_id": I(), "domain_type_id": I(),
            "title": RT(200), "question_md": T(), "difficulty": I(),
        },
        "tags": True,
    },
    "exercise-answers": {
        "table": "cr_exercise_answers", "label": "我的答案", "type": "exercise_answer",
        "title": ["title"], "content": ["answer_md"],
        "filters": {"exercise_id": "exercise_id", "answer_status": "answer_status"},
        "fields": {
            "exercise_id": F("int", True, 0, 0), "title": RT(200),
            "answer_status": T(40), "answer_md": T(),
        },
        "tags": True,
    },
    "answer-thoughts": {
        "table": "cr_answer_thoughts", "label": "思维链", "type": "answer_thought",
        "title": ["title"], "content": ["thought_md"],
        "filters": {"answer_id": "answer_id"},
        "fields": {
            "answer_id": F("int", True, 0, 0), "title": RT(200), "thought_md": T(),
        },
        "tags": True,
    },
    "exercise-ref-answers": {
        "table": "cr_exercise_ref_answers", "label": "参考答案", "type": "exercise_ref_answer",
        "title": ["title"], "content": ["ref_answer_md", "my_thought_md"],
        "filters": {"exercise_id": "exercise_id"},
        "fields": {
            "exercise_id": F("int", True, 0, 0), "title": RT(200),
            "ref_answer_md": T(), "my_thought_md": T(),
        },
        "tags": True,
    },
}

SEED_VOCAB = {
    "layers": [
        ("base", "基础层"), ("platform", "平台服务层"), ("editor", "编辑器核心层"),
        ("workbench", "工作台层"), ("entry", "入口装配层"), ("infra", "基础设施层"),
        ("domain", "领域核心层"), ("api", "接口层"), ("app-entry", "应用入口层"),
    ],
    "targets": [
        ("common", "common"), ("browser", "browser"), ("node", "node"),
        ("electron-sandbox", "electron-sandbox"), ("electron-main", "electron-main"),
        ("server", "server"), ("client", "client"), ("cli", "cli"),
    ],
    "granularities": [
        ("directory", "目录级"), ("module", "模块级"), ("library", "库级"),
        ("framework", "框架级"), ("api", "接口级"), ("function", "函数级"),
        ("line", "行级"), ("variable", "变量级"), ("object", "对象级"),
        ("compiler", "编译器级"), ("assembly", "汇编级"), ("specified", "指定级"),
    ],
    "node-kinds": [
        ("function", "函数"), ("interface", "接口"), ("struct", "结构体"),
        ("class", "类"), ("global", "全局变量"), ("macro", "宏"),
        ("algorithm", "算法"), ("data-structure", "数据结构"),
        ("config", "配置项"), ("snippet", "代码片段"),
    ],
    "note-types": [
        ("io", "输入输出规范"), ("hierarchy", "层级映射"), ("notes", "思路Notes"),
        ("history", "历史History"), ("bug", "Bug记录"), ("difficulty", "困难记录"),
        ("meaning", "意义映射"), ("question", "疑问"), ("excerpt", "摘录"),
    ],
    "knowledge-types": [
        ("concept", "概念"), ("principle", "原理"), ("skill", "实操技能"),
        ("article", "长文汇总"),
    ],
    "topic-types": [
        ("architecture", "架构"), ("architecture-style", "架构风格"),
        ("design-pattern", "设计模式"), ("algorithm", "算法"),
        ("principle", "原理"), ("tool", "工具"), ("term", "术语"),
        ("scenario", "业务场景"), ("practice", "工程实践"),
    ],
    "exercise-node-types": [
        ("answer", "解答"), ("proof", "证明"), ("thinking", "思考"),
    ],
    "exercise-domain-types": [
        ("math", "数学"), ("physics", "物理"), ("computer", "计算机"),
    ],
}

SEED_LANGUAGES = [
    "Python", "JavaScript", "TypeScript", "Java", "Go", "Rust", "C", "C++", "C#",
    "PHP", "Ruby", "Swift", "Kotlin", "SQL", "Shell",
]

COMMON_RELATION_TYPES = [
    ("PREREQUISITE", "前置依赖", 1, "是...的前置知识", "依赖前置知识", 0),
    ("CONTAINS", "包含/父子粒度", 1, "包含", "属于", 0),
    ("RELATED", "强相关/横向关联", 0, "强相关", "强相关", 1),
    ("CONFUSABLE", "对比/易混淆", 0, "易混淆于", "易混淆于", 1),
    ("EVOLVES", "演进/替代", 1, "演进为", "由...演进", 1),
]

EXTRA_RELATION_TYPES = {
    "repository": [
        ("DEPENDS_ON", "依赖", 1, "依赖", "被依赖", 1),
        ("SIMILAR", "相似/可替代", 0, "相似于", "相似于", 1),
        ("DERIVED_FROM", "同源/派生", 1, "派生自", "派生出", 1),
        ("COLLABORATES", "上下游协作", 1, "协作于", "协作于", 1),
    ],
    "node": [
        ("CALLS", "调用", 1, "调用", "被调用", 1),
        ("DATA_FLOW", "数据流", 1, "向...传递数据", "接收来自...的数据", 1),
        ("DEPENDENCY", "被依赖", 1, "被依赖", "依赖", 1),
        ("VARIANT", "等价物/变体", 0, "等价于", "等价于", 1),
    ],
    "exercise": [
        ("VARIANT", "变式题", 0, "变式于", "变式于", 1),
        ("ADVANCES", "进阶题", 1, "进阶自", "基础题是", 1),
    ],
    "exercise_knowledge": [
        ("TESTS", "考察知识", 1, "考察", "被...考察", 1),
        ("APPLIES", "应用知识", 1, "应用于", "被应用于", 1),
    ],
    "cross": [
        ("EXERCISE_SOURCE", "习题来源代码", 1, "来源于代码", "是习题来源", 1,
         ["exercise"], ["node", "module"]),
        ("EXERCISE_RELATES", "习题关联对象", 0, "关联习题", "关联习题", 1,
         ["exercise"], ["question", "hypothesis", "difficulty"]),
        ("IMPLEMENTS", "实现/支撑", 1, "实现/支撑", "由...实现", 1,
         ["node", "module"], ["knowledge", "topic"]),
        ("VERIFIED_BY", "由代码验证", 1, "由代码验证", "验证了", 1,
         ["knowledge", "topic"], ["node", "module"]),
        ("SOURCE", "来源依据", 1, "来源依据", "支撑了", 1,
         ["knowledge", "topic"], ["repository", "session"]),
        ("READ_GOAL", "阅读目标", 1, "阅读目标是", "服务于目标", 1,
         ["session", "intent"], ["module", "node"]),
        ("ANSWERS", "解答了", 1, "解答了", "由...解答", 1,
         ["verification", "question"], ["question", "intent"]),
        ("RAISES", "产生疑惑", 1, "产生疑惑", "疑惑来自", 1,
         ["node", "module"], ["question"]),
        ("BELONGS_TO", "属于会话", 1, "属于会话", "包含", 1,
         ["session"], ["note", "question", "hypothesis"]),
        ("ARCHITECTS", "架构落地", 1, "架构落地于", "落实了架构", 1,
         ["topic"], ["module", "node"]),
    ],
}

SEED_TEMPLATES = [
    (
        "五步阅读 SOP", "目标驱动的分层阅读流程", "session_sop",
        {
            "steps": ["定边界（10 分钟）", "找入口（15 分钟）", "跑通并调试（30 分钟）",
                      "画主干图（1~2 小时）", "按需深潜（持续）"],
            "goal_md": "本次阅读想确认什么？收敛到什么程度？",
            "convergence_md": "读到能够确认或推翻假设即停。",
        },
    ),
    (
        "分层架构（VS Code 示例）", "五层 + Target 运行时骨架", "architecture",
        {
            "layers": ["基础层 base", "平台服务层 platform", "编辑器核心层 editor",
                       "工作台层 workbench", "入口装配层 code"],
            "targets": ["common", "browser", "node", "electron-sandbox", "electron-main"],
            "dependency_rule_md": "上层可依赖下层，下层禁止反向依赖；通过构建脚本 ESLint 规则强制检查。",
        },
    ),
    (
        "输入输出笔记规范", "描述 / 参数 / 外部 / 并发 / 测试场景", "note_spec",
        {
            "skeleton": "描述：\n参数：\n  【IN】\n  【OUT】\n外部：\n返回值：\n多线程、并发：\n测试场景：\n级别：\n其他：",
        },
    ),
    (
        "化栈为面", "将调用栈转为组件清单", "note_spec",
        {
            "skeleton": "组件清单：\n组件 I/O：\n组件内部原理（白盒）：\n组件间依赖耦合：\n复用结论：",
        },
    ),
]


# --------------------------------------------------------------------------
# 建库与种子数据
# --------------------------------------------------------------------------

def _seed_vocab(conn, kinds, stamp) -> None:
    for kind in kinds:
        if kind not in SEED_VOCAB:
            continue
        table, _ = VOCAB[kind]
        for index, (code, name) in enumerate(SEED_VOCAB[kind]):
            conn.execute(
                f"INSERT OR IGNORE INTO {table} (code, name, description, sort_order, is_system, created_at) "
                "VALUES (?, ?, '', ?, 1, ?)",
                (code, name, index, stamp),
            )


def _seed_relation_types(conn, graphs, stamp) -> None:
    for graph in graphs:
        if graph not in GRAPHS:
            continue
        for code, name, directed, forward, reverse, allow_cycle in COMMON_RELATION_TYPES:
            conn.execute(
                "INSERT OR IGNORE INTO cr_relation_types (graph_code, code, name, description, "
                "allowed_source_types, allowed_target_types, is_directed, forward_label, "
                "reverse_label, allow_cycle, is_system, visual_config, created_at) "
                "VALUES (?, ?, ?, '', '[]', '[]', ?, ?, ?, ?, 1, '{}', ?)",
                (graph, code, name, directed, forward, reverse, allow_cycle, stamp),
            )
        for extra in EXTRA_RELATION_TYPES.get(graph, []):
            if len(extra) == 8:
                code, name, directed, forward, reverse, allow_cycle, st, tt = extra
            else:
                code, name, directed, forward, reverse, allow_cycle = extra
                st, tt = [], []
            conn.execute(
                "INSERT OR IGNORE INTO cr_relation_types (graph_code, code, name, description, "
                "allowed_source_types, allowed_target_types, is_directed, forward_label, "
                "reverse_label, allow_cycle, is_system, visual_config, created_at) "
                "VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, ?, 1, '{}', ?)",
                (graph, code, name, json.dumps(st, ensure_ascii=False),
                 json.dumps(tt, ensure_ascii=False), directed, forward, reverse,
                 allow_cycle, stamp),
            )


def _seed_templates(conn, stamp) -> None:
    for name, desc, kind, payload in SEED_TEMPLATES:
        if conn.execute(
            "SELECT 1 FROM cr_templates WHERE name = ? AND is_system = 1", (name,)
        ).fetchone():
            continue
        conn.execute(
            "INSERT INTO cr_templates (name, description_md, kind, payload, is_system, created_at, updated_at) "
            "VALUES (?, ?, ?, ?, 1, ?, ?)",
            (name, desc, kind, json.dumps(payload, ensure_ascii=False), stamp, stamp),
        )


def _seed_all(conn) -> None:
    stamp = now_text()
    _seed_vocab(conn, VOCAB.keys(), stamp)
    for index, name in enumerate(SEED_LANGUAGES):
        conn.execute(
            "INSERT OR IGNORE INTO cr_repo_languages (code, name, description, sort_order, is_system, created_at) "
            "VALUES (?, ?, '', ?, 1, ?)",
            (name.lower(), name, index, stamp),
        )
    _seed_relation_types(conn, GRAPHS, stamp)
    _seed_templates(conn, stamp)
    conn.execute(
        "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seed_version', '2')"
    )


def _seed_v2(conn) -> None:
    """Add exercise vocabulary and relation types to databases created before v1.6."""
    stamp = now_text()
    _seed_vocab(conn, ["exercise-node-types", "exercise-domain-types"], stamp)
    _seed_relation_types(conn, ("exercise", "exercise_knowledge", "cross"), stamp)
    conn.execute(
        "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seed_version', '2')"
    )


def init_db(db_path: Path) -> None:
    Path(db_path).parent.mkdir(parents=True, exist_ok=True)
    with db_session(db_path) as conn:
        conn.execute("PRAGMA journal_mode = WAL")
        # CREATE TABLE IF NOT EXISTS keeps existing databases intact.
        conn.executescript(SCHEMA_SQL)
        row = conn.execute(
            "SELECT value FROM app_meta WHERE key = 'seed_version'"
        ).fetchone()
        if row is None:
            _seed_all(conn)
        elif row["value"] == "1":
            _seed_v2(conn)


# --------------------------------------------------------------------------
# 通用工具
# --------------------------------------------------------------------------

def _spec(collection: str) -> dict:
    if collection not in ENTITIES:
        raise ApiError(404, "接口不存在", "not_found")
    return ENTITIES[collection]


def _json_load(text, fallback):
    if not text:
        return fallback
    try:
        return json.loads(text)
    except (TypeError, ValueError):
        return fallback


def _coerce(value, spec: dict):
    kind = spec["kind"]
    if value is None or value == "":
        if kind == "json":
            return "[]"
        if kind in ("int", "number", "bool"):
            return None
        return ""
    if kind == "int":
        return as_int(value, "数值", allow_zero=True)
    if kind == "number":
        try:
            return round(float(value), 2)
        except (TypeError, ValueError):
            raise ApiError(400, "数值格式不正确") from None
    if kind == "bool":
        return 1 if value in (True, 1, "1", "true", "True", "on") else 0
    if kind == "json":
        if isinstance(value, (list, dict)):
            return json.dumps(value, ensure_ascii=False)
        if isinstance(value, str):
            return json.dumps(optional_text(value, "内容", 200000), ensure_ascii=False)
        raise ApiError(400, "内容必须是数组或对象")
    return optional_text(value, "内容", spec["maximum"])


def _tag_map(conn) -> dict:
    result: dict[tuple[str, int], list[str]] = {}
    for row in conn.execute(
        "SELECT l.entity_type, l.entity_id, t.name FROM cr_tag_links l "
        "JOIN cr_tags t ON t.id = l.tag_id ORDER BY t.name"
    ):
        result.setdefault((row["entity_type"], row["entity_id"]), []).append(row["name"])
    return result


def _set_tags(conn, entity_type: str, entity_id: int, raw_tags) -> None:
    if raw_tags is None or raw_tags == "":
        raw_tags = []
    tags = unique_tags(raw_tags)
    if len(tags) > MAX_TAGS:
        raise ApiError(400, f"最多绑定 {MAX_TAGS} 个标签")
    conn.execute(
        "DELETE FROM cr_tag_links WHERE entity_type = ? AND entity_id = ?",
        (entity_type, entity_id),
    )
    for name in tags:
        conn.execute(
            "INSERT OR IGNORE INTO cr_tags (name, created_at) VALUES (?, ?)",
            (name, now_text()),
        )
        tag_id = conn.execute(
            "SELECT id FROM cr_tags WHERE name = ? COLLATE NOCASE", (name,)
        ).fetchone()["id"]
        conn.execute(
            "INSERT OR IGNORE INTO cr_tag_links (entity_type, entity_id, tag_id) VALUES (?, ?, ?)",
            (entity_type, entity_id, tag_id),
        )


def _cleanup_entity(conn, entity_type: str, entity_id: int) -> None:
    conn.execute(
        "DELETE FROM cr_relations WHERE (source_type = ? AND source_id = ?) "
        "OR (target_type = ? AND target_id = ?)",
        (entity_type, entity_id, entity_type, entity_id),
    )
    conn.execute(
        "DELETE FROM cr_tag_links WHERE entity_type = ? AND entity_id = ?",
        (entity_type, entity_id),
    )


def _entity_exists(conn, entity_type: str, entity_id: int) -> bool:
    table = ENTITY_TABLE_BY_TYPE.get(entity_type)
    if not table:
        return False
    return conn.execute(f"SELECT 1 FROM {table} WHERE id = ?", (entity_id,)).fetchone() is not None


def _display_title(entity_type: str, row: dict) -> str:
    for key in ("title", "name", "statement_md", "summary", "signature"):
        if row.get(key):
            return str(row[key])
    return f"{entity_type}#{row.get('id')}"


# --------------------------------------------------------------------------
# 实体通用 CRUD
# --------------------------------------------------------------------------

def _where_for(spec: dict, query: dict) -> tuple[list[str], list]:
    clauses: list[str] = []
    args: list = []
    title_q = str(query.get("q") or "").strip()
    if title_q:
        pattern = like_pattern(title_q)
        ors = [f"{field} LIKE ? ESCAPE '\\'" for field in spec["title"]]
        clauses.append("(" + " OR ".join(ors) + ")")
        args.extend([pattern] * len(ors))
    content_q = str(query.get("content_q") or "").strip()
    if content_q:
        pattern = like_pattern(content_q)
        ors = [f"{field} LIKE ? ESCAPE '\\'" for field in spec["content"]]
        clauses.append("(" + " OR ".join(ors) + ")")
        args.extend([pattern] * len(ors))
    for param, column in spec.get("filters", {}).items():
        value = query.get(param)
        if value not in (None, ""):
            clauses.append(f"{column} = ?")
            args.append(value)
    for param, (column, operator) in spec.get("ranges", {}).items():
        value = query.get(param)
        if value not in (None, ""):
            clauses.append(f"{column} {operator} ?")
            args.append(value)
    for param, column in spec.get("bools", {}).items():
        value = query.get(param)
        if value not in (None, ""):
            clauses.append(f"{column} = ?")
            args.append(1 if str(value).lower() in ("1", "true", "yes") else 0)
    tags = [t for t in str(query.get("tags") or "").split(",") if t.strip()]
    for tag in tags:
        clauses.append(
            "EXISTS (SELECT 1 FROM cr_tag_links l JOIN cr_tags g ON g.id = l.tag_id "
            "WHERE l.entity_type = ? AND l.entity_id = " + spec["table"] + ".id "
            "AND g.name = ? COLLATE NOCASE)"
        )
        args.extend([spec["type"], tag.strip()])
    for tag in parse_tag_filter(query.get("tag_q")):
        clauses.append(
            "EXISTS (SELECT 1 FROM cr_tag_links l JOIN cr_tags g ON g.id = l.tag_id "
            "WHERE l.entity_type = ? AND l.entity_id = " + spec["table"] + ".id "
            "AND g.name LIKE ? ESCAPE '\\')"
        )
        args.extend([spec["type"], like_pattern(tag)])
    return clauses, args


SORTS = {
    "updated_desc": "updated_at DESC, id DESC",
    "created_desc": "created_at DESC, id DESC",
    "created_asc": "created_at ASC, id ASC",
    "title_asc": "{field} ASC, id ASC",
    "mastery_desc": "mastery DESC, id DESC",
    "priority_desc": "priority DESC, id DESC",
}


def list_entity(conn: sqlite3.Connection, collection: str, query: dict) -> dict:
    spec = _spec(collection)
    clauses, args = _where_for(spec, query)
    where = (" WHERE " + " AND ".join(clauses)) if clauses else ""
    total = conn.execute(
        f"SELECT COUNT(*) AS n FROM {spec['table']}{where}", args
    ).fetchone()["n"]
    sort_key = str(query.get("sort") or "updated_desc")
    template = SORTS.get(sort_key, SORTS["updated_desc"])
    order = template.format(field=spec["title"][0])
    try:
        limit = min(max(as_int(query.get("limit", 100), "limit", allow_zero=True), 1), 500)
        offset = max(as_int(query.get("offset", 0), "offset", allow_zero=True), 0)
    except ApiError:
        limit, offset = 100, 0
    rows = conn.execute(
        f"SELECT * FROM {spec['table']}{where} ORDER BY {order} LIMIT ? OFFSET ?",
        args + [limit, offset],
    ).fetchall()
    tags = _tag_map(conn) if spec["tags"] else {}
    items = []
    for row in rows:
        item = dict(row)
        for spec_field, field_spec in spec["fields"].items():
            if field_spec["kind"] == "json":
                item[spec_field] = _json_load(item.get(spec_field), [])
        if spec["tags"]:
            item["tags"] = tags.get((spec["type"], item["id"]), [])
        items.append(item)
    if collection == "exercises" and items:
        ids = [item["id"] for item in items]
        placeholders = ",".join("?" for _ in ids)
        answer_stats = {
            row["exercise_id"]: row
            for row in conn.execute(
                "SELECT exercise_id, COUNT(*) AS answer_count, "
                "MAX(updated_at) AS latest_answer_at "
                f"FROM cr_exercise_answers WHERE exercise_id IN ({placeholders}) "
                "GROUP BY exercise_id",
                ids,
            )
        }
        for item in items:
            stats = answer_stats.get(item["id"])
            item["answer_count"] = stats["answer_count"] if stats else 0
            item["latest_answer_at"] = stats["latest_answer_at"] if stats else None
    return {"items": items, "total": total, collection: items}


def fetch_entity(conn: sqlite3.Connection, collection: str, item_id: int) -> dict:
    spec = _spec(collection)
    row = conn.execute(
        f"SELECT * FROM {spec['table']} WHERE id = ?", (item_id,)
    ).fetchone()
    if row is None:
        raise ApiError(404, "记录不存在", "not_found")
    item = dict(row)
    for field, field_spec in spec["fields"].items():
        if field_spec["kind"] == "json":
            item[field] = _json_load(item.get(field), [])
    if spec["tags"]:
        item["tags"] = _tag_map(conn).get((spec["type"], item_id), [])
    if collection == "repositories":
        item["languages"] = [
            r["language_id"]
            for r in conn.execute(
                "SELECT language_id FROM cr_repo_language_links WHERE repository_id = ? ORDER BY language_id",
                (item_id,),
            )
        ]
        item["resources"] = [
            dict(r) for r in conn.execute(
                "SELECT id, name, url, sort_order FROM cr_resources "
                "WHERE owner_type = 'repository' AND owner_id = ? ORDER BY sort_order, id",
                (item_id,),
            )
        ]
    if collection == "sessions":
        item["nodes"] = [
            dict(r) for r in conn.execute(
                "SELECT n.id, n.name, n.signature, s.role, s.note_md FROM cr_session_nodes s "
                "JOIN cr_nodes n ON n.id = s.node_id WHERE s.session_id = ? ORDER BY s.id",
                (item_id,),
            )
        ]
    return item


def _check_module_parent(conn, module_id: int | None, parent_id) -> None:
    """Allow arbitrary module depth but reject self-reference and cycles."""
    if parent_id in (None, ""):
        return
    parent_id = as_int(parent_id, "父模块")
    if module_id is not None and parent_id == module_id:
        raise ApiError(400, "模块不能关联自己")
    seen: set[int] = set()
    current = parent_id
    while current:
        if current in seen:
            raise ApiError(400, "模块父子关系不能成环")
        seen.add(current)
        if module_id is not None and current == module_id:
            raise ApiError(400, "模块父子关系不能成环")
        row = conn.execute(
            "SELECT parent_id FROM cr_modules WHERE id = ?", (current,)
        ).fetchone()
        if row is None:
            raise ApiError(400, f"父模块不存在：{current}")
        current = row["parent_id"]


def create_entity(conn: sqlite3.Connection, collection: str, payload: dict) -> dict:
    spec = _spec(collection)
    if not isinstance(payload, dict):
        raise ApiError(400, "请求体必须是 JSON 对象")
    values: dict = {}
    tags = payload.get("tags")
    languages = payload.get("languages")
    resources = payload.get("resources")
    for field, field_spec in spec["fields"].items():
        if field in ("languages",):
            continue
        value = payload.get(field, field_spec["default"])
        if field_spec["required"] and (value in (None, "", 0)):
            raise ApiError(400, f"{field}不能为空")
        coerced = _coerce(value, field_spec)
        if coerced is not None:
            values[field] = coerced
    if collection == "modules":
        _check_module_parent(conn, None, values.get("parent_id"))
    stamp = now_text()
    values["created_at"] = stamp
    values["updated_at"] = stamp
    columns = ", ".join(values)
    placeholders = ", ".join("?" for _ in values)
    cursor = conn.execute(
        f"INSERT INTO {spec['table']} ({columns}) VALUES ({placeholders})",
        list(values.values()),
    )
    item_id = cursor.lastrowid
    if spec["tags"]:
        _set_tags(conn, spec["type"], item_id, tags)
    if collection == "repositories":
        _set_repo_extras(conn, item_id, languages, resources)
    return fetch_entity(conn, collection, item_id)


def update_entity(conn: sqlite3.Connection, collection: str, item_id: int, payload: dict) -> dict:
    spec = _spec(collection)
    if not isinstance(payload, dict):
        raise ApiError(400, "请求体必须是 JSON 对象")
    current = fetch_entity(conn, collection, item_id)
    if collection == "hypotheses" and "status" in payload:
        new_status = str(payload["status"])
        if new_status in ("confirmed", "refuted") and current["status"] != new_status:
            evidence = conn.execute(
                "SELECT 1 FROM cr_verifications WHERE hypothesis_id = ? LIMIT 1", (item_id,)
            ).fetchone()
            if evidence is None:
                raise ApiError(422, "状态变更必须提供至少一条验证依据")
    updates: dict = {}
    for field, field_spec in spec["fields"].items():
        if field in ("languages",) or field not in payload:
            continue
        value = payload[field]
        if field_spec["required"] and (value in (None, "", 0)):
            raise ApiError(400, f"{field}不能为空")
        coerced = _coerce(value, field_spec)
        updates[field] = coerced
    if collection == "modules" and "parent_id" in updates:
        _check_module_parent(conn, item_id, updates["parent_id"])
    if updates:
        updates["updated_at"] = now_text()
        sql = ", ".join(f"{key} = ?" for key in updates)
        conn.execute(
            f"UPDATE {spec['table']} SET {sql} WHERE id = ?",
            list(updates.values()) + [item_id],
        )
    if spec["tags"] and "tags" in payload:
        _set_tags(conn, spec["type"], item_id, payload["tags"])
    if collection == "repositories" and ("languages" in payload or "resources" in payload):
        _set_repo_extras(
            conn, item_id, payload.get("languages", current.get("languages", [])),
            payload.get("resources", current.get("resources", [])),
        )
    return fetch_entity(conn, collection, item_id)


def _set_repo_extras(conn, repository_id: int, languages, resources) -> None:
    if languages is not None:
        if languages == "":
            languages = []
        if not isinstance(languages, list):
            raise ApiError(400, "languages 必须是数组")
        conn.execute(
            "DELETE FROM cr_repo_language_links WHERE repository_id = ?", (repository_id,)
        )
        for raw in languages:
            language_id = as_int(raw, "编程语言", allow_zero=True)
            if not conn.execute(
                "SELECT 1 FROM cr_repo_languages WHERE id = ?", (language_id,)
            ).fetchone():
                raise ApiError(400, f"编程语言不存在：{language_id}")
            conn.execute(
                "INSERT OR IGNORE INTO cr_repo_language_links (repository_id, language_id) VALUES (?, ?)",
                (repository_id, language_id),
            )
    if resources is not None:
        if not isinstance(resources, list):
            raise ApiError(400, "resources 必须是数组")
        conn.execute(
            "DELETE FROM cr_resources WHERE owner_type = 'repository' AND owner_id = ?",
            (repository_id,),
        )
        for index, item in enumerate(resources):
            if not isinstance(item, dict):
                raise ApiError(400, "资源地址格式不正确")
            conn.execute(
                "INSERT INTO cr_resources (owner_type, owner_id, name, url, sort_order) VALUES ('repository', ?, ?, ?, ?)",
                (repository_id, optional_text(item.get("name"), "资源名称", 200),
                 optional_text(item.get("url"), "资源地址", 2000), index),
            )


def delete_entity(conn: sqlite3.Connection, collection: str, item_id: int) -> None:
    spec = _spec(collection)
    if collection == "templates":
        row = conn.execute(
            "SELECT is_system FROM cr_templates WHERE id = ?", (item_id,)
        ).fetchone()
        if row and row["is_system"]:
            raise ApiError(409, "系统内置模板不可删除", "conflict")
    if conn.execute(
        f"SELECT 1 FROM {spec['table']} WHERE id = ?", (item_id,)
    ).fetchone() is None:
        raise ApiError(404, "记录不存在", "not_found")
    if collection == "repositories":
        for entity_type, table in ENTITY_TABLE_BY_TYPE.items():
            if entity_type in ("repository", "template"):
                continue
            columns = {r["name"] for r in conn.execute(f"PRAGMA table_info({table})")}
            if "repository_id" in columns:
                ids = [
                    r["id"] for r in conn.execute(
                        f"SELECT id FROM {table} WHERE repository_id = ?", (item_id,)
                    )
                ]
                for child_id in ids:
                    _cleanup_entity(conn, entity_type, child_id)
        conn.execute(
            "DELETE FROM cr_resources WHERE owner_type = 'repository' AND owner_id = ?",
            (item_id,),
        )
    _cleanup_entity(conn, spec["type"], item_id)
    conn.execute(f"DELETE FROM {spec['table']} WHERE id = ?", (item_id,))


def note_to_question(conn: sqlite3.Connection, note_id: int) -> dict:
    note = fetch_entity(conn, "notes", note_id)
    return create_entity(conn, "questions", {
        "repository_id": note.get("repository_id") or None,
        "node_id": note.get("node_id") or None,
        "session_id": note.get("session_id") or None,
        "title": note["title"],
        "question_md": note["content_md"],
        "reason_md": "由阅读笔记转换",
        "status": "open",
        "priority": 3,
    })


def add_session_node(conn: sqlite3.Connection, session_id: int, payload: dict) -> dict:
    fetch_entity(conn, "sessions", session_id)
    if not isinstance(payload, dict):
        raise ApiError(400, "请求体必须是 JSON 对象")
    node_id = as_int(payload.get("node_id"), "node_id")
    fetch_entity(conn, "nodes", node_id)
    conn.execute(
        "INSERT OR REPLACE INTO cr_session_nodes (session_id, node_id, role, note_md) VALUES (?, ?, ?, ?)",
        (session_id, node_id, optional_text(payload.get("role"), "角色", 80) or "主干",
         optional_text(payload.get("note_md"), "备注", 100000)),
    )
    return {"session_id": session_id, "node_id": node_id}


def remove_session_node(conn: sqlite3.Connection, session_id: int, node_id: int) -> None:
    conn.execute(
        "DELETE FROM cr_session_nodes WHERE session_id = ? AND node_id = ?",
        (session_id, node_id),
    )


# --------------------------------------------------------------------------
# 词库与标签
# --------------------------------------------------------------------------

def list_vocab(conn: sqlite3.Connection, kind: str) -> dict:
    if kind not in VOCAB:
        raise ApiError(404, "词库不存在", "not_found")
    table, label = VOCAB[kind]
    items = [dict(r) for r in conn.execute(
        f"SELECT * FROM {table} ORDER BY sort_order, id"
    )]
    return {"items": items, "total": len(items), "types": items, "label": label}


def create_vocab(conn: sqlite3.Connection, kind: str, payload: dict) -> dict:
    if kind not in VOCAB:
        raise ApiError(404, "词库不存在", "not_found")
    payload = payload or {}
    table, label = VOCAB[kind]
    name = optional_text(payload.get("name"), label, 200)
    if not name:
        raise ApiError(400, f"{label}名称不能为空")
    code = optional_text((payload or {}).get("code"), "标识", 100) or name.lower().replace(" ", "-")
    try:
        cursor = conn.execute(
            f"INSERT INTO {table} (code, name, description, sort_order, is_system, created_at) "
            "VALUES (?, ?, ?, ?, 0, ?)",
            (code, name, optional_text(payload.get("description"), "描述", 2000),
             as_int(payload.get("sort_order", 0), "排序", allow_zero=True), now_text()),
        )
    except sqlite3.IntegrityError:
        raise ApiError(409, f"{label}标识已存在", "conflict") from None
    return dict(conn.execute(f"SELECT * FROM {table} WHERE id = ?", (cursor.lastrowid,)).fetchone())


def update_vocab(conn: sqlite3.Connection, kind: str, item_id: int, payload: dict) -> dict:
    if kind not in VOCAB:
        raise ApiError(404, "词库不存在", "not_found")
    payload = payload or {}
    table, label = VOCAB[kind]
    row = conn.execute(f"SELECT * FROM {table} WHERE id = ?", (item_id,)).fetchone()
    if row is None:
        raise ApiError(404, f"{label}不存在", "not_found")
    name = optional_text((payload or {}).get("name"), label, 200) or row["name"]
    conn.execute(
        f"UPDATE {table} SET name = ?, description = ?, sort_order = ? WHERE id = ?",
        (name, optional_text(payload.get("description"), "描述", 2000),
         as_int(payload.get("sort_order", row["sort_order"]), "排序", allow_zero=True), item_id),
    )
    return dict(conn.execute(f"SELECT * FROM {table} WHERE id = ?", (item_id,)).fetchone())


VOCAB_REFERENCES = {
    "layers": [("cr_repositories", "default_layer_id"), ("cr_modules", "layer_id")],
    "targets": [("cr_modules", "target_id")],
    "granularities": [("cr_nodes", "granularity_id")],
    "node-kinds": [("cr_nodes", "kind_id")],
    "note-types": [("cr_notes", "type_id")],
    "knowledge-types": [("cr_knowledge", "type_id")],
    "topic-types": [("cr_topics", "type_id")],
    "languages": [("cr_repo_language_links", "language_id")],
    "exercise-node-types": [("cr_exercises", "node_type_id")],
    "exercise-domain-types": [("cr_exercises", "domain_type_id")],
}


def delete_vocab(conn: sqlite3.Connection, kind: str, item_id: int) -> None:
    if kind not in VOCAB:
        raise ApiError(404, "词库不存在", "not_found")
    table, label = VOCAB[kind]
    row = conn.execute(f"SELECT is_system FROM {table} WHERE id = ?", (item_id,)).fetchone()
    if row is None:
        raise ApiError(404, f"{label}不存在", "not_found")
    for ref_table, column in VOCAB_REFERENCES.get(kind, []):
        used = conn.execute(
            f"SELECT 1 FROM {ref_table} WHERE {column} = ? LIMIT 1", (item_id,)
        ).fetchone()
        if used:
            raise ApiError(409, f"{label}仍被引用，无法删除", "conflict")
    conn.execute(f"DELETE FROM {table} WHERE id = ?", (item_id,))


def list_tags(conn: sqlite3.Connection, query: dict) -> dict:
    keyword = str(query.get("q") or "").strip()
    entity_type = str(query.get("entity_type") or "").strip()
    sql = (
        "SELECT t.id, t.name, t.created_at, COUNT(l.id) AS count FROM cr_tags t "
        "LEFT JOIN cr_tag_links l ON l.tag_id = t.id"
    )
    args: list = []
    filters: list[str] = []
    if keyword:
        filters.append("t.name LIKE ? ESCAPE '\\'")
        args.append(like_pattern(keyword))
    if entity_type:
        filters.append("(l.entity_type = ? OR l.id IS NULL)")
        args.append(entity_type)
    if filters:
        sql += " WHERE " + " AND ".join(filters)
    sql += " GROUP BY t.id"
    sort = str(query.get("sort") or "count")
    sql += " ORDER BY count DESC, t.name COLLATE NOCASE" if sort != "name" else \
        " ORDER BY t.name COLLATE NOCASE"
    items = [dict(r) for r in conn.execute(sql, args)]
    return {"items": items, "total": len(items), "tags": items}


def create_tag(conn: sqlite3.Connection, payload: dict) -> dict:
    from ..common import normalize_tag
    name = normalize_tag((payload or {}).get("name"))
    try:
        cursor = conn.execute(
            "INSERT INTO cr_tags (name, created_at) VALUES (?, ?)", (name, now_text())
        )
    except sqlite3.IntegrityError:
        raise ApiError(409, "标签已存在", "conflict") from None
    return dict(conn.execute("SELECT * FROM cr_tags WHERE id = ?", (cursor.lastrowid,)).fetchone())


def rename_tag(conn: sqlite3.Connection, tag_id: int, payload: dict) -> dict:
    from ..common import normalize_tag
    name = normalize_tag((payload or {}).get("name"))
    try:
        conn.execute("UPDATE cr_tags SET name = ? WHERE id = ?", (name, tag_id))
    except sqlite3.IntegrityError:
        raise ApiError(409, "标签已存在", "conflict") from None
    return dict(conn.execute("SELECT * FROM cr_tags WHERE id = ?", (tag_id,)).fetchone())


def delete_tag(conn: sqlite3.Connection, tag_id: int) -> None:
    conn.execute("DELETE FROM cr_tags WHERE id = ?", (tag_id,))


def cleanup_orphan_tags(conn: sqlite3.Connection) -> int:
    cursor = conn.execute(
        "DELETE FROM cr_tags WHERE id NOT IN (SELECT tag_id FROM cr_tag_links)"
    )
    return cursor.rowcount


# --------------------------------------------------------------------------
# 关系网络
# --------------------------------------------------------------------------

def list_relation_types(conn: sqlite3.Connection, graph: str) -> dict:
    if graph not in GRAPHS:
        raise ApiError(404, "关系图不存在", "not_found")
    items = [dict(r) for r in conn.execute(
        "SELECT * FROM cr_relation_types WHERE graph_code = ? ORDER BY id", (graph,)
    )]
    for item in items:
        for key in ("allowed_source_types", "allowed_target_types", "visual_config"):
            item[key] = _json_load(item.get(key), {} if key == "visual_config" else [])
    return {"items": items, "total": len(items), "types": items}


def _normalize_relation_type_payload(graph: str, payload: dict, existing=None) -> dict:
    base = dict(existing or {})
    code = optional_text(payload.get("code"), "关系标识", 64) or base.get("code", "")
    name = optional_text(payload.get("name"), "关系名称", 64) or base.get("name", "")
    if not code or not name:
        raise ApiError(400, "关系标识与名称不能为空")
    allowed_s = payload.get("allowed_source_types", base.get("allowed_source_types", []))
    allowed_t = payload.get("allowed_target_types", base.get("allowed_target_types", []))
    if not isinstance(allowed_s, list) or not isinstance(allowed_t, list):
        raise ApiError(400, "允许的端点类型必须是数组")
    return {
        "code": code,
        "name": name,
        "description": optional_text(payload.get("description"), "描述", 2000),
        "allowed_source_types": json.dumps(allowed_s, ensure_ascii=False),
        "allowed_target_types": json.dumps(allowed_t, ensure_ascii=False),
        "is_directed": 1 if payload.get("is_directed", base.get("is_directed", 1)) else 0,
        "forward_label": optional_text(payload.get("forward_label"), "正向文案", 80),
        "reverse_label": optional_text(payload.get("reverse_label"), "反向文案", 80),
        "allow_cycle": 1 if payload.get("allow_cycle", base.get("allow_cycle", 1)) else 0,
        "visual_config": json.dumps(
            payload.get("visual_config", _json_load(base.get("visual_config"), {})),
            ensure_ascii=False,
        ),
    }


def create_relation_type(conn: sqlite3.Connection, graph: str, payload: dict) -> dict:
    if graph not in GRAPHS:
        raise ApiError(404, "关系图不存在", "not_found")
    values = _normalize_relation_type_payload(graph, payload or {})
    try:
        cursor = conn.execute(
            "INSERT INTO cr_relation_types (graph_code, code, name, description, "
            "allowed_source_types, allowed_target_types, is_directed, forward_label, "
            "reverse_label, allow_cycle, is_system, visual_config, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)",
            (graph, values["code"], values["name"], values["description"],
             values["allowed_source_types"], values["allowed_target_types"],
             values["is_directed"], values["forward_label"], values["reverse_label"],
             values["allow_cycle"], values["visual_config"], now_text()),
        )
    except sqlite3.IntegrityError:
        raise ApiError(409, "关系标识已存在", "conflict") from None
    item = dict(conn.execute(
        "SELECT * FROM cr_relation_types WHERE id = ?", (cursor.lastrowid,)
    ).fetchone())
    for key in ("allowed_source_types", "allowed_target_types", "visual_config"):
        item[key] = _json_load(item[key], {})
    return item


def update_relation_type(conn: sqlite3.Connection, graph: str, item_id: int, payload: dict) -> dict:
    row = conn.execute(
        "SELECT * FROM cr_relation_types WHERE id = ? AND graph_code = ?", (item_id, graph)
    ).fetchone()
    if row is None:
        raise ApiError(404, "关系类型不存在", "not_found")
    values = _normalize_relation_type_payload(graph, payload or {}, dict(row))
    try:
        conn.execute(
            "UPDATE cr_relation_types SET code = ?, name = ?, description = ?, "
            "allowed_source_types = ?, allowed_target_types = ?, is_directed = ?, "
            "forward_label = ?, reverse_label = ?, allow_cycle = ?, visual_config = ? WHERE id = ?",
            (values["code"], values["name"], values["description"],
             values["allowed_source_types"], values["allowed_target_types"],
             values["is_directed"], values["forward_label"], values["reverse_label"],
             values["allow_cycle"], values["visual_config"], item_id),
        )
    except sqlite3.IntegrityError:
        raise ApiError(409, "关系标识已存在", "conflict") from None
    item = dict(conn.execute("SELECT * FROM cr_relation_types WHERE id = ?", (item_id,)).fetchone())
    for key in ("allowed_source_types", "allowed_target_types", "visual_config"):
        item[key] = _json_load(item[key], {})
    return item


def delete_relation_type(conn: sqlite3.Connection, graph: str, item_id: int) -> None:
    row = conn.execute(
        "SELECT * FROM cr_relation_types WHERE id = ? AND graph_code = ?", (item_id, graph)
    ).fetchone()
    if row is None:
        raise ApiError(404, "关系类型不存在", "not_found")
    if row["is_system"]:
        raise ApiError(409, "系统内置关系类型不可删除", "conflict")
    used = conn.execute(
        "SELECT 1 FROM cr_relations WHERE relation_type_id = ? LIMIT 1", (item_id,)
    ).fetchone()
    if used:
        raise ApiError(409, "关系类型仍被使用，无法删除", "conflict")
    conn.execute("DELETE FROM cr_relation_types WHERE id = ?", (item_id,))


def _relation_dict(conn: sqlite3.Connection, row) -> dict:
    item = dict(row)
    item["properties"] = _json_load(item.get("properties"), {})
    type_row = conn.execute(
        "SELECT code, name, forward_label, reverse_label, is_directed, allow_cycle "
        "FROM cr_relation_types WHERE id = ?", (item["relation_type_id"],)
    ).fetchone()
    if type_row:
        item.update(dict(type_row))
    for prefix in ("source", "target"):
        entity_type, entity_id = item[f"{prefix}_type"], item[f"{prefix}_id"]
        table = ENTITY_TABLE_BY_TYPE.get(entity_type)
        item[f"{prefix}_title"] = ""
        if table:
            found = conn.execute(
                f"SELECT * FROM {table} WHERE id = ?", (entity_id,)
            ).fetchone()
            if found:
                item[f"{prefix}_title"] = _display_title(entity_type, dict(found))
    return item


def list_relations(conn: sqlite3.Connection, graph: str, query: dict) -> dict:
    if graph not in GRAPHS:
        raise ApiError(404, "关系图不存在", "not_found")
    clauses = ["r.graph_code = ?"]
    args: list = [graph]
    for key, column in (("relation_type_id", "r.relation_type_id"),
                        ("source_type", "r.source_type"), ("target_type", "r.target_type"),
                        ("source_id", "r.source_id"), ("target_id", "r.target_id")):
        value = query.get(key)
        if value not in (None, ""):
            clauses.append(f"{column} = ?")
            args.append(value)
    keyword = str(query.get("q") or "").strip()
    if keyword:
        pattern = like_pattern(keyword)
        clauses.append(
            "(t.name LIKE ? ESCAPE '\\' OR t.code LIKE ? ESCAPE '\\')"
        )
        args.extend([pattern, pattern])
    sql = (
        "SELECT r.* FROM cr_relations r JOIN cr_relation_types t "
        "ON t.id = r.relation_type_id WHERE " + " AND ".join(clauses) + " ORDER BY r.id DESC"
    )
    items = [_relation_dict(conn, r) for r in conn.execute(sql, args)]
    return {"items": items, "total": len(items), "relations": items}


def fetch_relation(conn: sqlite3.Connection, graph: str, edge_id: int) -> dict:
    row = conn.execute(
        "SELECT r.* FROM cr_relations r JOIN cr_relation_types t ON t.id = r.relation_type_id "
        "WHERE r.id = ? AND r.graph_code = ?", (edge_id, graph)
    ).fetchone()
    if row is None:
        raise ApiError(404, "关系不存在", "not_found")
    return _relation_dict(conn, row)


def _has_cycle(conn: sqlite3.Connection, source, target) -> bool:
    adjacency: dict[str, list] = {}
    rows = conn.execute(
        "SELECT r.source_type, r.source_id, r.target_type, r.target_id FROM cr_relations r "
        "JOIN cr_relation_types t ON t.id = r.relation_type_id "
        "WHERE t.is_directed = 1 AND t.allow_cycle = 0"
    )
    for row in rows:
        key = f"{row['source_type']}:{row['source_id']}"
        adjacency.setdefault(key, []).append(f"{row['target_type']}:{row['target_id']}")
    start = f"{target[0]}:{target[1]}"
    goal = f"{source[0]}:{source[1]}"
    if start == goal:
        return True
    seen: set[str] = set()
    stack = [start]
    depth = 0
    while stack:
        depth += 1
        if depth > 1000:
            raise ApiError(400, "关系链过深，无法完成环路校验")
        current = stack.pop()
        if current in seen:
            continue
        seen.add(current)
        for nxt in adjacency.get(current, []):
            if nxt == goal:
                return True
            if nxt not in seen:
                stack.append(nxt)
    return False


def _relation_endpoints(conn, graph: str, payload: dict, existing=None):
    base = dict(existing or {})
    source_type = str(payload.get("source_type") or base.get("source_type") or
                       (GRAPH_TYPES.get(graph, ("", ""))[0]))
    target_type = str(payload.get("target_type") or base.get("target_type") or
                      (GRAPH_TYPES.get(graph, ("", ""))[1]))
    source_id = as_int(payload.get("source_id", base.get("source_id", 0)), "起点", allow_zero=True)
    target_id = as_int(payload.get("target_id", base.get("target_id", 0)), "终点", allow_zero=True)
    if not source_type or not target_type or not source_id or not target_id:
        raise ApiError(400, "关系起点与终点不能为空")
    relation_type_id = as_int(
        payload.get("relation_type_id", base.get("relation_type_id", 0)), "关系类型"
    )
    type_row = conn.execute(
        "SELECT * FROM cr_relation_types WHERE id = ?", (relation_type_id,)
    ).fetchone()
    if type_row is None or type_row["graph_code"] != graph:
        raise ApiError(400, "关系类型与关系图不匹配")
    if graph == "cross":
        allowed_s = _json_load(type_row["allowed_source_types"], [])
        allowed_t = _json_load(type_row["allowed_target_types"], [])
        if allowed_s and source_type not in allowed_s:
            raise ApiError(422, f"起点类型必须是：{', '.join(allowed_s)}")
        if allowed_t and target_type not in allowed_t:
            raise ApiError(422, f"终点类型必须是：{', '.join(allowed_t)}")
    if not _entity_exists(conn, source_type, source_id) or not _entity_exists(conn, target_type, target_id):
        raise ApiError(400, "关系端点不存在")
    if source_type == target_type and source_id == target_id:
        raise ApiError(400, "不允许自关联")
    return {
        "graph_code": graph, "source_type": source_type, "source_id": source_id,
        "target_type": target_type, "target_id": target_id,
        "relation_type_id": relation_type_id,
        "properties": json.dumps(payload.get("properties", _json_load(base.get("properties"), {})),
                                 ensure_ascii=False),
        "is_directed": type_row["is_directed"], "allow_cycle": type_row["allow_cycle"],
    }


def create_relation(conn: sqlite3.Connection, graph: str, payload: dict) -> dict:
    if graph not in GRAPHS:
        raise ApiError(404, "关系图不存在", "not_found")
    values = _relation_endpoints(conn, graph, payload or {})
    if not values["is_directed"]:
        source = (values["source_type"], values["source_id"])
        target = (values["target_type"], values["target_id"])
        if source > target:
            values["source_type"], values["target_type"] = target[0], source[0]
            values["source_id"], values["target_id"] = target[1], source[1]
    duplicate = conn.execute(
        "SELECT 1 FROM cr_relations WHERE graph_code = ? AND source_type = ? AND source_id = ? "
        "AND target_type = ? AND target_id = ? AND relation_type_id = ?",
        (graph, values["source_type"], values["source_id"], values["target_type"],
         values["target_id"], values["relation_type_id"]),
    ).fetchone()
    if duplicate:
        raise ApiError(409, "相同关系已存在", "conflict")
    if values["is_directed"] and not values["allow_cycle"]:
        if _has_cycle(conn, (values["source_type"], values["source_id"]),
                      (values["target_type"], values["target_id"])):
            raise ApiError(409, "该关系会形成环，已拒绝保存", "conflict")
    cursor = conn.execute(
        "INSERT INTO cr_relations (graph_code, source_type, source_id, target_type, target_id, "
        "relation_type_id, properties, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (graph, values["source_type"], values["source_id"], values["target_type"],
         values["target_id"], values["relation_type_id"], values["properties"], now_text()),
    )
    return fetch_relation(conn, graph, cursor.lastrowid)


def update_relation(conn: sqlite3.Connection, graph: str, edge_id: int, payload: dict) -> dict:
    existing = fetch_relation(conn, graph, edge_id)
    values = _relation_endpoints(conn, graph, payload or {}, existing)
    if values["is_directed"] and not values["allow_cycle"]:
        if _has_cycle(conn, (values["source_type"], values["source_id"]),
                      (values["target_type"], values["target_id"])):
            raise ApiError(409, "该关系会形成环，已拒绝保存", "conflict")
    conn.execute(
        "UPDATE cr_relations SET source_type = ?, source_id = ?, target_type = ?, target_id = ?, "
        "relation_type_id = ?, properties = ? WHERE id = ?",
        (values["source_type"], values["source_id"], values["target_type"],
         values["target_id"], values["relation_type_id"], values["properties"], edge_id),
    )
    return fetch_relation(conn, graph, edge_id)


def delete_relation(conn: sqlite3.Connection, graph: str, edge_id: int) -> None:
    fetch_relation(conn, graph, edge_id)
    conn.execute("DELETE FROM cr_relations WHERE id = ?", (edge_id,))


def network(conn: sqlite3.Connection, query: dict) -> dict:
    clauses: list[str] = []
    args: list = []
    graph = str(query.get("graph") or "").strip()
    if graph:
        if graph not in GRAPHS:
            raise ApiError(400, "关系图不存在")
        clauses.append("r.graph_code = ?")
        args.append(graph)
    relation_type_id = str(query.get("relation_type_id") or "").strip()
    if relation_type_id:
        clauses.append("r.relation_type_id = ?")
        args.append(relation_type_id)
    entity_type = str(query.get("entity_type") or "").strip()
    entity_id = str(query.get("entity_id") or "").strip()
    if entity_type:
        clauses.append("(r.source_type = ? OR r.target_type = ?)")
        args.extend([entity_type, entity_type])
    if entity_id:
        clauses.append("(r.source_id = ? OR r.target_id = ?)")
        args.extend([entity_id, entity_id])
    sql = "SELECT r.* FROM cr_relations r"
    if clauses:
        sql += " WHERE " + " AND ".join(clauses)
    items = [
        _relation_dict(conn, r)
        for r in conn.execute(sql + " ORDER BY r.id DESC", args)
    ]
    keyword = str(query.get("q") or "").strip()
    if keyword:
        needle = keyword.casefold()
        items = [
            item for item in items
            if needle in str(item.get("source_title", "")).casefold()
            or needle in str(item.get("target_title", "")).casefold()
            or needle in str(item.get("name", "")).casefold()
        ]
    return {"items": items, "total": len(items), "relations": items}


def entity_relations(conn: sqlite3.Connection, entity_type: str, entity_id: int) -> dict:
    if entity_type not in ENTITY_TABLE_BY_TYPE:
        raise ApiError(404, "实体类型不存在", "not_found")
    rows = conn.execute(
        "SELECT * FROM cr_relations WHERE (source_type = ? AND source_id = ?) "
        "OR (target_type = ? AND target_id = ?) ORDER BY relation_type_id, id",
        (entity_type, entity_id, entity_type, entity_id),
    ).fetchall()
    groups: dict = {}
    for row in rows:
        item = _relation_dict(conn, row)
        outgoing = item["source_type"] == entity_type and item["source_id"] == entity_id
        key = item["relation_type_id"]
        if key not in groups:
            groups[key] = {
                "relation_type_id": key,
                "code": item.get("code", ""),
                "name": item.get("name", ""),
                "forward_label": item.get("forward_label", ""),
                "reverse_label": item.get("reverse_label", ""),
                "graph_code": item.get("graph_code", ""),
                "direction": "out" if outgoing else "in",
                "items": [],
            }
        entry = {
            "id": item["id"],
            "graph_code": item["graph_code"],
            "relation_type_id": item["relation_type_id"],
            "direction": "out" if outgoing else "in",
            "label": item.get("forward_label") if outgoing else item.get("reverse_label"),
            "other_type": item["target_type"] if outgoing else item["source_type"],
            "other_id": item["target_id"] if outgoing else item["source_id"],
            "other_title": item["target_title"] if outgoing else item["source_title"],
            "properties": item["properties"],
        }
        groups[key]["items"].append(entry)
    result = [group for group in groups.values() if group["items"]]
    return {"groups": result, "total": len(result)}


# --------------------------------------------------------------------------
# 统计与复习
# --------------------------------------------------------------------------

def get_stats(conn: sqlite3.Connection) -> dict:
    def count(table: str) -> int:
        return conn.execute(f"SELECT COUNT(*) AS n FROM {table}").fetchone()["n"]

    recent_nodes = [
        dict(r) for r in conn.execute(
            "SELECT id, name, summary, updated_at FROM cr_nodes ORDER BY updated_at DESC LIMIT 5"
        )
    ]
    recent_sessions = [
        dict(r) for r in conn.execute(
            "SELECT id, title, status, updated_at FROM cr_sessions ORDER BY updated_at DESC LIMIT 5"
        )
    ]
    return {
        "repositories": count("cr_repositories"),
        "modules": count("cr_modules"),
        "nodes": count("cr_nodes"),
        "sessions": count("cr_sessions"),
        "notes": count("cr_notes"),
        "questions": count("cr_questions"),
        "open_questions": conn.execute(
            "SELECT COUNT(*) AS n FROM cr_questions WHERE status = 'open'"
        ).fetchone()["n"],
        "hypotheses": count("cr_hypotheses"),
        "pending_hypotheses": conn.execute(
            "SELECT COUNT(*) AS n FROM cr_hypotheses WHERE status = 'pending'"
        ).fetchone()["n"],
        "verifications": count("cr_verifications"),
        "knowledge": count("cr_knowledge"),
        "topics": count("cr_topics"),
        "intents": count("cr_intents"),
        "exercises": count("cr_exercises"),
        "exercise_answers": count("cr_exercise_answers"),
        "exercise_ref_answers": count("cr_exercise_ref_answers"),
        "answer_thoughts": count("cr_answer_thoughts"),
        "tags": count("cr_tags"),
        "relations": count("cr_relations"),
        "recent_nodes": recent_nodes,
        "recent_sessions": recent_sessions,
    }


def review_list(conn: sqlite3.Connection) -> dict:
    threshold = (datetime.now() - timedelta(days=30)).strftime("%Y-%m-%d %H:%M:%S")
    items: list[dict] = []
    for collection in ("nodes", "modules", "knowledge", "topics"):
        spec = ENTITIES[collection]
        has_mastery = "mastery" in spec["fields"]
        condition = "updated_at < ?"
        args: list = [threshold]
        if has_mastery:
            condition += " OR mastery <= 2"
        for row in conn.execute(
            f"SELECT id, {'name' if collection in ('nodes', 'modules') else 'title'} AS title, "
            f"updated_at{', mastery' if has_mastery else ''} FROM {spec['table']} "
            f"WHERE {condition} ORDER BY updated_at ASC LIMIT 50",
            args,
        ):
            item = dict(row)
            item["entity_type"] = spec["type"]
            item["reason"] = (
                "掌握度较低" if has_mastery and item.get("mastery", 3) <= 2 else "久未更新"
            )
            items.append(item)
    open_questions = conn.execute(
        "SELECT id, title, updated_at FROM cr_questions WHERE status = 'open' "
        "ORDER BY updated_at ASC LIMIT 50"
    ).fetchall()
    for row in open_questions:
        item = dict(row)
        item["entity_type"] = "question"
        item["reason"] = "仍有待解答问题"
        items.append(item)
    items.sort(key=lambda x: x.get("updated_at") or "")
    return {"items": items, "total": len(items)}
