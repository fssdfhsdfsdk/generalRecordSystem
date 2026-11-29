"""Tests for optional 7z compression in the data release publisher."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import publish_data_release as publisher  # noqa: E402

ENV_KEYS = (
    "GRS_DATA_COMPRESS",
    "GRS_DATA_ENCRYPT",
    "GRS_DATA_PASSWORD",
    "GRS_7ZIP_PATH",
    "GRS_7Z_PATH",
)


def args(**overrides):
    values = {
        "compress": None,
        "encrypt": None,
        "password": None,
        "seven_zip": None,
    }
    values.update(overrides)
    return argparse.Namespace(**values)


class PublishDataReleaseTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = Path(tempfile.mkdtemp(prefix="grs-release-test-"))
        self.saved_env = {key: os.environ.get(key) for key in ENV_KEYS}
        for key in ENV_KEYS:
            os.environ.pop(key, None)
        self.data_dir = self.temp_dir / "data"
        self.data_dir.mkdir()
        (self.data_dir / "records.db").write_bytes(b"records")
        (self.data_dir / "qk.db").write_bytes(b"qk")

    def tearDown(self) -> None:
        for key, value in self.saved_env.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def make_fake_7z(self):
        exe = self.temp_dir / "fake7z"
        exe.write_text(
            "#!/usr/bin/env python3\n"
            "import pathlib, sys\n"
            "target = pathlib.Path(sys.argv[-2])\n"
            "target.write_bytes(b'fake-7z-archive')\n",
            encoding="utf-8",
        )
        exe.chmod(0o755)
        return exe

    def test_compression_is_disabled_by_default(self):
        config = publisher.compression_config(args())
        self.assertFalse(config["enabled"])
        self.assertFalse(config["encrypt"])
        self.assertIsNone(config["exe"])

    def test_compression_config_reads_env_and_validates(self):
        os.environ["GRS_DATA_COMPRESS"] = "1"
        with self.assertRaises(publisher.ReleaseError):
            publisher.compression_config(args())

        exe = self.make_fake_7z()
        os.environ["GRS_7ZIP_PATH"] = str(exe)
        config = publisher.compression_config(args())
        self.assertTrue(config["enabled"])
        self.assertFalse(config["encrypt"])
        self.assertEqual(config["exe"], exe)

        os.environ["GRS_DATA_ENCRYPT"] = "1"
        with self.assertRaises(publisher.ReleaseError):
            publisher.compression_config(args())

        os.environ["GRS_DATA_PASSWORD"] = "secret"
        encrypted = publisher.compression_config(args())
        self.assertTrue(encrypted["encrypt"])
        self.assertEqual(encrypted["password"], "secret")

    def test_cli_flags_override_env(self):
        os.environ["GRS_DATA_COMPRESS"] = "1"
        os.environ["GRS_DATA_ENCRYPT"] = "1"
        config = publisher.compression_config(args(compress=False, encrypt=False))
        self.assertFalse(config["enabled"])
        self.assertFalse(config["encrypt"])

    def test_create_archive_and_cleanup(self):
        exe = self.make_fake_7z()
        config = {
            "enabled": True,
            "encrypt": False,
            "password": "",
            "exe": exe,
        }
        archive, temp_dir = publisher.create_archive(config, self.data_dir, "stamp")
        self.assertTrue(archive.is_file())
        self.assertEqual(archive.read_bytes(), b"fake-7z-archive")
        self.assertEqual(archive.name, "data-stamp.7z")

        item = publisher.archive_upload_item(archive)
        self.assertEqual(item["asset"], "data-stamp.7z")
        self.assertEqual(item["size"], len(b"fake-7z-archive"))
        self.assertEqual(
            item["sha256"],
            hashlib.sha256(b"fake-7z-archive").hexdigest(),
        )

        publisher.cleanup_archive(archive, temp_dir)
        self.assertFalse(archive.exists())
        self.assertFalse(Path(temp_dir).exists())

    def test_release_matches_uses_upload_marker(self):
        files, _ = publisher.collect_files(self.data_dir)
        fingerprint = publisher.manifest_hash(files)
        upload_items = [
            {
                "asset": "data-stamp.7z",
                "size": 123,
                "sha256": "abc",
            }
        ]
        body = publisher.build_body(
            "sha",
            "subject",
            "master",
            files,
            fingerprint,
            upload_items=upload_items,
            compression={"enabled": True, "encrypt": False},
        )
        release = {
            "body": body,
            "assets": [{"name": "data-stamp.7z", "size": 123}],
        }
        self.assertTrue(
            publisher.release_matches(
                release, files, fingerprint, upload_items=upload_items
            )
        )
        release["assets"][0]["size"] = 124
        self.assertFalse(
            publisher.release_matches(
                release, files, fingerprint, upload_items=upload_items
            )
        )
        release["assets"][0]["size"] = 123
        release["body"] = release["body"].replace(
            publisher.UPLOAD_MARKER, "data-upload-other:"
        )
        self.assertFalse(
            publisher.release_matches(
                release, files, fingerprint, upload_items=upload_items
            )
        )

    def test_build_body_records_upload_mode(self):
        files, _ = publisher.collect_files(self.data_dir)
        fingerprint = publisher.manifest_hash(files)
        plain = publisher.build_body(
            "sha", "subject", "master", files, fingerprint
        )
        self.assertIn("逐文件", plain)
        self.assertNotIn(publisher.UPLOAD_MARKER, plain)

        compressed = publisher.build_body(
            "sha",
            "subject",
            "master",
            files,
            fingerprint,
            upload_items=[{"asset": "a.7z", "size": 1, "sha256": "x"}],
            compression={"enabled": True, "encrypt": True},
        )
        self.assertIn("7z 加密压缩包", compressed)
        self.assertIn(publisher.UPLOAD_MARKER, compressed)


if __name__ == "__main__":
    unittest.main()
