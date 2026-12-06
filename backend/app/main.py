"""FastAPI entry point for NovaCode Bench — AI-Powered Coding Task Factory."""

import json
import shutil
import tempfile
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Optional

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel

from .config import ENV_PATH, REPOS_STORAGE_DIR, discover_toolchain_bins, settings
from .schemas import (
    AnalyzeRepoRequest,
    CodeAnalyzeRequest,
    EvaluationRunRequest,
    GitHubImportRequest,
    ReferenceCodeRequest,
    TaskGenerateRequest,
    TaskUpdateRequest,
    TestGenerateRequest,
    ValidationRunRequest,
)
from .services.code_analytics import analyze_code, analyze_repository_quality
from .services.llm_service import (
    C_RINGBUF_FIXED,
    CPP_RATELIMIT_FIXED,
    JAVA_INVOICE_FIXED,
    PYCART_INVENTORY_FIXED,
    PYCART_PRICING_FIXED,
    generate_ai_candidate_solution,
    generate_ai_code_review,
    generate_benchmark_task,
    generate_reference_solution,
    generate_test_suite,
    test_llm_connection,
)
from .services.repo_analyzer import (
    analyze_repository_dir,
    clone_github_repo,
    is_git_available,
    read_repo_file,
    register_all_sample_repos,
    register_sample_repo,
    safe_extract_zip,
)
from .services.test_runner import (
    execute_pytest_suite,
    generate_unified_diff,
    is_docker_available,
)
from .storage import (
    get_recent_activity,
    get_report,
    get_repository,
    get_task,
    init_db,
    list_evaluations,
    list_reports,
    list_repositories,
    list_tasks,
    log_activity,
    save_evaluation,
    save_report,
    save_repository,
    save_task,
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _seed_initial_workspace() -> None:
    """Ensure built-in Python, C, C++, and Java sample repositories exist on first launch."""
    existing_ids = {r["repo_id"] for r in list_repositories()}
    for repo_id, name, dest_dir in register_all_sample_repos():
        if repo_id not in existing_ids:
            analysis = analyze_repository_dir(repo_id, name, dest_dir, source_type="sample")
            save_repository(repo_id, name, "sample", str(dest_dir), analysis, analysis["created_at"])
            log_activity("repository", f"Loaded built-in sample repository: {name}", _now_iso(), is_demo=True)

            if repo_id == "repo-sample-pycart":
                task = generate_benchmark_task(
                    analysis=analysis,
                    repo_dir=dest_dir,
                    language="Python",
                    difficulty="Intermediate",
                    category="Bug fixing",
                    scope="Pricing & Coupon Edge Cases",
                    constraints="Maintain backwards compatibility with CartItem, Coupon, and OrderSummary.",
                    target_file="pycart/pricing.py",
                )
                task["task_id"] = "task-sample-pricing"
                ref = generate_reference_solution(task, dest_dir)
                ref["analytics"] = analyze_code(ref["modified_code"], ref["target_file"], "Python")
                ref["original_analytics"] = analyze_code(ref["original_code"], ref["target_file"], "Python")
                task["reference"] = ref
                task["test_suite"] = generate_test_suite(task, dest_dir)
                save_task(task)
                log_activity("task", f"Seeded starter benchmark task: {task['title']}", _now_iso(), is_demo=True)

    # Backfill analytics on existing stored tasks if missing
    for t in list_tasks():
        ref = t.get("reference")
        if ref and not ref.get("analytics"):
            lang = t.get("language")
            ref["analytics"] = analyze_code(ref["modified_code"], ref["target_file"], lang)
            ref["original_analytics"] = analyze_code(ref["original_code"], ref["target_file"], lang)
            save_task(t)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    _seed_initial_workspace()
    yield


app = FastAPI(
    title="NovaCode Bench API",
    description="AI-Powered Coding Task Factory & Benchmark Validation Engine",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=settings.cors_origin_regex or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SettingsUpdateRequest(BaseModel):
    novacode_mode: Optional[str] = None
    llm_provider: Optional[str] = None
    llm_model: Optional[str] = None
    llm_base_url: Optional[str] = None
    api_key: Optional[str] = None
    persist_to_env: bool = False
    prefer_docker_sandbox: Optional[bool] = None
    test_timeout_seconds: Optional[int] = None


class GenerateSolutionRequest(BaseModel):
    task_id: str


def _persist_env_updates(updates: Dict[str, str]) -> None:
    """Safely update gitignored .env file without ever exposing keys to frontend."""
    lines = ENV_PATH.read_text(encoding="utf-8").splitlines() if ENV_PATH.exists() else []
    seen = set()
    new_lines = []
    for ln in lines:
        stripped = ln.strip()
        if not stripped or stripped.startswith("#") or "=" not in ln:
            new_lines.append(ln)
            continue
        k = ln.split("=", 1)[0].strip()
        if k in updates:
            new_lines.append(f"{k}={updates[k]}")
            seen.add(k)
        else:
            new_lines.append(ln)
    for k, v in updates.items():
        if k not in seen:
            new_lines.append(f"{k}={v}")
    ENV_PATH.write_text("\n".join(new_lines) + "\n", encoding="utf-8")


@app.get("/healthz")
def root_health_probe() -> Dict[str, str]:
    return {"status": "ok"}


@app.get("/api/health")
def health_check() -> Dict[str, Any]:
    bins = discover_toolchain_bins()
    return {
        "status": "ok",
        "service": "NovaCode Bench API",
        "ai_mode": "live_llm" if settings.is_live_ai else "demo",
        "llm_provider": settings.llm_provider,
        "llm_model": settings.llm_model,
        "last_ai_error": settings.last_ai_error,
        "docker_available": is_docker_available(),
        "git_available": is_git_available(),
        "toolchains": {
            "python": True,
            "c": "zig" in bins and "node" in bins,
            "cpp": "zig" in bins and "node" in bins,
            "java": "javac" in bins and "java" in bins,
        },
        "timestamp": _now_iso(),
    }


@app.get("/api/settings")
def get_runtime_settings() -> Dict[str, Any]:
    bins = discover_toolchain_bins()
    return {
        "novacode_mode": settings.novacode_mode,
        "ai_mode": "live_llm" if settings.is_live_ai else "demo",
        "has_api_key": bool(settings.active_api_key),
        "llm_provider": settings.llm_provider,
        "llm_model": settings.llm_model,
        "llm_base_url": settings.llm_base_url,
        "last_ai_error": settings.last_ai_error,
        "prefer_docker_sandbox": settings.prefer_docker_sandbox,
        "docker_available": is_docker_available(),
        "git_available": is_git_available(),
        "toolchains": {
            "python": True,
            "c": "zig" in bins and "node" in bins,
            "cpp": "zig" in bins and "node" in bins,
            "java": "javac" in bins and "java" in bins,
        },
        "test_timeout_seconds": settings.test_timeout_seconds,
    }


@app.post("/api/settings")
def update_runtime_settings(payload: SettingsUpdateRequest) -> Dict[str, Any]:
    env_updates: Dict[str, str] = {}
    if payload.novacode_mode in {"auto", "demo", "live"}:
        settings.novacode_mode = payload.novacode_mode
        env_updates["NOVACODE_MODE"] = payload.novacode_mode
    if payload.llm_provider:
        settings.llm_provider = payload.llm_provider.strip()
        env_updates["LLM_PROVIDER"] = settings.llm_provider
    if payload.llm_model is not None and payload.llm_model.strip():
        settings.llm_model = payload.llm_model.strip()
        env_updates["LLM_MODEL"] = settings.llm_model
    if payload.llm_base_url is not None:
        settings.llm_base_url = payload.llm_base_url.strip()
        env_updates["LLM_BASE_URL"] = settings.llm_base_url
    if payload.api_key is not None and payload.api_key.strip():
        clean_key = payload.api_key.strip()
        prov = settings.llm_provider.lower()
        if prov == "anthropic":
            settings.anthropic_api_key = clean_key
            env_updates["ANTHROPIC_API_KEY"] = clean_key
        elif prov in {"openai", "openai_compatible"}:
            settings.openai_api_key = clean_key
            env_updates["OPENAI_API_KEY"] = clean_key
        else:
            settings.llm_api_key = clean_key
            env_updates["LLM_API_KEY"] = clean_key
        settings.last_ai_error = None
    if payload.prefer_docker_sandbox is not None:
        settings.prefer_docker_sandbox = payload.prefer_docker_sandbox
    if payload.test_timeout_seconds is not None and 5 <= payload.test_timeout_seconds <= 120:
        settings.test_timeout_seconds = payload.test_timeout_seconds
    if payload.persist_to_env and env_updates:
        _persist_env_updates(env_updates)
    return get_runtime_settings()


@app.post("/api/settings/test-connection")
def verify_ai_connection() -> Dict[str, Any]:
    return test_llm_connection()


@app.get("/api/repositories")
def get_repositories() -> Dict[str, Any]:
    repos = list_repositories()
    for r in repos:
        r.pop("local_path", None)
    return {"repositories": repos}


@app.post("/api/repository/load-sample")
def load_sample_repository() -> Dict[str, Any]:
    loaded = []
    for repo_id, name, dest_dir in register_all_sample_repos():
        analysis = analyze_repository_dir(repo_id, name, dest_dir, source_type="sample")
        save_repository(repo_id, name, "sample", str(dest_dir), analysis, analysis["created_at"])
        loaded.append(analysis)
    log_activity("repository", f"Reloaded {len(loaded)} sample repositories (Python, C, C++, Java)", _now_iso(), is_demo=True)
    return {"repository": loaded[0], "repositories": loaded}


@app.post("/api/repository/evaluate-project")
def evaluate_entire_project(payload: AnalyzeRepoRequest) -> Dict[str, Any]:
    repo = get_repository(payload.repo_id)
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found.")
    local_path = Path(repo["local_path"])
    if not local_path.exists():
        raise HTTPException(status_code=404, detail="Repository directory missing on disk.")
    audit = analyze_repository_quality(local_path, repo.get("source_files", []))
    log_activity(
        "analysis",
        f"Audited project '{repo['name']}': Avg Quality {audit['average_quality_score']}/100, {audit['total_bugs']} bug(s) across {audit['files_analyzed']} file(s)",
        _now_iso(),
    )
    return {"repo_id": repo["repo_id"], "repo_name": repo["name"], "audit": audit}


@app.post("/api/repository/upload")
async def upload_zip_repository(file: UploadFile = File(...)) -> Dict[str, Any]:
    if not file.filename or not file.filename.lower().endswith(".zip"):
        raise HTTPException(status_code=400, detail="Only .zip repository archives are supported.")

    repo_id = f"repo-{uuid.uuid4().hex[:8]}"
    repo_name = Path(file.filename).stem
    dest_dir = REPOS_STORAGE_DIR / repo_id
    dest_dir.mkdir(parents=True, exist_ok=True)

    with tempfile.NamedTemporaryFile(delete=False, suffix=".zip") as tmp:
        tmp_path = Path(tmp.name)
        content = await file.read()
        if len(content) > 25 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="ZIP archive exceeds 25 MB upload limit.")
        tmp.write(content)

    try:
        safe_extract_zip(tmp_path, dest_dir)
    except ValueError as exc:
        shutil.rmtree(dest_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        shutil.rmtree(dest_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail=f"Failed to extract ZIP: {exc}")
    finally:
        tmp_path.unlink(missing_ok=True)

    analysis = analyze_repository_dir(repo_id, repo_name, dest_dir, source_type="zip")
    save_repository(repo_id, repo_name, "zip", str(dest_dir), analysis, analysis["created_at"])
    log_activity("repository", f"Uploaded ZIP repository: {repo_name} ({analysis['total_files']} files)", _now_iso())
    return {"repository": analysis}


@app.post("/api/repository/import-github")
def import_github_repository(payload: GitHubImportRequest) -> Dict[str, Any]:
    try:
        repo_id, repo_name, dest_dir = clone_github_repo(payload.url, payload.branch)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    analysis = analyze_repository_dir(
        repo_id, repo_name, dest_dir, source_type="github", source_url=payload.url.strip()
    )
    save_repository(repo_id, repo_name, "github", str(dest_dir), analysis, analysis["created_at"])
    log_activity("repository", f"Cloned GitHub repository: {repo_name}", _now_iso())
    return {"repository": analysis}


@app.post("/api/repository/analyze")
def analyze_repository(payload: AnalyzeRepoRequest) -> Dict[str, Any]:
    repo = get_repository(payload.repo_id)
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found.")
    local_path = Path(repo["local_path"])
    if not local_path.exists():
        raise HTTPException(status_code=404, detail="Repository directory missing on disk.")

    analysis = analyze_repository_dir(
        repo["repo_id"],
        repo["name"],
        local_path,
        source_type=repo["source_type"],
        source_url=repo.get("source_url"),
    )
    save_repository(repo["repo_id"], repo["name"], repo["source_type"], str(local_path), analysis, analysis["created_at"])
    log_activity("analysis", f"Analyzed {repo['name']}: {analysis['source_files_count']} source, {analysis['test_files_count']} test files", _now_iso())
    return {"repository": analysis}


@app.get("/api/repository/{repo_id}/file")
def get_repository_file_content(repo_id: str, path: str = Query(...)) -> Dict[str, Any]:
    repo = get_repository(repo_id)
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found.")
    try:
        content = read_repo_file(Path(repo["local_path"]), path)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    return {"repo_id": repo_id, "path": path, "content": content}


@app.post("/api/task/generate")
def generate_task(payload: TaskGenerateRequest) -> Dict[str, Any]:
    repo = get_repository(payload.repo_id)
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found.")
    repo_dir = Path(repo["local_path"])

    task = generate_benchmark_task(
        analysis=repo,
        repo_dir=repo_dir,
        language=payload.language,
        difficulty=payload.difficulty,
        category=payload.category,
        scope=payload.scope,
        constraints=payload.constraints,
        target_file=payload.target_file,
    )
    save_task(task)
    log_activity("task", f"Generated task: {task['title']}", _now_iso(), is_demo=(task["generation_mode"] == "demo"))
    return {"task": task}


@app.get("/api/tasks")
def get_all_tasks() -> Dict[str, Any]:
    return {"tasks": list_tasks()}


@app.get("/api/tasks/{task_id}")
def get_single_task(task_id: str) -> Dict[str, Any]:
    task = get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    return {"task": task}


@app.put("/api/tasks/{task_id}")
def update_single_task(task_id: str, payload: TaskUpdateRequest) -> Dict[str, Any]:
    task = get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    updates = payload.model_dump(exclude_none=True)
    task.update(updates)
    save_task(task)
    log_activity("task", f"Updated task specification: {task['title']}", _now_iso())
    return {"task": task}


@app.post("/api/code/analyze")
def analyze_code_snippet(payload: CodeAnalyzeRequest) -> Dict[str, Any]:
    analytics = analyze_code(payload.code, payload.file_path, payload.language)
    return {"analytics": analytics}


@app.post("/api/code/reference")
def generate_reference(payload: ReferenceCodeRequest) -> Dict[str, Any]:
    task = get_task(payload.task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    repo = get_repository(task["repo_id"])
    if not repo:
        raise HTTPException(status_code=404, detail="Associated repository not found.")

    lang = task.get("language")
    if task.get("reference") and not payload.regenerate:
        ref = task["reference"]
        if not ref.get("analytics"):
            ref["analytics"] = analyze_code(ref["modified_code"], ref["target_file"], lang)
            ref["original_analytics"] = analyze_code(ref["original_code"], ref["target_file"], lang)
            save_task(task)
        return {"task": task, "reference": ref}

    reference = generate_reference_solution(task, Path(repo["local_path"]))
    reference["analytics"] = analyze_code(reference["modified_code"], reference["target_file"], lang)
    reference["original_analytics"] = analyze_code(reference["original_code"], reference["target_file"], lang)
    task["reference"] = reference
    save_task(task)
    log_activity("reference", f"Generated reference patch for {task['target_file']}", _now_iso(), is_demo=(reference["generation_mode"] == "demo"))
    return {"task": task, "reference": reference}


@app.post("/api/tests/generate")
def generate_tests(payload: TestGenerateRequest) -> Dict[str, Any]:
    task = get_task(payload.task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    repo = get_repository(task["repo_id"])
    if not repo:
        raise HTTPException(status_code=404, detail="Associated repository not found.")

    if task.get("test_suite") and not payload.regenerate:
        return {"task": task, "test_suite": task["test_suite"]}

    suite = generate_test_suite(task, Path(repo["local_path"]))
    task["test_suite"] = suite
    save_task(task)
    log_activity("tests", f"Generated {len(suite['test_cases'])} pytest cases for {task['title']}", _now_iso(), is_demo=(suite["generation_mode"] == "demo"))
    return {"task": task, "test_suite": suite}


@app.post("/api/validation/run")
def run_validation(payload: ValidationRunRequest) -> Dict[str, Any]:
    task = get_task(payload.task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    repo = get_repository(task["repo_id"])
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found.")

    repo_dir = Path(repo["local_path"])
    if not task.get("reference"):
        task["reference"] = generate_reference_solution(task, repo_dir)
    if not task.get("test_suite"):
        task["test_suite"] = generate_test_suite(task, repo_dir)

    validation = execute_pytest_suite(
        repo_dir=repo_dir,
        target_file=task["target_file"],
        patched_code=task["reference"]["modified_code"],
        generated_test_file_name=task["test_suite"]["test_file_name"],
        generated_test_code=task["test_suite"]["test_code"],
        test_meta=task["test_suite"]["test_cases"],
        include_regression=payload.include_regression,
        language=task.get("language"),
    )
    validation["analytics"] = analyze_code(
        task["reference"]["modified_code"],
        task["target_file"],
        language=task.get("language"),
        test_results=validation["test_results"],
        execution_time_ms=validation["execution_time_ms"],
    )
    task["validation"] = validation
    save_task(task)

    # Also generate/save validation benchmark report
    report_id = f"rep-{uuid.uuid4().hex[:8]}"
    report = {
        "report_id": report_id,
        "title": f"Validation Report — {task['title']}",
        "repo_id": repo["repo_id"],
        "repo_name": repo["name"],
        "task_id": task["task_id"],
        "task_title": task["title"],
        "eval_id": None,
        "final_status": validation["status"],
        "evaluation_score": validation["pass_percentage"],
        "pass_percentage": validation["pass_percentage"],
        "is_demo_baseline": False,
        "created_at": _now_iso(),
        "summary": {
            "report_type": "validation",
            "repository": {
                "name": repo["name"],
                "primary_language": repo["primary_language"],
                "source_files": repo["source_files_count"],
                "test_files": repo["test_files_count"],
            },
            "task": {
                "difficulty": task["difficulty"],
                "category": task["category"],
                "description": task["description"],
                "target_file": task["target_file"],
            },
            "reference_explanation": task["reference"]["explanation"],
            "validation": validation,
        },
    }
    save_report(report)
    log_activity(
        "validation",
        f"Validated '{task['title']}': {validation['status']} ({validation['passed_tests']}/{validation['total_tests']} tests)",
        _now_iso(),
    )
    return {"task": task, "validation": validation, "report": report}


@app.get("/api/evaluation/presets/{task_id}")
def get_evaluation_presets(task_id: str) -> Dict[str, Any]:
    """Provide realistic candidate AI solution presets (strong vs flawed) for real pytest evaluation."""
    task = get_task(task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    repo = get_repository(task["repo_id"])
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found.")

    repo_dir = Path(repo["local_path"])
    target_file = task["target_file"]
    original = read_repo_file(repo_dir, target_file)

    if target_file == "pycart/pricing.py":
        flawed = original.replace(
            "    if coupon.discount_type == \"fixed\":\n        discount = coupon.value",
            "    if coupon.discount_type == \"fixed\":\n        discount = min(coupon.value, subtotal)",
        )
        strong = PYCART_PRICING_FIXED
        broken_syntax = original + "\ndef broken_syntax(:\n    return 0\n"
    elif target_file == "pycart/inventory.py":
        flawed = original.rstrip() + (
            "\n\n    def reserve_bundle(self, bundle: Dict[str, int]) -> bool:\n"
            "        for sku, qty in bundle.items():\n"
            "            self.reserve(sku, qty)  # Bug: no rollback on partial failure!\n"
            "        return True\n"
            "\n    def commit_reservation(self, sku: str, quantity: int) -> bool:\n"
            "        item = self._stock.get(sku)\n"
            "        if not item or item.reserved < quantity:\n"
            "            return False\n"
            "        item.reserved -= quantity\n"
            "        return True\n"
        )
        strong = PYCART_INVENTORY_FIXED
        broken_syntax = original + "\nclass BrokenSyntax(:\n    pass\n"
    elif target_file == "src/ringbuf.c":
        flawed = original  # Original overwrites when full and accepts capacity 0
        strong = C_RINGBUF_FIXED
        broken_syntax = original + "\nint broken_compile( { return undeclared_var; }\n"
    elif target_file == "src/ratelimiter.cpp":
        flawed = original
        strong = CPP_RATELIMIT_FIXED
        broken_syntax = original + "\nvoid broken_cpp() { unknown_symbol = 42; }\n"
    elif target_file == "src/InvoiceCalculator.java":
        flawed = original
        strong = JAVA_INVOICE_FIXED
        broken_syntax = original.replace("return round2(taxable + tax);", "return undeclaredVar;")
    else:
        flawed = original
        strong = (
            task["reference"]["modified_code"]
            if task.get("reference")
            else generate_reference_solution(task, repo_dir)["modified_code"]
        )
        broken_syntax = original + "\nSYNTAX_ERROR_HERE ???\n"

    return {
        "target_file": target_file,
        "presets": [
            {
                "id": "flawed_candidate",
                "label": "Flawed AI Candidate (Partial Fix)",
                "model_name": "Candidate-Baseline-v1",
                "code": flawed,
            },
            {
                "id": "strong_candidate",
                "label": "Strong AI Candidate (Full Spec)",
                "model_name": "Candidate-Pro-v2",
                "code": strong,
            },
            {
                "id": "compile_error_candidate",
                "label": "Broken Candidate (Compile/Syntax Error)",
                "model_name": "Candidate-Broken-Syntax",
                "code": broken_syntax,
            },
            {
                "id": "unpatched_base",
                "label": "Unmodified Original File",
                "model_name": "Base-Repo-NoPatch",
                "code": original,
            },
        ],
    }


@app.post("/api/evaluation/generate-solution")
def generate_candidate_with_ai(payload: GenerateSolutionRequest) -> Dict[str, Any]:
    task = get_task(payload.task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    repo = get_repository(task["repo_id"])
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found.")
    original = read_repo_file(Path(repo["local_path"]), task["target_file"])
    return generate_ai_candidate_solution(task, original)


@app.post("/api/evaluation/run")
def run_ai_evaluation(payload: EvaluationRunRequest) -> Dict[str, Any]:
    task = get_task(payload.task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    repo = get_repository(task["repo_id"])
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found.")

    repo_dir = Path(repo["local_path"])
    if not task.get("reference"):
        task["reference"] = generate_reference_solution(task, repo_dir)
    if not task.get("test_suite"):
        task["test_suite"] = generate_test_suite(task, repo_dir)
    save_task(task)

    exec_result = execute_pytest_suite(
        repo_dir=repo_dir,
        target_file=payload.target_file or task["target_file"],
        patched_code=payload.solution_code,
        generated_test_file_name=task["test_suite"]["test_file_name"],
        generated_test_code=task["test_suite"]["test_code"],
        test_meta=task["test_suite"]["test_cases"],
        include_regression=True,
        language=task.get("language"),
    )

    diff_vs_ref = generate_unified_diff(
        task["reference"]["modified_code"],
        payload.solution_code,
        payload.target_file or task["target_file"],
    )
    candidate_analytics = analyze_code(
        payload.solution_code,
        payload.target_file or task["target_file"],
        language=task.get("language"),
        test_results=exec_result["test_results"],
        execution_time_ms=exec_result["execution_time_ms"],
    )
    ref_analytics = task["reference"].get("analytics") or analyze_code(
        task["reference"]["modified_code"],
        task["target_file"],
        language=task.get("language"),
    )
    ai_review = generate_ai_code_review(task, payload.solution_code, exec_result, candidate_analytics)

    eval_id = f"eval-{uuid.uuid4().hex[:8]}"
    created_at = _now_iso()
    evaluation = {
        "eval_id": eval_id,
        "task_id": task["task_id"],
        "task_title": task["title"],
        "model_name": payload.model_name,
        "target_file": payload.target_file or task["target_file"],
        "submitted_code": payload.solution_code,
        "total_tests": exec_result["total_tests"],
        "passed_tests": exec_result["passed_tests"],
        "failed_tests": exec_result["failed_tests"],
        "pass_percentage": exec_result["pass_percentage"],
        "evaluation_score": exec_result["pass_percentage"],
        "execution_time_ms": exec_result["execution_time_ms"],
        "compile_time_ms": exec_result.get("compile_time_ms"),
        "error_summary": exec_result.get("error_summary"),
        "status": exec_result["status"],
        "isolation_mode": exec_result["isolation_mode"],
        "is_real_execution": True,
        "logs": exec_result["logs"],
        "test_results": exec_result["test_results"],
        "diff_vs_reference": diff_vs_ref,
        "analytics": candidate_analytics,
        "reference_analytics": ref_analytics,
        "ai_review": ai_review,
        "created_at": created_at,
    }
    save_evaluation(evaluation)

    report_id = f"rep-{uuid.uuid4().hex[:8]}"
    report = {
        "report_id": report_id,
        "title": f"AI Evaluation Report — {payload.model_name} on {task['title']}",
        "repo_id": repo["repo_id"],
        "repo_name": repo["name"],
        "task_id": task["task_id"],
        "task_title": task["title"],
        "eval_id": eval_id,
        "final_status": exec_result["status"],
        "evaluation_score": exec_result["pass_percentage"],
        "pass_percentage": exec_result["pass_percentage"],
        "is_demo_baseline": False,
        "created_at": created_at,
        "summary": {
            "report_type": "evaluation",
            "model_name": payload.model_name,
            "repository": {
                "name": repo["name"],
                "primary_language": repo["primary_language"],
                "source_files": repo["source_files_count"],
                "test_files": repo["test_files_count"],
            },
            "task": {
                "difficulty": task["difficulty"],
                "category": task["category"],
                "description": task["description"],
                "target_file": task["target_file"],
            },
            "reference_explanation": task["reference"]["explanation"],
            "evaluation": evaluation,
        },
    }
    save_report(report)
    log_activity(
        "evaluation",
        f"Evaluated {payload.model_name}: {exec_result['pass_percentage']}% ({exec_result['passed_tests']}/{exec_result['total_tests']} passed)",
        created_at,
    )
    return {"evaluation": evaluation, "report": report}


@app.get("/api/evaluations")
def get_evaluations() -> Dict[str, Any]:
    return {"evaluations": list_evaluations()}


@app.get("/api/reports")
def get_reports() -> Dict[str, Any]:
    return {"reports": list_reports()}


@app.get("/api/reports/{report_id}")
def get_single_report(report_id: str) -> Dict[str, Any]:
    report = get_report(report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found.")
    return {"report": report}


@app.get("/api/reports/{report_id}/download")
def download_report(report_id: str, format: str = Query("json")) -> Response:
    report = get_report(report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found.")

    if format == "md":
        summary = report.get("summary", {})
        md = (
            f"# {report['title']}\n\n"
            f"- **Report ID:** `{report['report_id']}`\n"
            f"- **Repository:** {report['repo_name']}\n"
            f"- **Task:** {report['task_title']}\n"
            f"- **Final Status:** {report['final_status']}\n"
            f"- **Score:** {report['pass_percentage']}%\n"
            f"- **Generated At:** {report['created_at']}\n\n"
            f"## Task Summary\n{summary.get('task', {}).get('description', '')}\n\n"
            f"## Reference Summary\n{summary.get('reference_explanation', '')}\n"
        )
        return Response(
            content=md,
            media_type="text/markdown",
            headers={"Content-Disposition": f'attachment; filename="{report_id}.md"'},
        )

    return Response(
        content=json.dumps(report, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{report_id}.json"'},
    )


@app.get("/api/stats")
def get_dashboard_stats() -> Dict[str, Any]:
    repos = list_repositories()
    tasks = list_tasks()
    evals = list_evaluations()
    reports = list_reports()
    activity = get_recent_activity(10)

    validated_tasks = [t for t in tasks if t.get("validation")]
    passed_validations = sum(1 for t in validated_tasks if t["validation"]["status"] == "Passed")
    failed_validations = sum(1 for t in validated_tasks if t["validation"]["status"] != "Passed")

    real_scores = [e["evaluation_score"] for e in evals]
    avg_score = round(sum(real_scores) / len(real_scores), 1) if real_scores else None

    # Task generation statistics by category (real tasks + clearly labeled demo baseline if sparse)
    categories = ["Bug fixing", "Feature implementation", "Refactoring", "Security improvements", "Performance optimization", "Code quality"]
    real_cat_counts = {c: 0 for c in categories}
    for t in tasks:
        cat = t.get("category", "Bug fixing")
        real_cat_counts[cat] = real_cat_counts.get(cat, 0) + 1

    # Demo baseline series clearly tagged so dashboard charts are informative even before user runs 10 evaluations
    demo_eval_series = [
        {"model": "Candidate-Pro-v2", "score": 94.0, "is_demo": True},
        {"model": "Candidate-Std-v1", "score": 76.5, "is_demo": True},
        {"model": "Candidate-Lite", "score": 58.0, "is_demo": True},
    ]
    if evals:
        model_buckets: Dict[str, list[float]] = {}
        for e in evals:
            model_buckets.setdefault(e["model_name"], []).append(e["evaluation_score"])
        eval_chart_data = [
            {"model": m, "score": round(sum(vals) / len(vals), 1), "is_demo": False}
            for m, vals in model_buckets.items()
        ]
    else:
        eval_chart_data = demo_eval_series

    total_tests_passed = sum(t["validation"]["passed_tests"] for t in validated_tasks)
    total_tests_failed = sum(t["validation"]["failed_tests"] for t in validated_tasks)

    # Aggregate Performance & Code Quality Analytics
    quality_samples: list[float] = []
    exec_times: list[float] = []
    bugs_detected = 0
    complexity_counts: Dict[str, int] = {}
    recent_perf_runs: list[Dict[str, Any]] = []

    for t in tasks:
        ref_an = (t.get("reference") or {}).get("analytics")
        val_an = (t.get("validation") or {}).get("analytics")
        an = val_an or ref_an
        if an:
            quality_samples.append(float(an["quality_score"]))
            tc = an.get("time_complexity", "O(1)")
            complexity_counts[tc] = complexity_counts.get(tc, 0) + 1
            bugs_detected += len(an.get("bugs", []))
        if t.get("validation"):
            exec_times.append(float(t["validation"]["execution_time_ms"]))
            recent_perf_runs.append(
                {
                    "label": f"Val:{t['task_id'][-4:]}",
                    "execution_time_ms": t["validation"]["execution_time_ms"],
                    "quality_score": (val_an or {}).get("quality_score", 90.0),
                    "pass_percentage": t["validation"]["pass_percentage"],
                }
            )

    for e in evals[:8]:
        exec_times.append(float(e["execution_time_ms"]))
        e_an = e.get("analytics")
        if e_an:
            quality_samples.append(float(e_an["quality_score"]))
            bugs_detected += len(e_an.get("bugs", []))
        recent_perf_runs.append(
            {
                "label": e["model_name"][:14],
                "execution_time_ms": e["execution_time_ms"],
                "quality_score": (e_an or {}).get("quality_score", e["evaluation_score"]),
                "pass_percentage": e["pass_percentage"],
            }
        )

    avg_quality = round(sum(quality_samples) / len(quality_samples), 1) if quality_samples else 88.0
    avg_exec_ms = round(sum(exec_times) / len(exec_times), 1) if exec_times else 0.0

    return {
        "kpis": {
            "total_repositories": len(repos),
            "generated_tasks": len(tasks),
            "successful_validations": passed_validations,
            "failed_validations": failed_validations,
            "average_evaluation_score": avg_score if avg_score is not None else 78.5,
            "average_score_is_demo": avg_score is None,
            "total_reports": len(reports),
            "average_quality_score": avg_quality,
            "average_execution_time_ms": avg_exec_ms,
            "total_bugs_detected": bugs_detected,
        },
        "charts": {
            "tasks_by_category": [
                {"category": c, "count": real_cat_counts.get(c, 0)} for c in categories
            ],
            "test_pass_fail": {
                "passed": total_tests_passed,
                "failed": total_tests_failed,
                "is_demo_baseline": len(validated_tasks) == 0,
                "demo_passed": 13,
                "demo_failed": 2,
            },
            "model_performance": eval_chart_data,
            "performance_runs": recent_perf_runs[:8],
            "complexity_distribution": [
                {"complexity": k, "count": v} for k, v in complexity_counts.items()
            ] or [{"complexity": "O(n)", "count": 1}],
        },
        "recent_repositories": [
            {
                "repo_id": r["repo_id"],
                "name": r["name"],
                "primary_language": r["primary_language"],
                "source_files_count": r["source_files_count"],
                "test_files_count": r["test_files_count"],
                "source_type": r["source_type"],
            }
            for r in repos[:5]
        ],
        "recent_activity": activity,
    }
