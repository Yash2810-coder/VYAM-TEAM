"""Configuration settings for NovaCode Bench backend."""

import os
import shutil
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent.parent  # NovaCode-Bench/
BACKEND_DIR = BASE_DIR / "backend"
SAMPLE_PROJECT_DIR = BASE_DIR / "sample-project"
SAMPLE_PROJECTS_DIR = BASE_DIR / "sample-projects"
ENV_PATH = BASE_DIR / ".env"

load_dotenv(ENV_PATH)

# Support persistent disk mount in production (e.g. NOVACODE_DATA_DIR=/var/data on Render)
_custom_data_root = os.getenv("NOVACODE_DATA_DIR", "").strip()
if _custom_data_root:
    DATA_DIR = Path(_custom_data_root)
    GENERATED_TASKS_DIR = DATA_DIR / "generated-tasks"
    REPORTS_DIR = DATA_DIR / "reports"
else:
    DATA_DIR = BACKEND_DIR / "data"
    GENERATED_TASKS_DIR = BASE_DIR / "generated-tasks"
    REPORTS_DIR = BASE_DIR / "reports"

REPOS_STORAGE_DIR = DATA_DIR / "repos"
DB_PATH = DATA_DIR / "novacode_bench.db"

for directory in (GENERATED_TASKS_DIR, REPORTS_DIR, DATA_DIR, REPOS_STORAGE_DIR):
    directory.mkdir(parents=True, exist_ok=True)


def discover_toolchain_bins() -> dict[str, str]:
    """Locate Python, GCC, G++, Zig, Node, javac, and java binaries on PATH, /opt, or LocalAppData."""
    local_programs = Path(os.environ.get("LOCALAPPDATA", "")) / "Programs"
    bins: dict[str, str] = {}

    for tool in ("gcc", "g++", "javac", "java", "zig", "node"):
        found = shutil.which(tool)
        if found:
            bins[tool] = found

    # Check Linux /opt/zig installation
    opt_zig = Path("/opt/zig/zig")
    if opt_zig.exists():
        bins["zig"] = str(opt_zig)

    # Check portable Node.js (Windows)
    node_exe = local_programs / "nodejs" / "node.exe"
    if node_exe.exists() and "node" not in bins:
        bins["node"] = str(node_exe)

    # Check portable Zig (Windows: prefer zig14 which supports wasm32-wasi C++ libc++ cleanly)
    for folder_name in ("zig14", "zig"):
        zig_root = local_programs / folder_name
        if zig_root.exists():
            for sub in zig_root.iterdir():
                if sub.is_dir():
                    exe = sub / "zig.exe"
                    if exe.exists():
                        bins["zig"] = str(exe)
                        break
        if folder_name == "zig14" and "zig" in bins:
            break

    # Check portable WinLibs MinGW-w64
    winlibs_bin = local_programs / "winlibs" / "mingw64" / "bin"
    if winlibs_bin.exists():
        for tool in ("gcc", "g++"):
            exe = winlibs_bin / f"{tool}.exe"
            if exe.exists() and tool not in bins:
                bins[tool] = str(exe)

    # Check portable JDK 21 (Windows)
    jdk_root = local_programs / "jdk21"
    if jdk_root.exists():
        for sub in jdk_root.iterdir():
            if sub.is_dir():
                for tool in ("javac", "java"):
                    exe = sub / "bin" / f"{tool}.exe"
                    if exe.exists() and tool not in bins:
                        bins[tool] = str(exe)

    return bins


class Settings:
    novacode_mode: str = os.getenv("NOVACODE_MODE", "auto")
    llm_provider: str = os.getenv("LLM_PROVIDER", "gemini")
    llm_model: str = os.getenv("LLM_MODEL", "gemini-2.5-flash")
    llm_base_url: str = os.getenv("LLM_BASE_URL", "").strip()
    llm_api_key: str = (
        os.getenv("LLM_API_KEY", "").strip()
        or os.getenv("GEMINI_API_KEY", "").strip()
        or os.getenv("GOOGLE_API_KEY", "").strip()
    )
    anthropic_api_key: str = os.getenv("ANTHROPIC_API_KEY", "").strip()
    openai_api_key: str = os.getenv("OPENAI_API_KEY", "").strip()
    test_timeout_seconds: int = int(os.getenv("TEST_TIMEOUT_SECONDS", "20"))
    prefer_docker_sandbox: bool = os.getenv("PREFER_DOCKER_SANDBOX", "true").lower() == "true"
    cors_origins: list[str] = [
        o.strip().rstrip("/")
        for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
        if o.strip()
    ]
    cors_origin_regex: str = os.getenv("CORS_ORIGIN_REGEX", r"https://.*\.vercel\.app").strip()
    last_ai_error: str | None = None

    @property
    def active_api_key(self) -> str:
        provider = self.llm_provider.lower()
        if provider == "anthropic":
            return self.anthropic_api_key or self.llm_api_key
        if provider in {"openai", "openai_compatible"}:
            return self.openai_api_key or self.llm_api_key
        if provider == "ollama":
            return "ollama-local"
        return self.llm_api_key or self.anthropic_api_key or self.openai_api_key

    @property
    def is_live_ai(self) -> bool:
        if self.novacode_mode.lower() == "demo":
            return False
        if self.llm_provider.lower() == "ollama":
            return True
        if self.llm_base_url and self.llm_provider.lower() in {"openai_compatible", "ollama"}:
            return bool(self.active_api_key or self.llm_provider.lower() == "ollama")
        return bool(self.active_api_key)


settings = Settings()
