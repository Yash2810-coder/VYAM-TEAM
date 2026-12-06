"""End-to-end API integration tests for NovaCode Bench."""

import io
import zipfile
from fastapi.testclient import TestClient
from app.main import app


def test_full_benchmark_pipeline():
    with TestClient(app) as client:
        # 1. Health check
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        # 2. Sample repository exists
        repos = client.get("/api/repositories").json()["repositories"]
        assert any(r["repo_id"] == "repo-sample-pycart" for r in repos)

        # 3. Analyze repository
        analyzed = client.post("/api/repository/analyze", json={"repo_id": "repo-sample-pycart"})
        assert analyzed.status_code == 200
        assert analyzed.json()["repository"]["primary_language"] == "Python"

        # 4. Generate a new task
        gen_task = client.post(
            "/api/task/generate",
            json={
                "repo_id": "repo-sample-pycart",
                "language": "Python",
                "difficulty": "Advanced",
                "category": "Feature implementation",
                "scope": "Atomic Inventory Bundle Reservation",
                "constraints": "Preserve InventoryManager compatibility.",
                "target_file": "pycart/inventory.py",
            },
        )
        assert gen_task.status_code == 200
        task_id = gen_task.json()["task"]["task_id"]

        # 5. Update task
        upd = client.put(f"/api/tasks/{task_id}", json={"difficulty": "Expert"})
        assert upd.status_code == 200
        assert upd.json()["task"]["difficulty"] == "Expert"

        # 6. Generate reference implementation + code analytics
        ref = client.post("/api/code/reference", json={"task_id": task_id, "regenerate": False})
        assert ref.status_code == 200
        ref_data = ref.json()["reference"]
        assert "reserve_bundle" in ref_data["modified_code"]
        assert ref_data["analytics"]["quality_score"] > 0
        assert ref_data["analytics"]["time_complexity"].startswith("O(")
        assert ref_data["analytics"]["space_complexity"].startswith("O(")

        # 6b. On-demand code analysis endpoint
        an_res = client.post("/api/code/analyze", json={"code": "def f(arr=[]):\n    for i in arr:\n        for j in arr:\n            pass\n", "file_path": "demo.py"})
        assert an_res.status_code == 200
        an_data = an_res.json()["analytics"]
        assert an_data["time_complexity"] == "O(n^2)"
        assert any("Mutable default" in b["title"] for b in an_data["bugs"])
        assert len(an_data["suggestions"]) >= 1

        # 7. Generate pytest suite
        tests = client.post("/api/tests/generate", json={"task_id": task_id, "regenerate": False})
        assert tests.status_code == 200
        assert len(tests.json()["test_suite"]["test_cases"]) >= 4

        # 8. Run real pytest validation
        val = client.post("/api/validation/run", json={"task_id": task_id, "include_regression": True})
        assert val.status_code == 200
        val_data = val.json()["validation"]
        assert val_data["status"] == "Passed"
        assert val_data["pass_percentage"] == 100.0
        assert val_data["is_real_execution"] is True

        # 9. Run real AI evaluation with flawed candidate vs strong candidate
        presets = client.get(f"/api/evaluation/presets/{task_id}").json()["presets"]
        flawed = next(p for p in presets if p["id"] == "flawed_candidate")
        eval_flawed = client.post(
            "/api/evaluation/run",
            json={
                "task_id": task_id,
                "model_name": flawed["model_name"],
                "target_file": "pycart/inventory.py",
                "solution_code": flawed["code"],
            },
        )
        assert eval_flawed.status_code == 200
        assert eval_flawed.json()["evaluation"]["failed_tests"] >= 1

        # 10. Check reports & download
        reports = client.get("/api/reports").json()["reports"]
        assert len(reports) >= 2
        rep_id = reports[0]["report_id"]
        dl = client.get(f"/api/reports/{rep_id}/download?format=json")
        assert dl.status_code == 200

        # 11. Check stats
        stats = client.get("/api/stats")
        assert stats.status_code == 200
        assert stats.json()["kpis"]["generated_tasks"] >= 1


def test_zip_upload_and_zip_slip_rejection():
    with TestClient(app) as client:
        # Valid ZIP upload
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as zf:
            zf.writestr("demo_pkg/calc.py", "def add(a, b):\n    return a + b\n")
            zf.writestr("demo_pkg/tests/test_calc.py", "from calc import add\ndef test_add():\n    assert add(2, 3) == 5\n")
        buf.seek(0)
        res = client.post("/api/repository/upload", files={"file": ("demo_pkg.zip", buf, "application/zip")})
        assert res.status_code == 200
        assert res.json()["repository"]["source_files_count"] == 1

        # Unsafe Zip Slip archive must be rejected
        bad_buf = io.BytesIO()
        with zipfile.ZipFile(bad_buf, "w") as zf:
            zf.writestr("../../evil.py", "print('pwned')")
        bad_buf.seek(0)
        bad_res = client.post("/api/repository/upload", files={"file": ("evil.zip", bad_buf, "application/zip")})
        assert bad_res.status_code == 400


def test_ai_connection_and_settings_never_leak_key():
    with TestClient(app) as client:
        # Test connection in demo mode (no key) reports cleanly
        conn = client.post("/api/settings/test-connection")
        assert conn.status_code == 200
        assert conn.json()["connected"] is False
        assert conn.json()["ai_mode"] == "demo"

        # GET /api/settings must never expose raw api_key
        cfg = client.get("/api/settings")
        assert cfg.status_code == 200
        assert "api_key" not in cfg.json()
        assert "llm_api_key" not in cfg.json()


def test_live_llm_pipeline_with_mocked_http(monkeypatch):
    """Verify the full live_llm path (task, reference, tests, candidate gen, ai_review) using mocked HTTP."""
    import json
    import httpx
    from app.config import settings
    from app.services.llm_service import PYCART_PRICING_FIXED, PYCART_PRICING_TESTS, PYCART_PRICING_TEST_META

    orig_state = (
        settings.novacode_mode,
        settings.llm_provider,
        settings.llm_model,
        settings.llm_api_key,
        settings.last_ai_error,
    )

    class FakeResponse:
        def __init__(self, payload: dict):
            self._payload = payload

        def raise_for_status(self):
            return None

        def json(self):
            return {"candidates": [{"content": {"parts": [{"text": json.dumps(self._payload)}]}}]}

    def fake_post(url, json=None, timeout=None, headers=None):
        prompt_text = json["contents"][0]["parts"][0]["text"]
        if '"greeting"' in prompt_text:
            return FakeResponse({"status": "connected", "greeting": "Gemini live mock ready"})
        if "acceptance_criteria" in prompt_text and "Source code:" in prompt_text:
            return FakeResponse(
                {
                    "title": "[Live AI] Harden Pricing & Coupon Edge Cases",
                    "description": "Live AI generated task brief.",
                    "requirements": ["Reject inactive coupons", "Cap max_discount"],
                    "acceptance_criteria": ["All pytest cases pass"],
                    "technical_constraints": ["Backwards compatible"],
                    "expected_behavior": "Safe bounded discounts",
                    "edge_cases": ["Inactive coupon"],
                }
            )
        if "modified_code" in prompt_text:
            return FakeResponse({"modified_code": PYCART_PRICING_FIXED, "explanation": "Live AI reference fix."})
        if "test_code" in prompt_text:
            return FakeResponse(
                {
                    "test_file_name": "test_live_ai_pricing.py",
                    "test_code": PYCART_PRICING_TESTS,
                    "test_cases": PYCART_PRICING_TEST_META,
                }
            )
        if "solving a repository benchmark task" in prompt_text:
            return FakeResponse({"code": PYCART_PRICING_FIXED, "summary": "Live AI solved all edge cases."})
        return FakeResponse(
            {
                "verdict": "Strong solution passing all checks.",
                "strengths": ["Handles inactive coupons and max_discount cleanly."],
                "issues": [],
                "next_step": "Ready for merge.",
            }
        )

    monkeypatch.setattr(httpx, "post", fake_post)

    try:
        with TestClient(app) as client:
            upd = client.post(
                "/api/settings",
                json={
                    "novacode_mode": "auto",
                    "llm_provider": "gemini",
                    "llm_model": "gemini-2.5-flash",
                    "api_key": "test-only-placeholder",
                    "persist_to_env": False,
                },
            )
            assert upd.status_code == 200
            assert upd.json()["ai_mode"] == "live_llm"

            conn = client.post("/api/settings/test-connection")
            assert conn.status_code == 200
            assert conn.json()["connected"] is True

            t_res = client.post(
                "/api/task/generate",
                json={
                    "repo_id": "repo-sample-pycart",
                    "language": "Python",
                    "difficulty": "Intermediate",
                    "category": "Bug fixing",
                    "scope": "Coupon caps",
                    "constraints": "Keep API intact",
                    "target_file": "pycart/pricing.py",
                },
            )
            assert t_res.status_code == 200
            task = t_res.json()["task"]
            assert task["generation_mode"] == "live_llm"

            r_res = client.post("/api/code/reference", json={"task_id": task["task_id"]})
            assert r_res.status_code == 200
            assert r_res.json()["reference"]["generation_mode"] == "live_llm"

            ts_res = client.post("/api/tests/generate", json={"task_id": task["task_id"]})
            assert ts_res.status_code == 200
            assert ts_res.json()["test_suite"]["generation_mode"] == "live_llm"

            sol_res = client.post("/api/evaluation/generate-solution", json={"task_id": task["task_id"]})
            assert sol_res.status_code == 200
            sol_data = sol_res.json()
            assert sol_data["generated"] is True
            assert sol_data["generation_mode"] == "live_llm"

            eval_res = client.post(
                "/api/evaluation/run",
                json={
                    "task_id": task["task_id"],
                    "model_name": sol_data["model_name"],
                    "target_file": "pycart/pricing.py",
                    "solution_code": sol_data["code"],
                },
            )
            assert eval_res.status_code == 200
            ev = eval_res.json()["evaluation"]
            assert ev["pass_percentage"] == 100.0
            assert ev["ai_review"]["verdict"] == "Strong solution passing all checks."
    finally:
        (
            settings.novacode_mode,
            settings.llm_provider,
            settings.llm_model,
            settings.llm_api_key,
            settings.last_ai_error,
        ) = orig_state


def test_c_cpp_java_execution_and_error_reporting():
    """Verify real compilation, test execution, and compile-error reporting for C, C++, and Java."""
    with TestClient(app) as client:
        # Ensure all 4 sample repos are loaded
        load_res = client.post("/api/repository/load-sample")
        assert load_res.status_code == 200
        health = client.get("/api/health").json()
        assert health["toolchains"]["c"] is True
        assert health["toolchains"]["cpp"] is True
        assert health["toolchains"]["java"] is True

        cases = [
            ("repo-sample-c-ringbuf", "C", "src/ringbuf.c"),
            ("repo-sample-cpp-ratelimit", "C++", "src/ratelimiter.cpp"),
            ("repo-sample-java-invoice", "Java", "src/InvoiceCalculator.java"),
        ]

        for repo_id, lang, target_file in cases:
            # Project-wide audit & bug scan
            audit = client.post("/api/repository/evaluate-project", json={"repo_id": repo_id})
            assert audit.status_code == 200
            assert audit.json()["audit"]["files_analyzed"] >= 1

            # Task -> Reference -> Test Suite -> Validation (Passed 100%)
            t_res = client.post(
                "/api/task/generate",
                json={
                    "repo_id": repo_id,
                    "language": lang,
                    "difficulty": "Intermediate",
                    "category": "Bug fixing",
                    "scope": f"{lang} Edge Case Hardening",
                    "constraints": "Keep public API intact",
                    "target_file": target_file,
                },
            )
            assert t_res.status_code == 200
            task_id = t_res.json()["task"]["task_id"]

            val = client.post("/api/validation/run", json={"task_id": task_id, "include_regression": True})
            assert val.status_code == 200
            v_data = val.json()["validation"]
            assert v_data["status"] == "Passed", f"{lang} validation failed: {v_data}"
            assert v_data["pass_percentage"] == 100.0
            assert v_data["analytics"]["quality_score"] > 0

            # Evaluate broken compile candidate -> Compilation Error with diagnostics
            presets = client.get(f"/api/evaluation/presets/{task_id}").json()["presets"]
            broken = next(p for p in presets if p["id"] == "compile_error_candidate")
            ev_err = client.post(
                "/api/evaluation/run",
                json={
                    "task_id": task_id,
                    "model_name": broken["model_name"],
                    "target_file": target_file,
                    "solution_code": broken["code"],
                },
            )
            assert ev_err.status_code == 200
            err_data = ev_err.json()["evaluation"]
            assert err_data["status"] == "Compilation Error"
            assert err_data["error_summary"]
            assert err_data["pass_percentage"] == 0.0


def test_wasi_c_cpp_stdin_stdout_and_runtime_error():
    """Verify real Zig wasm32-wasi + Node.js WASI execution with stdin/stdout and runtime trap handling."""
    from app.services.test_runner import run_c_cpp_wasi_program

    # C program reading stdin and writing stdout
    c_prog = '''
    #include <stdio.h>
    int main(void) {
        int a = 0, b = 0;
        if (scanf("%d %d", &a, &b) == 2) {
            printf("SUM=%d\\n", a + b);
        }
        return 0;
    }
    '''
    c_res = run_c_cpp_wasi_program("C", c_prog, stdin_data="17 25\n")
    assert c_res["compile_ok"] is True
    assert c_res["mode_note"] == "wasm32_wasi"
    assert c_res["returncode"] == 0
    assert "SUM=42" in c_res["stdout"]

    # C++ program reading stdin and writing stdout
    cpp_prog = '''
    #include <iostream>
    #include <string>
    int main() {
        std::string name;
        int n = 0;
        if (std::cin >> name >> n) {
            std::cout << "HELLO:" << name << ":" << (n * 2) << std::endl;
        }
        return 0;
    }
    '''
    cpp_res = run_c_cpp_wasi_program("C++", cpp_prog, stdin_data="NovaCode 21\n")
    assert cpp_res["compile_ok"] is True
    assert cpp_res["mode_note"] == "wasm32_wasi"
    assert cpp_res["returncode"] == 0
    assert "HELLO:NovaCode:42" in cpp_res["stdout"]

    # C runtime abort/trap captured cleanly
    c_crash = '''
    #include <stdlib.h>
    int main(void) {
        abort();
        return 0;
    }
    '''
    crash_res = run_c_cpp_wasi_program("C", c_crash)
    assert crash_res["compile_ok"] is True
    assert crash_res["runtime_crashed"] is True
    assert crash_res["returncode"] != 0


def test_production_healthz_and_vercel_cors():
    with TestClient(app) as client:
        hz = client.get("/healthz")
        assert hz.status_code == 200
        assert hz.json() == {"status": "ok"}

        cors = client.options(
            "/api/health",
            headers={
                "Origin": "https://novacode-bench-preview.vercel.app",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert cors.status_code == 200
        assert cors.headers.get("access-control-allow-origin") == "https://novacode-bench-preview.vercel.app"
