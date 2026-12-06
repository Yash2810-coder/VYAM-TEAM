"""Safe repository intake and static code analysis service (Python, C, C++, Java)."""

import ast
import os
import re
import shutil
import subprocess
import tempfile
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any, Dict, List, Optional, Tuple

import httpx

from ..config import REPOS_STORAGE_DIR, SAMPLE_PROJECT_DIR, SAMPLE_PROJECTS_DIR

LANGUAGE_MAP = {
    ".py": "Python",
    ".c": "C",
    ".h": "C",
    ".cpp": "C++",
    ".cc": "C++",
    ".cxx": "C++",
    ".hpp": "C++",
    ".java": "Java",
    ".ts": "TypeScript",
    ".tsx": "TypeScript",
    ".js": "JavaScript",
    ".jsx": "JavaScript",
    ".json": "JSON",
    ".md": "Markdown",
    ".yml": "YAML",
    ".yaml": "YAML",
    ".html": "HTML",
    ".css": "CSS",
    ".sql": "SQL",
    ".sh": "Shell",
    ".ps1": "PowerShell",
}

SOURCE_EXTENSIONS = {".py", ".c", ".h", ".cpp", ".cc", ".cxx", ".hpp", ".java", ".ts", ".tsx", ".js", ".jsx"}

IGNORED_DIRS = {
    ".git",
    "__pycache__",
    "node_modules",
    ".pytest_cache",
    ".venv",
    "venv",
    "dist",
    "build",
    ".mypy_cache",
}

MAX_ZIP_BYTES = 25 * 1024 * 1024  # 25 MB uncompressed safety limit
MAX_ZIP_FILES = 600


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def is_git_available() -> bool:
    return shutil.which("git") is not None


def _is_test_file(rel_path: str) -> bool:
    name = Path(rel_path).name.lower()
    parts = [p.lower() for p in Path(rel_path).parts]
    return (
        name.startswith("test_")
        or name.endswith("_test.py")
        or name.endswith("_test.c")
        or name.endswith("_test.cpp")
        or name.endswith("test.java")
        or name.startswith("test") and name.endswith(".java")
        or ".test." in name
        or ".spec." in name
        or "tests" in parts
        or "test" in parts
    )


def safe_extract_zip(zip_bytes_path: Path, dest_dir: Path) -> None:
    """Safely extract a ZIP archive, preventing Zip Slip, symlinks, and zip bombs."""
    dest_resolved = dest_dir.resolve()
    total_size = 0

    with zipfile.ZipFile(zip_bytes_path, "r") as zf:
        infos = zf.infolist()
        if len(infos) > MAX_ZIP_FILES:
            raise ValueError(f"Archive exceeds maximum allowed file count ({MAX_ZIP_FILES}).")

        for info in infos:
            if info.file_size < 0:
                raise ValueError("Invalid negative file size in archive.")
            total_size += info.file_size
            if total_size > MAX_ZIP_BYTES:
                raise ValueError("Archive exceeds 25 MB uncompressed size limit.")

            unix_mode = (info.external_attr >> 16) & 0o170000
            if unix_mode == 0o120000:
                raise ValueError(f"Unsafe symlink entry rejected: {info.filename}")

            posix = PurePosixPath(info.filename)
            if posix.is_absolute() or ".." in posix.parts:
                raise ValueError(f"Unsafe path rejected (path traversal): {info.filename}")

            target_path = (dest_resolved / Path(*posix.parts)).resolve()
            if not str(target_path).startswith(str(dest_resolved)):
                raise ValueError(f"Unsafe path rejected: {info.filename}")

        for info in infos:
            posix = PurePosixPath(info.filename)
            if not posix.parts:
                continue
            target_path = (dest_resolved / Path(*posix.parts)).resolve()
            if info.is_dir():
                target_path.mkdir(parents=True, exist_ok=True)
            else:
                target_path.parent.mkdir(parents=True, exist_ok=True)
                with zf.open(info, "r") as src, open(target_path, "wb") as dst:
                    shutil.copyfileobj(src, dst)

    # Flatten single top-level wrapper folder if present (common in GitHub ZIP downloads)
    entries = [e for e in dest_dir.iterdir() if e.name != "__MACOSX"]
    if len(entries) == 1 and entries[0].is_dir():
        wrapper = entries[0]
        for child in list(wrapper.iterdir()):
            shutil.move(str(child), str(dest_dir / child.name))
        wrapper.rmdir()


def clone_github_repo(url: str, branch: Optional[str] = None) -> Tuple[str, str, Path]:
    """Import a public GitHub/GitLab repository via Git CLI or safe HTTPS ZIP archive fallback."""
    clean_url = url.strip().rstrip("/")
    match = re.match(
        r"^https://(github\.com|gitlab\.com)/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(\.git)?$",
        clean_url,
    )
    if not match:
        raise ValueError(
            "Only public https://github.com/<owner>/<repo> or https://gitlab.com/<owner>/<repo> URLs are permitted."
        )

    host, owner, repo_name = match.group(1), match.group(2), match.group(3)
    repo_id = f"repo-{uuid.uuid4().hex[:8]}"
    dest_dir = REPOS_STORAGE_DIR / repo_id

    if is_git_available():
        cmd = ["git", "clone", "--depth", "1"]
        if branch:
            cmd.extend(["--branch", branch.strip()])
        cmd.extend([clean_url, str(dest_dir)])
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=45, shell=False)
        if proc.returncode == 0:
            return repo_id, repo_name, dest_dir
        if dest_dir.exists():
            shutil.rmtree(dest_dir, ignore_errors=True)
        raise RuntimeError(f"Git clone failed: {proc.stderr.strip() or proc.stdout.strip()}")

    # Fallback when git CLI is unavailable: download public GitHub/GitLab archive ZIP safely
    candidate_branches = [branch.strip()] if branch else ["main", "master"]
    last_err = "Unable to download archive."
    dest_dir.mkdir(parents=True, exist_ok=True)
    for br in candidate_branches:
        if host == "github.com":
            zip_url = f"https://github.com/{owner}/{repo_name}/archive/refs/heads/{br}.zip"
        else:
            zip_url = f"https://gitlab.com/{owner}/{repo_name}/-/archive/{br}/{repo_name}-{br}.zip"
        try:
            resp = httpx.get(zip_url, follow_redirects=True, timeout=30.0)
            if resp.status_code == 200 and len(resp.content) > 0:
                if len(resp.content) > MAX_ZIP_BYTES:
                    raise ValueError("Remote repository archive exceeds 25 MB limit.")
                with tempfile.NamedTemporaryFile(delete=False, suffix=".zip") as tmp:
                    tmp.write(resp.content)
                    tmp_path = Path(tmp.name)
                try:
                    safe_extract_zip(tmp_path, dest_dir)
                finally:
                    tmp_path.unlink(missing_ok=True)
                return repo_id, repo_name, dest_dir
            last_err = f"HTTP {resp.status_code} fetching {zip_url}"
        except Exception as exc:
            last_err = str(exc)

    shutil.rmtree(dest_dir, ignore_errors=True)
    raise RuntimeError(f"Repository import failed (Git CLI absent and archive download failed): {last_err}")


def register_sample_repo() -> Tuple[str, str, Path]:
    """Ensure the built-in Python sample project is registered as a working copy."""
    repo_id = "repo-sample-pycart"
    dest_dir = REPOS_STORAGE_DIR / repo_id
    if dest_dir.exists():
        shutil.rmtree(dest_dir, ignore_errors=True)
    shutil.copytree(SAMPLE_PROJECT_DIR, dest_dir)
    return repo_id, "pycart-billing (Sample Python)", dest_dir


def register_all_sample_repos() -> List[Tuple[str, str, Path]]:
    """Register built-in Python, C, C++, and Java sample repositories."""
    registered = [register_sample_repo()]
    extra_samples = [
        ("repo-sample-c-ringbuf", "c-ringbuf (Sample C)", SAMPLE_PROJECTS_DIR / "c-ringbuf"),
        ("repo-sample-cpp-ratelimit", "cpp-ratelimit (Sample C++)", SAMPLE_PROJECTS_DIR / "cpp-ratelimit"),
        ("repo-sample-java-invoice", "java-invoice (Sample Java)", SAMPLE_PROJECTS_DIR / "java-invoice"),
    ]
    for repo_id, label, src_dir in extra_samples:
        if src_dir.exists():
            dest_dir = REPOS_STORAGE_DIR / repo_id
            if dest_dir.exists():
                shutil.rmtree(dest_dir, ignore_errors=True)
            shutil.copytree(src_dir, dest_dir)
            registered.append((repo_id, label, dest_dir))
    return registered


def _extract_python_symbols(file_path: Path, rel_path: str) -> List[Dict[str, Any]]:
    symbols: List[Dict[str, Any]] = []
    try:
        source = file_path.read_text(encoding="utf-8", errors="ignore")
        tree = ast.parse(source)
    except Exception:
        return symbols

    for node in tree.body:
        if isinstance(node, ast.FunctionDef):
            args = [a.arg for a in node.args.args]
            symbols.append(
                {
                    "name": node.name,
                    "kind": "function",
                    "file": rel_path,
                    "line": node.lineno,
                    "signature": f"def {node.name}({', '.join(args)})",
                    "docstring": ast.get_docstring(node),
                }
            )
        elif isinstance(node, ast.ClassDef):
            symbols.append(
                {
                    "name": node.name,
                    "kind": "class",
                    "file": rel_path,
                    "line": node.lineno,
                    "signature": f"class {node.name}",
                    "docstring": ast.get_docstring(node),
                }
            )
            for item in node.body:
                if isinstance(item, ast.FunctionDef):
                    args = [a.arg for a in item.args.args]
                    symbols.append(
                        {
                            "name": f"{node.name}.{item.name}",
                            "kind": "method",
                            "file": rel_path,
                            "line": item.lineno,
                            "signature": f"def {item.name}({', '.join(args)})",
                            "docstring": ast.get_docstring(item),
                        }
                    )
    return symbols


def _extract_brace_symbols(file_path: Path, rel_path: str, ext: str) -> List[Dict[str, Any]]:
    """Extract classes, functions, and methods from C, C++, and Java source files."""
    symbols: List[Dict[str, Any]] = []
    try:
        lines = file_path.read_text(encoding="utf-8", errors="ignore").splitlines()
    except Exception:
        return symbols

    class_re = re.compile(r"^\s*(?:public\s+|private\s+|protected\s+)?(?:class|struct)\s+([A-Za-z_]\w*)")
    if ext == ".java":
        fn_re = re.compile(
            r"^\s*(?:public|private|protected)?\s*(?:static\s+)?([\w<>\[\]]+\s+[A-Za-z_]\w*\s*\([^)]*\))\s*\{"
        )
    else:
        fn_re = re.compile(
            r"^\s*((?:[\w:*&<>]+\s+)+[A-Za-z_]\w*(?:::[A-Za-z_]\w*)?\s*\([^;{}]*\))\s*(?:const\s*)?\{"
        )

    for idx, line in enumerate(lines, start=1):
        cm = class_re.match(line)
        if cm:
            symbols.append(
                {
                    "name": cm.group(1),
                    "kind": "class",
                    "file": rel_path,
                    "line": idx,
                    "signature": line.strip().rstrip("{").strip(),
                    "docstring": None,
                }
            )
            continue
        fm = fn_re.match(line)
        if fm:
            sig = fm.group(1).strip()
            name_part = sig.split("(", 1)[0].strip().split()[-1]
            if name_part in {"if", "for", "while", "switch", "catch"}:
                continue
            symbols.append(
                {
                    "name": name_part,
                    "kind": "method" if "::" in name_part or ext == ".java" else "function",
                    "file": rel_path,
                    "line": idx,
                    "signature": sig,
                    "docstring": None,
                }
            )
    return symbols


def _build_tree(root: Path, current: Path) -> List[Dict[str, Any]]:
    nodes: List[Dict[str, Any]] = []
    try:
        entries = sorted(current.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))
    except OSError:
        return nodes

    for entry in entries:
        if entry.name in IGNORED_DIRS or entry.name.startswith(".") and entry.name not in {".env.example"}:
            continue
        rel_path = entry.relative_to(root).as_posix()
        if entry.is_dir():
            children = _build_tree(root, entry)
            nodes.append(
                {
                    "name": entry.name,
                    "path": rel_path,
                    "type": "directory",
                    "language": None,
                    "size": 0,
                    "is_test": "test" in entry.name.lower(),
                    "children": children,
                }
            )
        else:
            ext = entry.suffix.lower()
            nodes.append(
                {
                    "name": entry.name,
                    "path": rel_path,
                    "type": "file",
                    "language": LANGUAGE_MAP.get(ext, "Text"),
                    "size": entry.stat().st_size,
                    "is_test": _is_test_file(rel_path),
                    "children": None,
                }
            )
    return nodes


def analyze_repository_dir(
    repo_id: str,
    name: str,
    local_path: Path,
    source_type: str,
    source_url: Optional[str] = None,
) -> Dict[str, Any]:
    """Perform static analysis on a repository directory without executing any repo code."""
    languages: Dict[str, int] = {}
    source_files: List[str] = []
    test_files: List[str] = []
    symbols: List[Dict[str, Any]] = []
    total_files = 0
    total_lines = 0

    for root, dirs, files in os.walk(local_path):
        dirs[:] = [d for d in dirs if d not in IGNORED_DIRS and not d.startswith(".")]
        for fname in sorted(files):
            fpath = Path(root) / fname
            rel_path = fpath.relative_to(local_path).as_posix()
            total_files += 1
            ext = fpath.suffix.lower()
            lang = LANGUAGE_MAP.get(ext)
            if lang and lang not in {"JSON", "Markdown", "YAML"}:
                languages[lang] = languages.get(lang, 0) + 1

            try:
                content = fpath.read_text(encoding="utf-8", errors="ignore")
                total_lines += len(content.splitlines())
            except Exception:
                pass

            if _is_test_file(rel_path):
                test_files.append(rel_path)
            elif ext in SOURCE_EXTENSIONS:
                source_files.append(rel_path)

            if not _is_test_file(rel_path):
                if ext == ".py":
                    symbols.extend(_extract_python_symbols(fpath, rel_path))
                elif ext in {".c", ".h", ".cpp", ".cc", ".cxx", ".hpp", ".java"}:
                    symbols.extend(_extract_brace_symbols(fpath, rel_path, ext))

    primary_language = max(languages.items(), key=lambda kv: kv[1])[0] if languages else "Python"
    file_tree = _build_tree(local_path, local_path)

    return {
        "repo_id": repo_id,
        "name": name,
        "source_type": source_type,
        "source_url": source_url,
        "created_at": _now_iso(),
        "languages": languages or {"Python": len(source_files)},
        "primary_language": primary_language,
        "total_files": total_files,
        "source_files_count": len(source_files),
        "test_files_count": len(test_files),
        "total_lines": total_lines,
        "source_files": source_files,
        "test_files": test_files,
        "symbols": symbols,
        "file_tree": file_tree,
        "existing_test_status": f"{len(test_files)} test file(s) discovered" if test_files else "No existing tests found",
    }


def read_repo_file(local_path: Path, rel_path: str) -> str:
    """Safely read a file inside a repository directory."""
    root = local_path.resolve()
    target = (root / rel_path).resolve()
    if not str(target).startswith(str(root)):
        raise ValueError("Invalid file path outside repository boundary.")
    if not target.is_file():
        raise FileNotFoundError(f"File not found: {rel_path}")
    return target.read_text(encoding="utf-8", errors="replace")
