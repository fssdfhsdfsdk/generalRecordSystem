"""Tests for the code reading subsystem (code_read.db)."""

from __future__ import annotations

import sqlite3
import tempfile
import unittest
from pathlib import Path

from backend.common import ApiError, db_session
from backend.code_read import api, store


class CodeReadStoreTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory(prefix="grs-code-read-")
        self.db_path = Path(self.temp_dir.name) / "code_read.db"
        store.init_db(self.db_path)
        self.conn = sqlite3.connect(str(self.db_path))
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA foreign_keys = ON")

    def tearDown(self) -> None:
        self.conn.close()
        self.temp_dir.cleanup()

    def create_repo(self, name="Repo", **extra):
        payload = {"name": name, "local_path": f"/src/{name}"}
        payload.update(extra)
        return store.create_entity(self.conn, "repositories", payload)

    def create_node(self, repo_id, name="func", **extra):
        payload = {"repository_id": repo_id, "name": name, "signature": "int f(int)"}
        payload.update(extra)
        return store.create_entity(self.conn, "nodes", payload)

    def relation_type(self, graph, code):
        return next(
            item for item in store.list_relation_types(self.conn, graph)["items"]
            if item["code"] == code
        )

    def test_init_db_seeds_once(self):
        self.assertGreaterEqual(len(store.list_vocab(self.conn, "layers")["items"]), 9)
        self.assertGreaterEqual(len(store.list_relation_types(self.conn, "cross")["items"]), 13)
        self.assertEqual(len(store.list_entity(self.conn, "templates", {})["items"]), 4)
        with db_session(self.db_path) as conn:
            conn.execute("DELETE FROM cr_layers WHERE code = 'base'")
        store.init_db(self.db_path)
        with db_session(self.db_path) as conn:
            self.assertIsNone(conn.execute(
                "SELECT 1 FROM cr_layers WHERE code = 'base'"
            ).fetchone())

    def test_repository_and_node_crud(self):
        repo = self.create_repo("Alpha", description_md="# 说明", tags=["代码阅读", "性能"])
        self.assertEqual(repo["tags"], ["代码阅读", "性能"])
        node = self.create_node(repo["id"], "parse_data", summary="解析数据", mastery=1)
        fetched = store.fetch_entity(self.conn, "nodes", node["id"])
        self.assertEqual(fetched["name"], "parse_data")
        updated = store.update_entity(self.conn, "nodes", node["id"], {"mastery": 4})
        self.assertEqual(updated["mastery"], 4)
        store.delete_entity(self.conn, "nodes", node["id"])
        with self.assertRaises(ApiError):
            store.fetch_entity(self.conn, "nodes", node["id"])

    def test_upgrade_existing_database_keeps_data_and_adds_exercises(self):
        repo = self.create_repo("旧数据")
        self.conn.commit()
        with db_session(self.db_path) as conn:
            for table in (
                "cr_exercises", "cr_exercise_answers", "cr_answer_thoughts",
                "cr_exercise_ref_answers", "cr_exercise_node_types",
                "cr_exercise_domain_types",
            ):
                conn.execute(f"DROP TABLE IF EXISTS {table}")
            conn.execute(
                "DELETE FROM cr_relation_types WHERE graph_code IN ('exercise', 'exercise_knowledge')"
            )
            conn.execute(
                "DELETE FROM cr_relation_types WHERE code IN ('EXERCISE_SOURCE', 'EXERCISE_RELATES')"
            )
            conn.execute("UPDATE app_meta SET value = '1' WHERE key = 'seed_version'")
        store.init_db(self.db_path)
        with db_session(self.db_path) as conn:
            self.assertEqual(
                conn.execute("SELECT value FROM app_meta WHERE key = 'seed_version'").fetchone()["value"],
                "2",
            )
            self.assertEqual(
                conn.execute("SELECT name FROM cr_repositories WHERE id = ?", (repo["id"],)).fetchone()["name"],
                "旧数据",
            )
            self.assertGreater(len(store.list_vocab(conn, "exercise-node-types")["items"]), 0)
            self.assertGreater(len(store.list_relation_types(conn, "exercise_knowledge")["items"]), 0)

    def test_exercise_answers_thoughts_and_relations(self):
        repo = self.create_repo("ExerciseRepo")
        exercise = store.create_entity(self.conn, "exercises", {
            "title": "习题一", "question_md": "求值", "repository_id": repo["id"],
        })
        answer = store.create_entity(self.conn, "exercise-answers", {
            "exercise_id": exercise["id"], "title": "我的答案", "answer_md": "步骤",
            "answer_status": "correct",
        })
        thought = store.create_entity(self.conn, "answer-thoughts", {
            "answer_id": answer["id"], "title": "思考过程", "thought_md": "先展开",
        })
        store.create_entity(self.conn, "exercise-ref-answers", {
            "exercise_id": exercise["id"], "title": "参考答案", "ref_answer_md": "结果",
        })
        knowledge = store.create_entity(self.conn, "knowledge", {"title": "知识点"})
        relation_type = store.list_relation_types(self.conn, "exercise_knowledge")["items"][0]
        store.create_relation(self.conn, "exercise_knowledge", {
            "source_id": exercise["id"], "target_id": knowledge["id"],
            "relation_type_id": relation_type["id"],
        })
        self.assertEqual(store.fetch_entity(self.conn, "answer-thoughts", thought["id"])["answer_id"], answer["id"])
        groups = store.entity_relations(self.conn, "exercise", exercise["id"])
        self.assertEqual(groups["groups"][0]["graph_code"], "exercise_knowledge")
        body, status = api.dispatch(
            self.conn, "GET", f"/api/code-read/exercises/{exercise['id']}/knowledge-relations", {}, None
        )
        self.assertEqual(status, 200)
        self.assertEqual(body["total"], 1)

    def test_exercise_list_includes_answer_count_and_latest_answer_time(self):
        empty_exercise = store.create_entity(self.conn, "exercises", {"title": "无回答习题"})
        answered_exercise = store.create_entity(self.conn, "exercises", {"title": "有回答习题"})
        first = store.create_entity(self.conn, "exercise-answers", {
            "exercise_id": answered_exercise["id"], "title": "第一次回答", "answer_md": "A",
        })
        second = store.create_entity(self.conn, "exercise-answers", {
            "exercise_id": answered_exercise["id"], "title": "第二次回答", "answer_md": "B",
        })
        self.conn.execute(
            "UPDATE cr_exercise_answers SET updated_at = ? WHERE id = ?",
            ("2026-12-01 09:00:00", first["id"]),
        )
        self.conn.execute(
            "UPDATE cr_exercise_answers SET updated_at = ? WHERE id = ?",
            ("2026-12-20 10:30:00", second["id"]),
        )
        self.conn.commit()
        items = {
            item["id"]: item
            for item in store.list_entity(self.conn, "exercises", {})["items"]
        }
        self.assertEqual(items[empty_exercise["id"]]["answer_count"], 0)
        self.assertIsNone(items[empty_exercise["id"]]["latest_answer_at"])
        self.assertEqual(items[answered_exercise["id"]]["answer_count"], 2)
        self.assertEqual(
            items[answered_exercise["id"]]["latest_answer_at"], "2026-12-20 10:30:00"
        )

    def test_markdown_content_limit_is_100000(self):
        note = store.create_entity(self.conn, "notes", {
            "title": "长笔记", "content_md": "x" * 20001,
        })
        self.assertEqual(
            len(store.fetch_entity(self.conn, "notes", note["id"])["content_md"]), 20001
        )
        with self.assertRaises(ApiError):
            store.create_entity(self.conn, "notes", {
                "title": "超长笔记", "content_md": "x" * 100001,
            })

    def test_empty_array_like_fields_are_tolerated(self):
        repo = store.create_entity(self.conn, "repositories", {
            "name": "NoTags", "tags": "", "languages": "",
        })
        self.assertEqual(repo["tags"], [])
        self.assertEqual(repo["languages"], [])

    def test_module_parent_can_be_cleared_and_nested_without_cycles(self):
        repo = self.create_repo("ModuleRepo")
        create = lambda name, parent=None: store.create_entity(self.conn, "modules", {
            "repository_id": repo["id"], "name": name, "parent_id": parent,
        })
        root = create("Qt")["id"]
        child = create("QtCore", root)["id"]
        grandchild = create("QWidget", child)["id"]
        self.assertEqual(
            store.fetch_entity(self.conn, "modules", grandchild)["parent_id"], child
        )
        with self.assertRaises(ApiError) as caught:
            store.update_entity(self.conn, "modules", child, {"parent_id": grandchild})
        self.assertEqual(caught.exception.status, 400)
        cleared = store.update_entity(self.conn, "modules", grandchild, {"parent_id": None})
        self.assertIsNone(cleared["parent_id"])
        body, status = api.dispatch(
            self.conn, "PUT", f"/api/code-read/modules/{child}", None,
            {"parent_id": None},
        )
        self.assertEqual(status, 200)
        self.assertIsNone(body["parent_id"])

    def test_title_and_content_search_are_separate(self):
        repo = self.create_repo(
            "Alpha", description_md="包含特殊标记 ZZZMARK", evaluation_md=" eval ZZZMARK"
        )
        self.assertEqual(store.list_entity(self.conn, "repositories", {"q": "Alpha"})["total"], 1)
        self.assertEqual(store.list_entity(self.conn, "repositories", {"q": "ZZZMARK"})["total"], 0)
        self.assertEqual(
            store.list_entity(self.conn, "repositories", {"content_q": "ZZZMARK"})["total"], 1
        )
        self.assertEqual(repo["name"], "Alpha")

    def test_tags_exact_and_fuzzy_and(self):
        self.create_repo("A", tags=["性能", "内存"])
        self.create_repo("B", tags=["性能"])
        self.create_repo("C", tags=["网络"])
        result = store.list_entity(self.conn, "repositories", {"tags": "性能,内存"})
        self.assertEqual(result["total"], 1)
        self.assertEqual(result["items"][0]["name"], "A")
        result = store.list_entity(self.conn, "repositories", {"tag_q": "性 内"})
        self.assertEqual(result["total"], 1)
        result = store.list_entity(self.conn, "repositories", {"tags": "性能", "tag_q": "内"})
        self.assertEqual(result["total"], 1)

    def test_relation_types_custom_self_cycle_and_undirected(self):
        repo = self.create_repo("Rel")
        node_a = self.create_node(repo["id"], "A")
        node_b = self.create_node(repo["id"], "B")
        other_repo = self.create_repo("Beta")
        custom = store.create_relation_type(
            self.conn, "repository",
            {"code": "REF_IMPL", "name": "参考实现", "is_directed": 0},
        )
        self.assertEqual(custom["code"], "REF_IMPL")
        self.assertFalse(custom["is_directed"])
        relation = store.create_relation(self.conn, "repository", {
            "source_id": repo["id"], "target_id": other_repo["id"],
            "relation_type_id": custom["id"],
        })
        self.assertGreater(relation["id"], 0)
        with self.assertRaises(ApiError):
            store.create_relation(self.conn, "node", {
                "source_id": node_a["id"], "target_id": node_a["id"],
                "relation_type_id": self.relation_type("node", "CALLS")["id"],
            })
        undirected = self.relation_type("node", "RELATED")
        store.create_relation(self.conn, "node", {
            "source_id": node_a["id"], "target_id": node_b["id"],
            "relation_type_id": undirected["id"],
        })
        with self.assertRaises(ApiError):
            store.create_relation(self.conn, "node", {
                "source_id": node_b["id"], "target_id": node_a["id"],
                "relation_type_id": undirected["id"],
            })
        prerequisite = self.relation_type("node", "PREREQUISITE")
        store.create_relation(self.conn, "node", {
            "source_id": node_a["id"], "target_id": node_b["id"],
            "relation_type_id": prerequisite["id"],
        })
        with self.assertRaises(ApiError):
            store.create_relation(self.conn, "node", {
                "source_id": node_b["id"], "target_id": node_a["id"],
                "relation_type_id": prerequisite["id"],
            })
        with self.assertRaises(ApiError):
            store.delete_relation_type(self.conn, "node", prerequisite["id"])

    def test_cross_relation_network_and_entity_groups(self):
        repo = self.create_repo("Cross")
        node = self.create_node(repo["id"], "impl")
        knowledge = store.create_entity(self.conn, "knowledge", {"title": "依赖注入"})
        implements = self.relation_type("cross", "IMPLEMENTS")
        edge = store.create_relation(self.conn, "cross", {
            "source_type": "node", "source_id": node["id"],
            "target_type": "knowledge", "target_id": knowledge["id"],
            "relation_type_id": implements["id"],
            "properties": {"依赖强度": "高"},
        })
        self.assertEqual(edge["source_title"], "impl")
        self.assertEqual(edge["target_title"], "依赖注入")
        network = store.network(self.conn, {"entity_type": "node", "entity_id": node["id"]})
        self.assertEqual(network["total"], 1)
        groups = store.entity_relations(self.conn, "node", node["id"])
        self.assertEqual(groups["total"], 1)
        self.assertEqual(groups["groups"][0]["code"], "IMPLEMENTS")
        self.assertEqual(groups["groups"][0]["items"][0]["other_title"], "依赖注入")
        with self.assertRaises(ApiError):
            store.create_relation(self.conn, "cross", {
                "source_type": "knowledge", "source_id": knowledge["id"],
                "target_type": "node", "target_id": node["id"],
                "relation_type_id": implements["id"],
            })
        store.delete_entity(self.conn, "nodes", node["id"])
        self.assertEqual(store.network(self.conn, {})["total"], 0)

    def test_hypothesis_requires_evidence(self):
        repo = self.create_repo("Hypo")
        hypothesis = store.create_entity(self.conn, "hypotheses", {
            "repository_id": repo["id"], "statement_md": "该模块负责资源回收"
        })
        with self.assertRaises(ApiError) as caught:
            store.update_entity(self.conn, "hypotheses", hypothesis["id"], {"status": "refuted"})
        self.assertEqual(caught.exception.status, 422)
        store.create_entity(self.conn, "verifications", {
            "repository_id": repo["id"], "hypothesis_id": hypothesis["id"],
            "title": "UT 验证", "type": "ut", "result": "fail",
        })
        updated = store.update_entity(self.conn, "hypotheses", hypothesis["id"], {"status": "refuted"})
        self.assertEqual(updated["status"], "refuted")

    def test_stats_review_and_api_dispatch(self):
        repo = self.create_repo("Stats")
        node = self.create_node(repo["id"], "low", mastery=1)
        store.create_entity(self.conn, "questions", {
            "repository_id": repo["id"], "title": "为什么？", "status": "open"
        })
        stats = store.get_stats(self.conn)
        self.assertEqual(stats["repositories"], 1)
        self.assertEqual(stats["open_questions"], 1)
        review = store.review_list(self.conn)
        self.assertTrue(any(item["id"] == node["id"] for item in review["items"]))
        body, status = api.dispatch(self.conn, "GET", "/api/code-read/nodes", {}, None)
        self.assertEqual(status, 200)
        self.assertEqual(body["total"], 1)
        with self.assertRaises(ApiError):
            api.dispatch(self.conn, "POST", "/api/code-read/notes", None, None)
        body, status = api.dispatch(
            self.conn, "GET", f"/api/code-read/relations/entity/node/{node['id']}", {}, None
        )
        self.assertEqual(status, 200)
        self.assertEqual(body["total"], 0)


if __name__ == "__main__":
    unittest.main()
