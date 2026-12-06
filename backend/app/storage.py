"""SQLite + JSON file persistence layer for NovaCode Bench."""

import json
import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional
from .config import DB_PATH, GENERATED_TASKS_DIR, REPORTS_DIR


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS repositories (
                repo_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                source_type TEXT NOT NULL,
                local_path TEXT NOT NULL,
                analysis_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS tasks (
                task_id TEXT PRIMARY KEY,
                repo_id TEXT NOT NULL,
                title TEXT NOT NULL,
                task_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS evaluations (
                eval_id TEXT PRIMARY KEY,
                task_id TEXT NOT NULL,
                model_name TEXT NOT NULL,
                eval_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS reports (
                report_id TEXT PRIMARY KEY,
                task_id TEXT NOT NULL,
                report_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS activity_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_type TEXT NOT NULL,
                message TEXT NOT NULL,
                is_demo INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );
            """
        )
        conn.commit()


def log_activity(event_type: str, message: str, created_at: str, is_demo: bool = False) -> None:
    with get_connection() as conn:
        conn.execute(
            "INSERT INTO activity_log (event_type, message, is_demo, created_at) VALUES (?, ?, ?, ?)",
            (event_type, message, 1 if is_demo else 0, created_at),
        )
        conn.commit()


def get_recent_activity(limit: int = 12) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT event_type, message, is_demo, created_at FROM activity_log ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [
            {
                "event_type": r["event_type"],
                "message": r["message"],
                "is_demo": bool(r["is_demo"]),
                "created_at": r["created_at"],
            }
            for r in rows
        ]


def save_repository(repo_id: str, name: str, source_type: str, local_path: str, analysis: Dict[str, Any], created_at: str) -> None:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO repositories (repo_id, name, source_type, local_path, analysis_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (repo_id, name, source_type, local_path, json.dumps(analysis), created_at),
        )
        conn.commit()


def list_repositories() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("SELECT local_path, analysis_json FROM repositories ORDER BY created_at DESC").fetchall()
        results = []
        for r in rows:
            data = json.loads(r["analysis_json"])
            data["local_path"] = r["local_path"]
            results.append(data)
        return results


def get_repository(repo_id: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT local_path, analysis_json FROM repositories WHERE repo_id = ?", (repo_id,)
        ).fetchone()
        if not row:
            return None
        data = json.loads(row["analysis_json"])
        data["local_path"] = row["local_path"]
        return data


def save_task(task: Dict[str, Any]) -> None:
    task_id = task["task_id"]
    with get_connection() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO tasks (task_id, repo_id, title, task_json, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (task_id, task["repo_id"], task["title"], json.dumps(task), task["created_at"]),
        )
        conn.commit()
    task_file = GENERATED_TASKS_DIR / f"{task_id}.json"
    task_file.write_text(json.dumps(task, indent=2), encoding="utf-8")


def list_tasks() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("SELECT task_json FROM tasks ORDER BY created_at DESC").fetchall()
        return [json.loads(r["task_json"]) for r in rows]


def get_task(task_id: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute("SELECT task_json FROM tasks WHERE task_id = ?", (task_id,)).fetchone()
        return json.loads(row["task_json"]) if row else None


def save_evaluation(evaluation: Dict[str, Any]) -> None:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO evaluations (eval_id, task_id, model_name, eval_json, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                evaluation["eval_id"],
                evaluation["task_id"],
                evaluation["model_name"],
                json.dumps(evaluation),
                evaluation["created_at"],
            ),
        )
        conn.commit()


def list_evaluations() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("SELECT eval_json FROM evaluations ORDER BY created_at DESC").fetchall()
        return [json.loads(r["eval_json"]) for r in rows]


def save_report(report: Dict[str, Any]) -> None:
    report_id = report["report_id"]
    with get_connection() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO reports (report_id, task_id, report_json, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (report_id, report["task_id"], json.dumps(report), report["created_at"]),
        )
        conn.commit()
    report_file = REPORTS_DIR / f"{report_id}.json"
    report_file.write_text(json.dumps(report, indent=2), encoding="utf-8")


def list_reports() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("SELECT report_json FROM reports ORDER BY created_at DESC").fetchall()
        return [json.loads(r["report_json"]) for r in rows]


def get_report(report_id: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute("SELECT report_json FROM reports WHERE report_id = ?", (report_id,)).fetchone()
        return json.loads(row["report_json"]) if row else None
