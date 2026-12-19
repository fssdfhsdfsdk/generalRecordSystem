"""Tests for record chains in the general records subsystem."""

from __future__ import annotations

import json
import shutil
import sqlite3
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

import server
from backend.records import store as records_store


class RecordChainApiTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = Path(tempfile.mkdtemp(prefix="grs-chain-test-"))
        self.db_path = self.temp_dir / "records.db"
        self.httpd = server.create_server(
            "127.0.0.1",
            0,
            self.db_path,
            plan_db_path=self.temp_dir / "plans.db",
            docs_db_path=self.temp_dir / "docs.db",
        )
        self.base = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self) -> None:
        self.httpd.shutdown()
        self.httpd.server_close()
        self.thread.join(timeout=5)
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def request(self, method: str, path: str, payload=None):
        data = None
        headers = {}
        if payload is not None:
            data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(
            self.base + path, data=data, method=method, headers=headers
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as response:
                return response.status, json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            return exc.code, json.loads(exc.read().decode("utf-8"))

    def make_record(self, title="记录一", tag=None):
        record_type = self.request("GET", "/api/types")[1]["types"][0]
        fields = [
            {"field_id": field["id"], "value": f"{title}-{field['field_name']}"}
            for field in record_type["fields"]
        ]
        payload = {"type_id": record_type["id"], "title": title, "fields": fields}
        if tag:
            payload["tags"] = [tag]
        status, record = self.request("POST", "/api/records", payload)
        self.assertEqual(status, 201, record)
        return record, record_type

    def test_default_chain_types_and_chain_lifecycle(self):
        status, data = self.request("GET", "/api/record-chain-types")
        self.assertEqual(status, 200)
        self.assertGreaterEqual(len(data["types"]), 3)
        chain_type = data["types"][0]
        self.assertTrue(chain_type["fields"])

        record1, _ = self.make_record("记录一", tag="链标签")
        record2, _ = self.make_record("记录二")
        fields = [
            {"field_id": field["id"], "value": f"内容:{field['field_name']}"}
            for field in chain_type["fields"]
        ]
        status, chain = self.request("POST", "/api/record-chains", {
            "type_id": chain_type["id"],
            "title": "我的记录链",
            "tags": ["链标签"],
            "fields": fields,
            "record_ids": [record1["id"]],
        })
        self.assertEqual(status, 201, chain)
        self.assertEqual(chain["record_count"], 1)
        self.assertEqual(chain["tags"], ["链标签"])
        self.assertEqual(chain["records"][0]["title"], "记录一")

        status, listed = self.request("GET", "/api/record-chains?tag_q=%E9%93%BE")
        self.assertEqual(status, 200)
        self.assertEqual(listed["total"], 1)
        self.assertEqual(listed["record_chains"][0]["record_count"], 1)

        status, records = self.request("GET", "/api/records")
        row = next(r for r in records["records"] if r["id"] == record1["id"])
        self.assertEqual(row["chain_count"], 1)
        self.assertEqual(row["chains"][0]["title"], "我的记录链")
        detail = self.request("GET", f"/api/records/{record1['id']}")[1]
        self.assertEqual(detail["chains"][0]["id"], chain["id"])

        status, chain = self.request(
            "POST", f"/api/record-chains/{chain['id']}/records",
            {"record_ids": [record2["id"]]},
        )
        self.assertEqual(status, 200)
        self.assertEqual(chain["record_count"], 2)
        status, chain = self.request(
            "DELETE", f"/api/record-chains/{chain['id']}/records/{record2['id']}"
        )
        self.assertEqual(status, 200)
        self.assertEqual(chain["record_count"], 1)

        self.assertEqual(self.request("DELETE", f"/api/records/{record1['id']}")[0], 200)
        chain = self.request("GET", f"/api/record-chains/{chain['id']}")[1]
        self.assertEqual(chain["record_count"], 0)

        status, _ = self.request(
            "DELETE", f"/api/record-chain-types/{chain_type['id']}"
        )
        self.assertEqual(status, 409)
        self.assertEqual(
            self.request("DELETE", f"/api/record-chains/{chain['id']}")[0], 200
        )
        self.assertEqual(
            self.request("DELETE", f"/api/record-chain-types/{chain_type['id']}")[0], 200
        )

    def test_tag_library_can_filter_by_record_chain(self):
        record, record_type = self.make_record("带标签记录", tag="共享标签")
        status, data = self.request("POST", "/api/records", {
            "type_id": record_type["id"],
            "title": "另一条记录",
            "fields": [
                {"field_id": field["id"], "value": "x"}
                for field in record_type["fields"]
            ],
            "tags": ["记录标签"],
        })
        self.assertEqual(status, 201, data)

        chain_type = self.request("GET", "/api/record-chain-types")[1]["types"][0]
        for title, tags in (
            ("链一", ["链标签", "共享标签"]),
            ("链二", ["链标签"]),
        ):
            status, chain = self.request("POST", "/api/record-chains", {
                "type_id": chain_type["id"],
                "title": title,
                "tags": tags,
                "fields": [],
            })
            self.assertEqual(status, 201, chain)

        status, data = self.request("GET", "/api/tags?sort=name&type_id=record_chain")
        self.assertEqual(status, 200)
        self.assertEqual(
            {tag["name"]: tag["count"] for tag in data["tags"]},
            {"共享标签": 1, "链标签": 2},
        )

        status, data = self.request(
            "GET", "/api/tags?sort=name&type_id=record_chain&q=%E9%93%BE"
        )
        self.assertEqual(status, 200)
        self.assertEqual(
            [(tag["name"], tag["count"]) for tag in data["tags"]],
            [("链标签", 2)],
        )

        status, data = self.request(
            "GET",
            f"/api/tags?sort=name&type_id={record_type['id']},record_chain",
        )
        self.assertEqual(status, 200)
        self.assertEqual(
            {tag["name"]: tag["count"] for tag in data["tags"]},
            {"共享标签": 2, "记录标签": 1, "链标签": 2},
        )

    def test_chain_tags_are_shared_and_cleaned(self):
        record, _ = self.make_record("带标签记录")
        chain_type = self.request("GET", "/api/record-chain-types")[1]["types"][0]
        status, chain = self.request("POST", "/api/record-chains", {
            "type_id": chain_type["id"],
            "title": "只被链使用的标签",
            "tags": ["仅链标签"],
            "fields": [],
        })
        self.assertEqual(status, 201, chain)
        tags = self.request("GET", "/api/tags?sort=name")[1]["tags"]
        only_chain = next(t for t in tags if t["name"] == "仅链标签")
        self.assertEqual(only_chain["count"], 1)
        status, data = self.request("DELETE", "/api/tags/orphans")
        self.assertEqual(status, 200)
        self.assertEqual(data["deleted"], 0)
        status, data = self.request("DELETE", f"/api/record-chains/{chain['id']}")
        self.assertEqual(status, 200)
        self.assertEqual(self.request("GET", f"/api/records/{record['id']}")[0], 200)


class RecordChainCompatibilityTestCase(unittest.TestCase):
    def test_existing_database_is_upgraded_without_losing_records(self):
        temp_dir = Path(tempfile.mkdtemp(prefix="grs-chain-upgrade-"))
        db_path = temp_dir / "records.db"
        try:
            records_store.init_db(db_path)
            conn = sqlite3.connect(str(db_path))
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA foreign_keys = ON")
            record = records_store.create_record(conn, {
                "type_id": 1,
                "title": "旧记录",
                "fields": [],
                "tags": ["旧标签"],
            })
            # Simulate a database created before record chains existed.
            for table in (
                "record_chain_tags", "record_chain_links",
                "record_chain_field_values", "record_chains",
                "record_chain_type_fields", "record_chain_types",
            ):
                conn.execute(f"DROP TABLE IF EXISTS {table}")
            conn.execute(
                "DELETE FROM app_meta WHERE key = 'record_chain_seed_version'"
            )
            conn.commit()
            conn.close()

            records_store.init_db(db_path)
            conn = sqlite3.connect(str(db_path))
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA foreign_keys = ON")
            self.assertEqual(records_store.fetch_record(conn, record["id"])["title"], "旧记录")
            self.assertGreater(len(records_store.list_chain_types(conn)), 0)
            self.assertEqual(records_store.list_record_chains(conn, {}), [])
            conn.close()
        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
