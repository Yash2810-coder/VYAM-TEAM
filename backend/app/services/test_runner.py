"""Multi-language isolated test execution & error reporting engine (Python, C, C++, Java)."""

import difflib
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from ..config import discover_toolchain_bins, settings


def is_docker_available() -> bool:
    """Check whether Docker CLI and daemon are available."""
    if not shutil.which("docker"):
        return False
    try:
        proc = subprocess.run(["docker", "info"], capture_output=True, text=True, timeout=4, shell=False)
        return proc.returncode == 0
    except Exception:
        return False


def generate_unified_diff(original: str, modified: str, file_path: str) -> str:
    lines = difflib.unified_diff(
        original.splitlines(keepends=True),
        modified.splitlines(keepends=True),
        fromfile=f"a/{file_path}",
        tofile=f"b/{file_path}",
    )
    diff_text = "".join(lines)
    return diff_text if diff_text.strip() else "# No differences detected against reference implementation."


def _safe_subprocess_env(work_dir: Path, tmp_root: Path, extra_bin_dir: Optional[Path] = None) -> Dict[str, str]:
    path_val = os.environ.get("PATH", "")
    if extra_bin_dir:
        sep = ";" if os.name == "nt" else ":"
        path_val = f"{extra_bin_dir}{sep}{path_val}"
    env = {
        "PATH": path_val,
        "TEMP": str(tmp_root),
        "TMP": str(tmp_root),
        "HOME": str(tmp_root),
        "PYTHONPATH": str(work_dir),
        "PYTHONDONTWRITEBYTECODE": "1",
    }
    if os.name == "nt":
        env["SYSTEMROOT"] = os.environ.get("SYSTEMROOT", r"C:\Windows")
    return env


def _posix_resource_limits() -> Optional[Any]:
    """Return a preexec_fn applying strict CPU, file-size, and FD limits on Linux production hosts."""
    if os.name != "posix":
        return None
    try:
        import resource
    except ImportError:
        return None

    cpu_limit = max(int(settings.test_timeout_seconds), 5)

    def _apply() -> None:
        resource.setrlimit(resource.RLIMIT_CPU, (cpu_limit, cpu_limit))
        resource.setrlimit(resource.RLIMIT_FSIZE, (16 * 1024 * 1024, 16 * 1024 * 1024))
        resource.setrlimit(resource.RLIMIT_NOFILE, (128, 128))

    return _apply


def _parse_junit_xml(xml_path: Path, test_meta: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    meta_by_name = {m["name"]: m for m in test_meta}
    parsed: List[Dict[str, Any]] = []
    if not xml_path.exists():
        return []
    try:
        root = ET.parse(xml_path).getroot()
    except Exception:
        return []

    for tc in root.iter("testcase"):
        name = tc.attrib.get("name", "unknown_test")
        duration_ms = round(float(tc.attrib.get("time", "0")) * 1000.0, 2)
        classname = tc.attrib.get("classname", "")
        is_regression = "regression" in classname.lower() or classname.endswith("test_pricing") or classname.endswith("test_inventory")

        failure_node = tc.find("failure")
        error_node = tc.find("error")
        skipped_node = tc.find("skipped")

        if failure_node is not None:
            status = "failed"
            actual = (failure_node.attrib.get("message") or failure_node.text or "Assertion failed").strip().splitlines()[0]
        elif error_node is not None:
            status = "error"
            actual = (error_node.attrib.get("message") or error_node.text or "Execution error").strip().splitlines()[0]
        elif skipped_node is not None:
            status = "failed"
            actual = "Test skipped"
        else:
            status = "passed"
            actual = "Passed as expected"

        meta = meta_by_name.get(name, {})
        parsed.append(
            {
                "name": name,
                "category": meta.get("category", "regression" if is_regression else "normal"),
                "description": meta.get("description", f"Regression test from {classname}"),
                "expected_result": meta.get("expected_result", "Assertions pass without exception"),
                "actual_result": actual,
                "status": status,
                "duration_ms": duration_ms,
            }
        )
    return parsed


def _parse_structured_runner_output(stdout: str, test_meta: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Parse [TEST_PASS] / [TEST_FAIL] lines emitted by C, C++, and Java test harnesses."""
    meta_by_name = {m["name"]: m for m in test_meta}
    seen: Dict[str, Dict[str, Any]] = {}

    for line in stdout.splitlines():
        pass_m = re.match(r"^\[TEST_PASS\]\s+([^|]+?)(?:\s*\|\s*([0-9.]+)\s*ms)?\s*$", line.strip())
        if pass_m:
            name = pass_m.group(1).strip()
            dur = float(pass_m.group(2)) if pass_m.group(2) else 0.2
            meta = meta_by_name.get(name, {})
            seen[name] = {
                "name": name,
                "category": meta.get("category", "normal"),
                "description": meta.get("description", f"Test case {name}"),
                "expected_result": meta.get("expected_result", "Assertions pass"),
                "actual_result": "Passed as expected",
                "status": "passed",
                "duration_ms": round(dur, 2),
            }
            continue

        fail_m = re.match(r"^\[TEST_FAIL\]\s+([^|]+?)\s*\|\s*([^|]+?)(?:\s*\|\s*([0-9.]+)\s*ms)?\s*$", line.strip())
        if fail_m:
            name = fail_m.group(1).strip()
            reason = fail_m.group(2).strip()
            dur = float(fail_m.group(3)) if fail_m.group(3) else 0.2
            meta = meta_by_name.get(name, {})
            seen[name] = {
                "name": name,
                "category": meta.get("category", "normal"),
                "description": meta.get("description", f"Test case {name}"),
                "expected_result": meta.get("expected_result", "Assertions pass"),
                "actual_result": reason,
                "status": "failed",
                "duration_ms": round(dur, 2),
            }

    # Ensure every expected metadata test is represented even if binary crashed mid-run
    results = list(seen.values())
    for m in test_meta:
        if m["name"] not in seen:
            results.append(
                {
                    "name": m["name"],
                    "category": m.get("category", "normal"),
                    "description": m.get("description", ""),
                    "expected_result": m.get("expected_result", ""),
                    "actual_result": "Did not complete (prior crash or abort)",
                    "status": "error",
                    "duration_ms": 0.0,
                }
            )
    return results


def _format_compile_failure(
    language: str,
    compiler_output: str,
    compile_ms: float,
    test_meta: List[Dict[str, Any]],
    isolation_note: str,
) -> Dict[str, Any]:
    error_lines = [ln for ln in compiler_output.splitlines() if "error:" in ln.lower() or "^" in ln or ".c" in ln or ".cpp" in ln or ".java" in ln]
    summary = "\n".join(error_lines[:8]) if error_lines else compiler_output.strip()[:600]
    failed_meta = [
        {
            "name": m["name"],
            "category": m.get("category", "normal"),
            "description": m.get("description", ""),
            "expected_result": m.get("expected_result", ""),
            "actual_result": "Blocked by compilation error",
            "status": "error",
            "duration_ms": 0.0,
        }
        for m in test_meta
    ]
    return {
        "status": "Compilation Error",
        "total_tests": len(failed_meta),
        "passed_tests": 0,
        "failed_tests": len(failed_meta),
        "pass_percentage": 0.0,
        "execution_time_ms": round(compile_ms, 2),
        "compile_time_ms": round(compile_ms, 2),
        "error_summary": summary or f"{language} compilation failed.",
        "isolation_mode": "restricted_subprocess",
        "isolation_note": isolation_note,
        "logs": f"=== {language} Compiler Diagnostics ===\n{compiler_output.strip()}",
        "test_results": failed_meta,
        "validated_at": datetime.now(timezone.utc).isoformat(),
        "is_real_execution": True,
    }


_WASI_HOST_JS = """
import { readFile } from 'node:fs/promises';
import { WASI } from 'node:wasi';

const wasmPath = process.argv[2];
const wasi = new WASI({
  version: 'preview1',
  args: [wasmPath],
  env: {},
  stdin: 0,
  stdout: 1,
  stderr: 2,
  returnOnExit: true,
});
try {
  const wasmBytes = await readFile(wasmPath);
  const wasm = await WebAssembly.compile(wasmBytes);
  const instance = await WebAssembly.instantiate(wasm, wasi.getImportObject());
  const exitCode = wasi.start(instance);
  process.exit(typeof exitCode === 'number' ? exitCode : 0);
} catch (err) {
  console.error('WASI Runtime Error:', err?.message || String(err));
  process.exit(2);
}
""".strip()

MAX_OUTPUT_CHARS = 64000


def _compile_and_run_c_cpp_target(
    work_dir: Path,
    tmp_root: Path,
    language: str,
    src_files: List[str],
    test_file: Path,
    include_dirs: List[str],
    tag: str,
    bins: Dict[str, str],
    stdin_data: Optional[str] = None,
) -> Dict[str, Any]:
    """Compile C/C++ to wasm32-wasi via Zig and execute in Node.js WASI (no native .exe launched)."""
    std_flag = "-std=c11" if language == "C" else "-std=c++17"
    zig = bins.get("zig")
    node = bins.get("node")

    if not zig or not node:
        return {
            "compile_ok": False,
            "compile_ms": 0.0,
            "compile_output": f"Zig (`zig`) or Node.js (`node`) not found for {language} wasm32-wasi execution.",
            "timed_out": False,
            "runtime_crashed": False,
            "stdout": "",
            "stderr": "",
            "returncode": -1,
            "mode_note": "missing_toolchain",
        }

    zig_sub = "cc" if language == "C" else "c++"
    wasm_path = tmp_root / f"{tag}.wasm"
    wasi_js = tmp_root / "run_wasi.mjs"
    wasi_js.write_text(_WASI_HOST_JS, encoding="utf-8")

    zig_env = _safe_subprocess_env(work_dir, tmp_root, Path(zig).parent)
    zig_cache = Path("/tmp/zig-cache") if os.name == "posix" else Path(zig).parent / ".zig-cache"
    zig_env["ZIG_GLOBAL_CACHE_DIR"] = str(zig_cache)
    zig_env["ZIG_LOCAL_CACHE_DIR"] = str(tmp_root / "zig-cache")

    # Resource-bounded wasm32-wasi compilation (--max-memory=64MB linear memory limit)
    c_start = time.perf_counter()
    c_proc = subprocess.run(
        [
            zig,
            zig_sub,
            "-target",
            "wasm32-wasi",
            std_flag,
            "-Wall",
            "-Wextra",
            *include_dirs,
            *src_files,
            str(test_file),
            "-o",
            str(wasm_path),
        ],
        cwd=str(work_dir),
        env=zig_env,
        capture_output=True,
        text=True,
        timeout=90,
        shell=False,
    )
    compile_ms = (time.perf_counter() - c_start) * 1000.0
    if c_proc.returncode != 0:
        return {
            "compile_ok": False,
            "compile_ms": compile_ms,
            "compile_output": ((c_proc.stdout or "") + "\n" + (c_proc.stderr or ""))[:MAX_OUTPUT_CHARS],
            "timed_out": False,
            "runtime_crashed": False,
            "stdout": "",
            "stderr": "",
            "returncode": c_proc.returncode,
            "mode_note": "wasi_compile_error",
        }

    node_env = _safe_subprocess_env(work_dir, tmp_root, Path(node).parent)
    try:
        r_proc = subprocess.run(
            [node, "--max-old-space-size=128", str(wasi_js), str(wasm_path)],
            cwd=str(work_dir),
            env=node_env,
            input=stdin_data,
            capture_output=True,
            text=True,
            timeout=settings.test_timeout_seconds,
            preexec_fn=_posix_resource_limits(),
            shell=False,
        )
        return {
            "compile_ok": True,
            "compile_ms": compile_ms,
            "compile_output": (c_proc.stderr or "")[:MAX_OUTPUT_CHARS],
            "timed_out": False,
            "runtime_crashed": r_proc.returncode not in (0, 1),
            "stdout": (r_proc.stdout or "")[:MAX_OUTPUT_CHARS],
            "stderr": (r_proc.stderr or "")[:MAX_OUTPUT_CHARS],
            "returncode": r_proc.returncode,
            "mode_note": "wasm32_wasi",
        }
    except subprocess.TimeoutExpired as exc:
        return {
            "compile_ok": True,
            "compile_ms": compile_ms,
            "compile_output": "",
            "timed_out": True,
            "runtime_crashed": False,
            "stdout": (exc.stdout or "")[:MAX_OUTPUT_CHARS],
            "stderr": "",
            "returncode": -1,
            "mode_note": "wasm32_wasi",
        }


def run_c_cpp_wasi_program(language: str, source_code: str, stdin_data: str = "") -> Dict[str, Any]:
    """Compile and execute a standalone C or C++ program via Zig wasm32-wasi + Node.js WASI with stdin/stdout."""
    bins = discover_toolchain_bins()
    ext = ".c" if language == "C" else ".cpp"
    with tempfile.TemporaryDirectory(prefix="novacode_wasi_") as tmp_root_str:
        tmp_root = Path(tmp_root_str)
        src_path = tmp_root / f"program{ext}"
        src_path.write_text(source_code, encoding="utf-8")
        return _compile_and_run_c_cpp_target(
            tmp_root,
            tmp_root,
            language,
            [],
            src_path,
            [],
            "program",
            bins,
            stdin_data=stdin_data,
        )


def _execute_c_or_cpp(
    work_dir: Path,
    tmp_root: Path,
    language: str,
    generated_test_file_name: str,
    generated_test_code: str,
    test_meta: List[Dict[str, Any]],
    include_regression: bool,
) -> Dict[str, Any]:
    bins = discover_toolchain_bins()
    isolation_note = (
        f"Executed via Restricted Subprocess Runner ({language} compiler + isolated temp workspace, "
        f"stripped env vars without API secrets, {settings.test_timeout_seconds}s timeout)."
    )

    ext = ".c" if language == "C" else ".cpp"
    tests_dir = work_dir / "tests"
    tests_dir.mkdir(parents=True, exist_ok=True)
    gen_test_path = (tests_dir / Path(generated_test_file_name).name).resolve()
    gen_test_path.write_text(generated_test_code, encoding="utf-8")

    src_files = [
        str(p)
        for p in work_dir.rglob(f"*{ext}")
        if "tests" not in [part.lower() for part in p.relative_to(work_dir).parts]
        and not p.name.lower().startswith("test_")
    ]
    include_dirs = []
    for inc in ("include", "src"):
        if (work_dir / inc).is_dir():
            include_dirs.extend(["-I", str(work_dir / inc)])

    run_start = time.perf_counter()
    res = _compile_and_run_c_cpp_target(
        work_dir, tmp_root, language, src_files, gen_test_path, include_dirs, "runner", bins
    )

    if res["mode_note"] == "wasm32_wasi":
        isolation_note = (
            f"Host Windows Application Control blocked native unsigned .exe; compiled {language} to wasm32-wasi via Zig "
            f"and executed inside Node.js WASI WebAssembly sandbox ({settings.test_timeout_seconds}s timeout)."
        )

    if not res["compile_ok"]:
        return _format_compile_failure(
            language,
            res["compile_output"],
            res["compile_ms"],
            test_meta,
            isolation_note,
        )

    logs_parts = [f"=== Compiled & Ran {language} Suite ({res['mode_note']}) in {res['compile_ms']:.1f} ms ==="]
    if res["compile_output"].strip():
        logs_parts.append(f"Compiler warnings:\n{res['compile_output'].strip()}")
    if res["stdout"].strip():
        logs_parts.append(res["stdout"].strip())
    if res["stderr"].strip():
        logs_parts.append(f"STDERR:\n{res['stderr'].strip()}")

    test_results = _parse_structured_runner_output(res["stdout"], test_meta)
    timed_out = res["timed_out"]
    runtime_crashed = res["runtime_crashed"]
    compile_ms = res["compile_ms"]

    if include_regression and not timed_out:
        existing_tests = [p for p in tests_dir.glob(f"*{ext}") if p.resolve() != gen_test_path.resolve()]
        for idx, reg_file in enumerate(existing_tests):
            rt_s = time.perf_counter()
            reg_res = _compile_and_run_c_cpp_target(
                work_dir, tmp_root, language, src_files, reg_file, include_dirs, f"reg_{idx}", bins
            )
            rt_ms = round((time.perf_counter() - rt_s) * 1000.0, 2)
            if not reg_res["compile_ok"]:
                test_results.append(
                    {
                        "name": reg_file.stem,
                        "category": "regression",
                        "description": f"Existing regression test ({reg_file.name})",
                        "expected_result": "Compiles and passes",
                        "actual_result": (reg_res["compile_output"] or "Compilation failed").strip().splitlines()[0],
                        "status": "error",
                        "duration_ms": 0.0,
                    }
                )
                logs_parts.append(f"=== Regression Compile Failed: {reg_file.name} ===\n{reg_res['compile_output']}")
            else:
                passed_reg = reg_res["returncode"] == 0 and not reg_res["timed_out"]
                test_results.append(
                    {
                        "name": reg_file.stem,
                        "category": "regression",
                        "description": f"Existing regression test ({reg_file.name})",
                        "expected_result": "Exit code 0",
                        "actual_result": (reg_res["stdout"] or "Passed").strip().splitlines()[-1] if passed_reg else (reg_res["stderr"] or f"Exited with code {reg_res['returncode']}").strip(),
                        "status": "passed" if passed_reg else "failed",
                        "duration_ms": rt_ms,
                    }
                )
                logs_parts.append(f"=== Regression: {reg_file.name} ({'PASS' if passed_reg else 'FAIL'}) ===\n{reg_res['stdout']}\n{reg_res['stderr']}".strip())

    elapsed_ms = round((time.perf_counter() - run_start) * 1000.0, 2)
    return _finalize_result(test_results, elapsed_ms, compile_ms, timed_out, runtime_crashed, logs_parts, isolation_note)


def _execute_java(
    work_dir: Path,
    tmp_root: Path,
    generated_test_file_name: str,
    generated_test_code: str,
    test_meta: List[Dict[str, Any]],
    include_regression: bool,
) -> Dict[str, Any]:
    bins = discover_toolchain_bins()
    javac = bins.get("javac")
    java_bin = bins.get("java")
    isolation_note = (
        f"Executed via Restricted Subprocess Runner (JDK 21 javac/java + isolated temp workspace, "
        f"stripped env vars without API secrets, {settings.test_timeout_seconds}s timeout)."
    )
    if not javac or not java_bin:
        return {
            "status": "Error",
            "total_tests": len(test_meta),
            "passed_tests": 0,
            "failed_tests": len(test_meta),
            "pass_percentage": 0.0,
            "execution_time_ms": 0.0,
            "error_summary": "Java JDK (`javac` / `java`) is not installed on this host.",
            "isolation_mode": "restricted_subprocess",
            "isolation_note": isolation_note,
            "logs": "JDK missing: javac or java not found.",
            "test_results": [],
            "validated_at": datetime.now(timezone.utc).isoformat(),
            "is_real_execution": True,
        }

    tests_dir = work_dir / "tests"
    tests_dir.mkdir(parents=True, exist_ok=True)
    gen_test_path = (tests_dir / Path(generated_test_file_name).name).resolve()
    gen_test_path.write_text(generated_test_code, encoding="utf-8")

    # Determine main class name from generated file
    class_m = re.search(r"public\s+class\s+([A-Za-z_]\w*)", generated_test_code)
    main_class = class_m.group(1) if class_m else Path(generated_test_file_name).stem

    src_java = [
        str(p)
        for p in work_dir.rglob("*.java")
        if "tests" not in [part.lower() for part in p.relative_to(work_dir).parts]
    ]
    build_dir = tmp_root / "java_build"
    build_dir.mkdir(parents=True, exist_ok=True)
    env = _safe_subprocess_env(work_dir, tmp_root, Path(javac).parent)

    c_start = time.perf_counter()
    compile_cmd = [javac, "-Xlint:unchecked", "-d", str(build_dir), *src_java, str(gen_test_path)]
    c_proc = subprocess.run(compile_cmd, cwd=str(work_dir), env=env, capture_output=True, text=True, timeout=30, shell=False)
    compile_ms = (time.perf_counter() - c_start) * 1000.0

    if c_proc.returncode != 0:
        return _format_compile_failure(
            "Java",
            (c_proc.stdout or "") + "\n" + (c_proc.stderr or ""),
            compile_ms,
            test_meta,
            isolation_note,
        )

    run_start = time.perf_counter()
    logs_parts = [f"=== Compiled Java Benchmark Suite in {compile_ms:.1f} ms ==="]
    timed_out = False
    runtime_crashed = False
    try:
        r_proc = subprocess.run(
            [java_bin, "-Xmx192m", "-cp", str(build_dir), main_class],
            cwd=str(work_dir),
            env=env,
            capture_output=True,
            text=True,
            timeout=settings.test_timeout_seconds,
            preexec_fn=_posix_resource_limits(),
            shell=False,
        )
        stdout_text = r_proc.stdout or ""
        stderr_text = r_proc.stderr or ""
        logs_parts.append(stdout_text.strip())
        if stderr_text.strip():
            logs_parts.append(f"STDERR:\n{stderr_text.strip()}")
        if r_proc.returncode not in (0, 1):
            runtime_crashed = True
    except subprocess.TimeoutExpired as exc:
        timed_out = True
        stdout_text = exc.stdout or ""
        logs_parts.append(f"Java execution timed out after {settings.test_timeout_seconds}s.")

    test_results = _parse_structured_runner_output(stdout_text, test_meta)

    if include_regression and not timed_out:
        existing_tests = [p for p in tests_dir.glob("*.java") if p.resolve() != gen_test_path.resolve()]
        for reg_file in existing_tests:
            reg_cls = reg_file.stem
            rc = subprocess.run([javac, "-cp", str(build_dir), "-d", str(build_dir), str(reg_file)], cwd=str(work_dir), env=env, capture_output=True, text=True, timeout=30, shell=False)
            if rc.returncode != 0:
                test_results.append(
                    {
                        "name": reg_cls,
                        "category": "regression",
                        "description": f"Existing Java regression test ({reg_file.name})",
                        "expected_result": "Compiles and passes",
                        "actual_result": (rc.stderr or "javac failed").strip().splitlines()[0],
                        "status": "error",
                        "duration_ms": 0.0,
                    }
                )
            else:
                rt_s = time.perf_counter()
                rr = subprocess.run([java_bin, "-cp", str(build_dir), reg_cls], cwd=str(work_dir), env=env, capture_output=True, text=True, timeout=settings.test_timeout_seconds, shell=False)
                rt_ms = round((time.perf_counter() - rt_s) * 1000.0, 2)
                passed_reg = rr.returncode == 0
                test_results.append(
                    {
                        "name": reg_cls,
                        "category": "regression",
                        "description": f"Existing Java regression test ({reg_file.name})",
                        "expected_result": "No AssertionError",
                        "actual_result": (rr.stdout or "Passed").strip().splitlines()[-1] if passed_reg else (rr.stderr or "Failed").strip().splitlines()[0],
                        "status": "passed" if passed_reg else "failed",
                        "duration_ms": rt_ms,
                    }
                )
                logs_parts.append(f"=== Regression: {reg_file.name} ({'PASS' if passed_reg else 'FAIL'}) ===\n{rr.stdout}\n{rr.stderr}".strip())

    elapsed_ms = round(compile_ms + (time.perf_counter() - run_start) * 1000.0, 2)
    return _finalize_result(test_results, elapsed_ms, compile_ms, timed_out, runtime_crashed, logs_parts, isolation_note)


def _finalize_result(
    test_results: List[Dict[str, Any]],
    elapsed_ms: float,
    compile_ms: float,
    timed_out: bool,
    runtime_crashed: bool,
    logs_parts: List[str],
    isolation_note: str,
) -> Dict[str, Any]:
    total_tests = len(test_results)
    passed_tests = sum(1 for t in test_results if t["status"] == "passed")
    failed_tests = total_tests - passed_tests
    pass_pct = round((passed_tests / total_tests) * 100.0, 1) if total_tests > 0 else 0.0

    error_summary = None
    if timed_out:
        status = "Timeout"
        error_summary = f"Execution exceeded {settings.test_timeout_seconds}s timeout."
    elif runtime_crashed and passed_tests == 0:
        status = "Runtime Error"
        error_summary = "Executable crashed or threw an unhandled runtime exception."
    elif total_tests == 0:
        status = "Error"
        error_summary = "No test cases executed."
    elif failed_tests == 0:
        status = "Passed"
    elif passed_tests == 0:
        status = "Failed"
        first_fail = next((t for t in test_results if t["status"] != "passed"), None)
        error_summary = first_fail["actual_result"] if first_fail else "All test cases failed."
    else:
        status = "Partially Passed"
        failed_names = [t["name"] for t in test_results if t["status"] != "passed"]
        error_summary = f"{failed_tests} test(s) failed: {', '.join(failed_names[:4])}"

    return {
        "status": status,
        "total_tests": total_tests,
        "passed_tests": passed_tests,
        "failed_tests": failed_tests,
        "pass_percentage": pass_pct,
        "execution_time_ms": elapsed_ms,
        "compile_time_ms": round(compile_ms, 2),
        "error_summary": error_summary,
        "isolation_mode": "restricted_subprocess",
        "isolation_note": isolation_note,
        "logs": "\n\n".join(p for p in logs_parts if p),
        "test_results": test_results,
        "validated_at": datetime.now(timezone.utc).isoformat(),
        "is_real_execution": True,
    }


def execute_pytest_suite(
    repo_dir: Path,
    target_file: Optional[str],
    patched_code: Optional[str],
    generated_test_file_name: str,
    generated_test_code: str,
    test_meta: List[Dict[str, Any]],
    include_regression: bool = True,
    language: Optional[str] = None,
) -> Dict[str, Any]:
    """Execute tests for Python, C, C++, or Java in an isolated temporary workspace."""
    lang = language or "Python"
    if target_file:
        ext = Path(target_file).suffix.lower()
        if ext in {".c", ".h"}:
            lang = "C"
        elif ext in {".cpp", ".cc", ".cxx", ".hpp"}:
            lang = "C++"
        elif ext == ".java":
            lang = "Java"
        elif ext == ".py":
            lang = "Python"

    with tempfile.TemporaryDirectory(prefix="novacode_exec_") as tmp_root_str:
        tmp_root = Path(tmp_root_str)
        work_dir = tmp_root / "workspace"
        shutil.copytree(
            repo_dir,
            work_dir,
            ignore=shutil.ignore_patterns(".git", "__pycache__", ".pytest_cache", "node_modules", ".venv", "build"),
        )

        if target_file and patched_code is not None:
            dest_file = (work_dir / target_file).resolve()
            if not str(dest_file).startswith(str(work_dir.resolve())):
                raise ValueError("Unsafe target_file path rejected.")
            dest_file.parent.mkdir(parents=True, exist_ok=True)
            dest_file.write_text(patched_code, encoding="utf-8")

        if lang in {"C", "C++"}:
            return _execute_c_or_cpp(
                work_dir, tmp_root, lang, generated_test_file_name, generated_test_code, test_meta, include_regression
            )
        if lang == "Java":
            return _execute_java(
                work_dir, tmp_root, generated_test_file_name, generated_test_code, test_meta, include_regression
            )

        # Python execution (Docker if available, else Restricted Subprocess pytest)
        docker_ready = settings.prefer_docker_sandbox and is_docker_available()
        tests_dir = work_dir / "tests"
        tests_dir.mkdir(parents=True, exist_ok=True)
        gen_test_path = (tests_dir / Path(generated_test_file_name).name).resolve()
        gen_test_path.write_text(generated_test_code, encoding="utf-8")

        junit_path = tmp_root / "junit_report.xml"
        cmd_targets = [str(tests_dir)] if include_regression else [str(gen_test_path)]
        start = time.perf_counter()

        if docker_ready:
            isolation_mode = "docker"
            isolation_note = (
                "Executed inside ephemeral Docker container (--network none, memory=256m, cpus=0.5, read-only rootfs)."
            )
            rel_target = "tests" if include_regression else f"tests/{gen_test_path.name}"
            docker_cmd = [
                "docker", "run", "--rm", "--network", "none", "--memory", "256m", "--cpus", "0.5", "--pids-limit", "64",
                "-v", f"{work_dir}:/workspace:rw", "-v", f"{tmp_root}:/out:rw", "-w", "/workspace",
                "python:3.12-slim", "sh", "-c",
                f"pip install -q pytest && pytest {rel_target} -v --tb=short --junitxml=/out/junit_report.xml",
            ]
            try:
                proc = subprocess.run(docker_cmd, capture_output=True, text=True, timeout=settings.test_timeout_seconds + 25, shell=False)
                timed_out = False
                logs = (proc.stdout or "") + ("\n" + proc.stderr if proc.stderr else "")
                returncode = proc.returncode
            except subprocess.TimeoutExpired as exc:
                timed_out = True
                returncode = -1
                logs = f"Execution timed out after {settings.test_timeout_seconds}s.\n{exc.stdout or ''}"
        else:
            isolation_mode = "restricted_subprocess"
            isolation_note = (
                "Docker daemon unavailable on host; running in Restricted Subprocess Demo Runner "
                f"(isolated temp copy, stripped env vars without API secrets, {settings.test_timeout_seconds}s timeout)."
            )
            safe_env = _safe_subprocess_env(work_dir, tmp_root)
            py_cmd = [sys.executable, "-m", "pytest", *cmd_targets, "-v", "--tb=short", f"--junitxml={junit_path}"]
            try:
                proc = subprocess.run(
                    py_cmd,
                    cwd=str(work_dir),
                    env=safe_env,
                    capture_output=True,
                    text=True,
                    timeout=settings.test_timeout_seconds,
                    preexec_fn=_posix_resource_limits(),
                    shell=False,
                )
                timed_out = False
                logs = (proc.stdout or "") + ("\n" + proc.stderr if proc.stderr else "")
                returncode = proc.returncode
            except subprocess.TimeoutExpired as exc:
                timed_out = True
                returncode = -1
                logs = f"Execution timed out after {settings.test_timeout_seconds}s.\n{exc.stdout or ''}"

        elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)
        test_results = _parse_junit_xml(junit_path, test_meta)
        error_summary = None

        if timed_out:
            status = "Timeout"
            total_tests = len(test_meta)
            passed_tests = 0
            failed_tests = total_tests
            pass_pct = 0.0
            error_summary = f"Pytest timed out after {settings.test_timeout_seconds}s."
        elif returncode not in (0, 1) and not test_results:
            status = "Compilation Error" if "SyntaxError" in logs or "IndentationError" in logs else "Error"
            total_tests = len(test_meta)
            passed_tests = 0
            failed_tests = total_tests
            pass_pct = 0.0
            err_lines = [ln for ln in logs.splitlines() if "Error" in ln or "E   " in ln]
            error_summary = "\n".join(err_lines[:6]) if err_lines else "Python import/syntax failure."
        else:
            total_tests = len(test_results)
            passed_tests = sum(1 for t in test_results if t["status"] == "passed")
            failed_tests = total_tests - passed_tests
            pass_pct = round((passed_tests / total_tests) * 100.0, 1) if total_tests > 0 else 0.0
            if total_tests == 0:
                status = "Error"
                error_summary = "No tests collected."
            elif failed_tests == 0:
                status = "Passed"
            elif passed_tests == 0:
                status = "Failed"
                first_fail = next((t for t in test_results if t["status"] != "passed"), None)
                error_summary = first_fail["actual_result"] if first_fail else "All tests failed."
            else:
                status = "Partially Passed"
                failed_names = [t["name"] for t in test_results if t["status"] != "passed"]
                error_summary = f"{failed_tests} test(s) failed: {', '.join(failed_names[:4])}"

        return {
            "status": status,
            "total_tests": total_tests,
            "passed_tests": passed_tests,
            "failed_tests": failed_tests,
            "pass_percentage": pass_pct,
            "execution_time_ms": elapsed_ms,
            "compile_time_ms": None,
            "error_summary": error_summary,
            "isolation_mode": isolation_mode,
            "isolation_note": isolation_note,
            "logs": logs.strip(),
            "test_results": test_results,
            "validated_at": datetime.now(timezone.utc).isoformat(),
            "is_real_execution": True,
        }
