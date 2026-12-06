# VYAM-TEAM — NovaCode Bench

NovaCode Bench is an AI-powered coding task evaluation platform that generates programming challenges, executes code, runs automated test cases, validates solutions, analyzes code quality, and generates detailed performance reports. Supports **Python**, **C**, **C++**, and **Java**.

**Team:** TEAM YVAM • **Team Leader:** K. Mahesh Reddy  
**Problem Statement:** Coding Task Factory — Automatically generate and validate realistic coding tasks to evaluate AI coding systems.

---

## Key Capabilities

1. **Multi-Language Repository Intake & Analysis:** Import built-in sample projects (`pycart-billing`, `c-ringbuf`, `cpp-ratelimit`, `java-invoice`), upload ZIP archives (with Zip Slip, symlink, file-count, and 25 MB safety guards), or clone/import public GitHub & GitLab repositories.
2. **Code Quality & Complexity Analytics:** Compute quality scores (`0–100` + letter grade), Big-O time/space complexity, cyclomatic complexity, static & runtime bug detection, and project-wide audits.
3. **AI-Assisted Task & Reference Generation:** Generate coding tasks, acceptance criteria, reference implementations, and unified diffs using Live LLM mode (Gemini, OpenAI, Anthropic, OpenAI-compatible, or Ollama) or zero-key AST-aware Demo Mode.
4. **Automated Multi-Language Test Suites & Isolated Execution:**
   - **Python:** Real `pytest` execution with JUnit XML parsing.
   - **C & C++:** Compiled via **Zig 0.14.0** (`zig cc` / `zig c++ -target wasm32-wasi`) and executed inside **Node.js WASI** (`node:wasi` with `--max-old-space-size=128`) with full `stdin`/`stdout`/diagnostic capture.
   - **Java:** Compiled and executed with **OpenJDK 21** (`javac` / `java -Xmx192m`).
   - **Security & Resource Limits:** Stripped environment variables (no API secrets leaked to user code), isolated temporary workspaces, strict execution timeouts, and Linux `resource.setrlimit` (`RLIMIT_CPU`, `RLIMIT_FSIZE`, `RLIMIT_NOFILE`) in production containers.
5. **AI Candidate Evaluation & Reports:** Evaluate AI-generated solutions with real test execution, diff comparison, and exportable JSON / Markdown reports.

---

## Project Structure

```text
NovaCode-Bench/
├── backend/                  # FastAPI + Pydantic + SQLite + multi-language runner
│   ├── app/
│   │   ├── main.py           # API routes, CORS, lifespan seeding, /api/health, /healthz
│   │   ├── config.py         # Toolchain discovery (Zig, Node, JDK, Python) & env config
│   │   ├── schemas.py        # Pydantic request/response schemas
│   │   ├── storage.py        # SQLite persistence layer
│   │   └── services/
│   │       ├── code_analytics.py
│   │       ├── llm_service.py
│   │       ├── repo_analyzer.py
│   │       └── test_runner.py
│   ├── tests/                # Backend pytest API & WASI execution test suite
│   ├── pytest.ini
│   └── requirements.txt
├── frontend/                 # React + Vite + TypeScript + Tailwind + Monaco Editor
│   ├── src/
│   │   ├── api.ts            # Typed API client (reads VITE_API_BASE_URL)
│   │   ├── App.tsx
│   │   ├── types.ts
│   │   └── components/       # Dashboard, Repository, Task, Editor, Validation, AI Eval, Reports, Settings
│   ├── vercel.json           # Vercel SPA rewrites & security headers
│   ├── vite.config.ts
│   ├── package.json
│   └── package-lock.json
├── sample-project/           # PyCart Billing Python sample repo
├── sample-projects/          # C RingBuffer, C++ RateLimiter, and Java Invoice samples
├── Dockerfile                # Production Docker image (Python 3.12 + OpenJDK 21 + Node 22 + Zig 0.14.0)
├── render.yaml               # Render Blueprint for backend web service & persistent disk
├── DEPLOYMENT.md             # Step-by-step Vercel (Frontend) + Render (Backend) deploy guide
├── .env.example              # Backend environment template (placeholders only)
└── frontend/.env.example     # Frontend environment template
```

---

## Local Development Setup

### Prerequisites
- **Python 3.12+**
- **Node.js 22+** (provides `npm` and `node:wasi`)
- **Zig 0.14.0** (for C/C++ `wasm32-wasi` compilation)
- **OpenJDK 21** (`javac` / `java`)

### 1. Environment Setup
```powershell
copy .env.example .env
```
Leave API keys empty to run in **Demo Mode**, or set `LLM_API_KEY` (e.g., Gemini) for **Live LLM Mode**.

### 2. Backend Setup & Run
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Frontend Setup & Run
```powershell
cd frontend
npm install
npm run dev
```

### 4. Local URLs & Tests
- **Frontend UI:** `http://localhost:5173`
- **Backend API & Swagger Docs:** `http://127.0.0.1:8000/docs`
- **Backend Tests:**
  ```powershell
  cd backend
  .\.venv\Scripts\python.exe -m pytest -v
  ```
- **Frontend Production Build Check:**
  ```powershell
  cd frontend
  npm run build
  ```

---

## Production Deployment (Vercel + Render)

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the complete deployment walkthrough:
- **Backend → Render (Docker):** Uses [Dockerfile](./Dockerfile) and [render.yaml](./render.yaml) with Python 3.12, Zig 0.14.0 (`wasm32-wasi`), Node.js 22 WASI, OpenJDK 21, `CORS_ORIGIN_REGEX=https://.*\.vercel\.app`, `/api/health`, `/healthz`, and `/docs`.
- **Frontend → Vercel (Vite):** Set Root Directory to `frontend`, configure `VITE_API_BASE_URL` to your deployed backend URL, and deploy using [frontend/vercel.json](./frontend/vercel.json).
