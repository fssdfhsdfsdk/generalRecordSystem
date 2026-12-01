"""Route dispatcher for the code reading API (``/api/code-read/...``)."""

from __future__ import annotations

import sqlite3

from ..common import ApiError, as_int
from . import store


def _payload(method: str, payload: dict | None) -> dict:
    if method not in ("POST", "PUT"):
        return {}
    if not isinstance(payload, dict):
        raise ApiError(400, "请求体必须是 JSON 对象")
    return payload


def _id(value: str, label: str = "ID") -> int:
    return as_int(value, label)


def dispatch(
    conn: sqlite3.Connection,
    method: str,
    path: str,
    query: dict,
    payload: dict | None = None,
) -> tuple[dict, int]:
    suffix = path[len("/api/code-read") :].strip("/")
    segments = [part for part in suffix.split("/") if part]
    if not segments:
        raise ApiError(404, "接口不存在", "not_found")

    # The UI uses /vocab/<kind>; the store registry uses the bare kind key.
    if segments[0] == "vocab":
        segments = segments[1:]
        if not segments:
            raise ApiError(404, "词库不存在", "not_found")

    if segments[0] == "exercise-knowledge":
        segments[0] = "exercise_knowledge"

    if segments == ["stats"] and method == "GET":
        return store.get_stats(conn), 200

    if segments == ["review-list"] and method == "GET":
        return store.review_list(conn), 200

    if segments == ["network"] and method == "GET":
        return store.network(conn, query), 200

    if len(segments) == 4 and segments[:2] == ["relations", "entity"] and method == "GET":
        return store.entity_relations(conn, segments[2], _id(segments[3], "实体 ID")), 200

    if len(segments) == 3 and segments[0] == "exercises" and segments[2] in (
        "relations", "knowledge-relations"
    ) and method == "GET":
        result = store.entity_relations(conn, "exercise", _id(segments[1], "习题 ID"))
        if segments[2] == "knowledge-relations":
            groups = [
                group for group in result["groups"]
                if group.get("graph_code") == "exercise_knowledge"
            ]
            result = {"groups": groups, "total": len(groups)}
        return result, 200

    if segments[0] == "tags":
        if len(segments) == 1:
            if method == "GET":
                return store.list_tags(conn, query), 200
            if method == "POST":
                return store.create_tag(conn, _payload(method, payload)), 201
        if len(segments) == 2 and segments[1] == "orphans" and method == "DELETE":
            return {"deleted": store.cleanup_orphan_tags(conn)}, 200
        if len(segments) == 2 and segments[1].isdigit():
            tag_id = int(segments[1])
            if method == "PUT":
                return store.rename_tag(conn, tag_id, _payload(method, payload)), 200
            if method == "DELETE":
                store.delete_tag(conn, tag_id)
                return {"deleted": True, "id": tag_id}, 200
        raise ApiError(404, "接口不存在", "not_found")

    if len(segments) == 3 and segments[0] == "notes" and segments[2] == "to-question":
        if method == "POST":
            return store.note_to_question(conn, _id(segments[1], "笔记 ID")), 201
        raise ApiError(404, "接口不存在", "not_found")

    if len(segments) >= 3 and segments[0] == "sessions" and segments[2] == "nodes":
        session_id = _id(segments[1], "会话 ID")
        if len(segments) == 3 and method == "POST":
            return store.add_session_node(conn, session_id, _payload(method, payload)), 201
        if len(segments) == 4 and segments[3].isdigit() and method == "DELETE":
            store.remove_session_node(conn, session_id, int(segments[3]))
            return {"deleted": True, "id": int(segments[3])}, 200
        raise ApiError(404, "接口不存在", "not_found")

    if segments[0] in store.VOCAB:
        kind = segments[0]
        if len(segments) == 1:
            if method == "GET":
                return store.list_vocab(conn, kind), 200
            if method == "POST":
                return store.create_vocab(conn, kind, _payload(method, payload)), 201
        if len(segments) == 2 and segments[1].isdigit():
            item_id = int(segments[1])
            if method == "GET":
                items = store.list_vocab(conn, kind)["items"]
                item = next((item for item in items if item["id"] == item_id), None)
                if item is None:
                    raise ApiError(404, "词库项不存在", "not_found")
                return item, 200
            if method == "PUT":
                return store.update_vocab(conn, kind, item_id, _payload(method, payload)), 200
            if method == "DELETE":
                store.delete_vocab(conn, kind, item_id)
                return {"deleted": True, "id": item_id}, 200
        raise ApiError(404, "接口不存在", "not_found")

    if segments[0] in store.GRAPHS and len(segments) >= 2:
        graph = segments[0]
        if segments[1] == "relation-types":
            if len(segments) == 2:
                if method == "GET":
                    return store.list_relation_types(conn, graph), 200
                if method == "POST":
                    return store.create_relation_type(conn, graph, _payload(method, payload)), 201
            if len(segments) == 3 and segments[2].isdigit():
                type_id = int(segments[2])
                if method == "PUT":
                    return (
                        store.update_relation_type(conn, graph, type_id, _payload(method, payload)),
                        200,
                    )
                if method == "DELETE":
                    store.delete_relation_type(conn, graph, type_id)
                    return {"deleted": True, "id": type_id}, 200
            raise ApiError(404, "接口不存在", "not_found")
        if segments[1] == "relations":
            if len(segments) == 2:
                if method == "GET":
                    return store.list_relations(conn, graph, query), 200
                if method == "POST":
                    return store.create_relation(conn, graph, _payload(method, payload)), 201
            if len(segments) == 3 and segments[2].isdigit():
                edge_id = int(segments[2])
                if method == "GET":
                    return store.fetch_relation(conn, graph, edge_id), 200
                if method == "PUT":
                    return store.update_relation(conn, graph, edge_id, _payload(method, payload)), 200
                if method == "DELETE":
                    store.delete_relation(conn, graph, edge_id)
                    return {"deleted": True, "id": edge_id}, 200
            raise ApiError(404, "接口不存在", "not_found")

    collection = segments[0]
    if collection in store.ENTITIES:
        if len(segments) == 1:
            if method == "GET":
                return store.list_entity(conn, collection, query), 200
            if method == "POST":
                return store.create_entity(conn, collection, _payload(method, payload)), 201
        if len(segments) == 2 and segments[1].isdigit():
            item_id = int(segments[1])
            if method == "GET":
                return store.fetch_entity(conn, collection, item_id), 200
            if method == "PUT":
                return store.update_entity(conn, collection, item_id, _payload(method, payload)), 200
            if method == "DELETE":
                store.delete_entity(conn, collection, item_id)
                return {"deleted": True, "id": item_id}, 200
        raise ApiError(404, "接口不存在", "not_found")

    raise ApiError(404, "接口不存在", "not_found")
