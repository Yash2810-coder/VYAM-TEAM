# NovaCode Bench — Production Deployment Guide (Render + Vercel)

This project is pre-configured for split production hosting:
- **Backend (`Dockerfile` + `render.yaml`) → Render** (includes Python 3.12, OpenJDK 21, Node.js 22 WASI, Zig 0.14.0, SQLite persistent disk, and Linux `rlimit` isolation).
- **Frontend (`frontend/vercel.json`) → Vercel** (React + Vite + Tailwind + Monaco Editor).

---

## 1. Push Code to GitHub
Create a GitHub repository (public or private) and push `NovaCode-Bench/` (ensure `.env` and `backend/data/` remain ignored by `.gitignore`):
```powershell
cd C:\Users\karthik\.gemini\antigravity\scratch\NovaCode-Bench
git init
git add .
git commit -m "Initial NovaCode Bench production release"
git branch -M main
git remote add origin https://github.com/<your-username>/novacode-bench.git
git push -u origin main
```

---

## 2. Deploy Backend to Render (Docker + Persistent Disk)
1. Sign in at https://dashboard.render.com.
2. Click **New + → Blueprint** (or **Web Service**), connect your GitHub repository, and Render will automatically read `render.yaml` and `Dockerfile`.
   *(Note: `render.yaml` requests a `1 GB` persistent disk at `/var/data`, which requires a Render paid Starter instance or you can remove the `disk:` block for Render's Free Docker tier using ephemeral `/tmp` storage.)*
3. Under **Environment Variables** in Render, set:
   - `CORS_ORIGINS`: your exact Vercel URL once created (e.g. `https://novacode-bench.vercel.app`)
   - `CORS_ORIGIN_REGEX`: `https://.*\.vercel\.app`
   - `LLM_API_KEY` (optional, for Live AI mode — e.g., Gemini API key)
   - `LLM_PROVIDER`: `gemini` (or `openai` / `anthropic`)
4. Deploy and verify:
   - Health check: `https://<your-render-service>.onrender.com/api/health`
   - Swagger Docs: `https://<your-render-service>.onrender.com/docs`

---

## 3. Deploy Frontend to Vercel
1. Sign in at https://vercel.com and click **Add New → Project**.
2. Import the same GitHub repository and set **Root Directory** to `frontend`.
3. Vercel reads `frontend/vercel.json` automatically (`npm run build`, output `dist`).
4. Add Environment Variable in Vercel:
   - `VITE_API_BASE_URL` = `https://<your-render-service>.onrender.com`
5. Click **Deploy**, then update `CORS_ORIGINS` in Render with your final `https://<your-app>.vercel.app` URL.

---

## 4. Post-Deployment Smoke Checks
1. Open `https://<your-app>.vercel.app` — confirm Dashboard KPIs load and `GET /api/health` reports all 4 toolchains (`python`, `c`, `cpp`, `java` = `true`).
2. Test **Repository → Evaluate Project & Detect Bugs**.
3. Test **Generate Task → Validation** on Python, C (`zig cc` WASI), C++ (`zig c++` WASI), and Java (`javac`/`java`).
4. Confirm zero CORS or console errors in browser DevTools.
