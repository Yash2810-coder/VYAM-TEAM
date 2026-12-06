# NovaCode Bench Production Backend Image (Python 3.12 + OpenJDK 21 + Node.js 22 WASI + Zig 0.14.0)
FROM python:3.12-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DEBIAN_FRONTEND=noninteractive \
    NOVACODE_DATA_DIR=/var/data \
    PORT=8000

# System deps: git (public repo cloning), OpenJDK 21 (Java), Node.js 22 (WASI runtime), xz-utils (Zig archive)
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    git \
    gnupg \
    openjdk-21-jdk-headless \
    xz-utils \
    && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/*

# Install Zig 0.14.0 for wasm32-wasi C and C++ compilation
RUN curl -fsSL https://ziglang.org/download/0.14.0/zig-linux-x86_64-0.14.0.tar.xz -o /tmp/zig.tar.xz \
    && mkdir -p /opt/zig \
    && tar -xJf /tmp/zig.tar.xz -C /opt/zig --strip-components=1 \
    && ln -s /opt/zig/zig /usr/local/bin/zig \
    && rm -f /tmp/zig.tar.xz

# Pre-warm Zig wasm32-wasi C & C++ stdlib caches so first production runs are instantaneous
RUN mkdir -p /tmp/zig-cache \
    && printf '#include <stdio.h>\nint main(void){printf("ok");return 0;}\n' > /tmp/warm.c \
    && ZIG_GLOBAL_CACHE_DIR=/tmp/zig-cache zig cc -target wasm32-wasi -std=c11 /tmp/warm.c -o /tmp/warm_c.wasm \
    && printf '#include <iostream>\nint main(){std::cout<<"ok";return 0;}\n' > /tmp/warm.cpp \
    && ZIG_GLOBAL_CACHE_DIR=/tmp/zig-cache zig c++ -target wasm32-wasi -std=c++17 /tmp/warm.cpp -o /tmp/warm_cpp.wasm \
    && rm -f /tmp/warm.c /tmp/warm.cpp /tmp/warm_c.wasm /tmp/warm_cpp.wasm \
    && chmod -R 777 /tmp/zig-cache

WORKDIR /app

COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r /app/backend/requirements.txt

COPY backend /app/backend
COPY sample-project /app/sample-project
COPY sample-projects /app/sample-projects

# Create non-root runtime user and persistent data mount directory
RUN useradd -m -u 10001 novacode \
    && mkdir -p /var/data/repos /var/data/generated-tasks /var/data/reports \
    && chown -R novacode:novacode /app /var/data

USER novacode
WORKDIR /app/backend

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\", \"8000\")}/api/health', timeout=4)"

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
