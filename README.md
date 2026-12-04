# YuzuCode

**Your Code. Your Workspace.**  
A browser-based C++ IDE built with React, TypeScript, CodeMirror 6, FlexLayout docking, IndexedDB local-first persistence, and an isolated Express compiler adapter.

---

## Architecture Overview

- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS + CodeMirror 6 + FlexLayout React + Zustand + IndexedDB (`idb`) + JSZip.
- **Backend**: Express server (`server.ts`) serving the production static bundle and exposing:
  - `GET /api/health` — Render health check endpoint.
  - `GET /api/compilers` — Discovers available GCC / Clang runtimes from the configured isolated sandbox.
  - `POST /api/compile` — Validates and forwards multi-file C++ compilation and execution requests to an external isolated Piston-compatible sandbox.
- **Security & Isolation**: Arbitrary user C++ code is **never** executed inside the web server process. All compilation and execution occur exclusively inside the configured isolated sandbox (`COMPILER_API_URL`) with CPU, memory, timeout, and output-size limits.
- **Local-First Storage**: User projects, files, layouts, snippets, templates, test cases, notes, and settings are stored in the browser's IndexedDB. Clearing browser site data removes local storage unless exported via ZIP or JSON backup.

---

## Local Development

```bash
npm install
cp .env.example .env
npm run dev
```

Run unit tests:

```bash
npm test
```

Build for production:

```bash
npm run build
npm start
```

---

## Environment Variables

See `.env.example`:

| Variable | Description | Example |
| --- | --- | --- |
| `NODE_ENV` | Runtime mode (`development` or `production`) | `production` |
| `PORT` | HTTP port (automatically provided by Render) | `3000` |
| `COMPILER_PROVIDER` | Compiler adapter (`wandbox` or `piston`) | `wandbox` |
| `COMPILER_API_URL` | Base URL of isolated compiler service | `https://wandbox.org/api` |
| `COMPILER_API_KEY` | Optional Bearer token for private self-hosted compiler sandboxes | *(leave blank if unused)* |
| `COMPILER_TIMEOUT_MS` | Compilation timeout in milliseconds (1000–25000) | `12000` |
| `COMPILER_RUN_TIMEOUT_MS` | Program execution timeout in milliseconds (500–10000) | `4000` |

Never commit `.env` or expose `COMPILER_API_KEY` in client code.

---

## Deploying to Render

1. **Create a Git Repository**: Push your YuzuCode source tree to GitHub, GitLab, or Bitbucket (ensure `.env` and `node_modules` are excluded via `.gitignore`).
2. **Connect to Render**: Sign in at [render.com](https://render.com/), click **New + -> Web Service**, and connect your repository.
3. **Select Service Type**: Choose **Web Service** (Node runtime) so both the React frontend and Express compiler proxy run from a single service.
4. **Configure Build & Start Commands**:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
5. **Add Environment Variables**:
   - `NODE_ENV` = `production`
   - `COMPILER_API_URL` = URL of your isolated Piston-compatible execution service (e.g., a separately hosted Dockerized Piston instance or external Piston endpoint)
   - `COMPILER_API_KEY` = *(optional secret if your sandbox requires authentication)*
6. **Configure Health Check**:
   - Set **Health Check Path** to `/api/health`.
7. **Deploy & Inspect Logs**: Click **Create Web Service** and monitor the Render build and runtime logs until `YuzuCode server listening on http://0.0.0.0:<PORT> (production)` appears.
8. **Verify Deployed URL**:
   - Open your `.onrender.com` URL and verify the Start Screen loads.
   - Create a project and check the Compiler panel or Status Bar to confirm `/api/compilers` connectivity.
   - Run a sample C++ program (`Ctrl+Enter`) to verify end-to-end compilation and execution.

---

## Compiler Sandbox Deployment Notes

- A standard Render Web Service process does **not** provide container/cgroup isolation for running untrusted user binaries. Always point `COMPILER_API_URL` to a dedicated, containerized sandbox (such as a self-hosted Piston Docker instance with cgroups/seccomp/ulimits enabled, or an external Piston-compatible API).
- If the configured compiler service is unreachable or unconfigured, YuzuCode reports a clear `Isolated Compiler Service Unavailable` state and never fabricates compilation output.

---

## Troubleshooting Render Deployments

- **Build fails with missing devDependencies**: Ensure `NODE_ENV` is not set to `production` during the *build* phase if npm skips devDependencies, or keep TypeScript/Vite build dependencies available during `npm install`.
- **Health check fails**: Confirm the server listens on `process.env.PORT` (`server.ts` reads `PORT` automatically) and `/api/health` returns HTTP `200`.
- **Compiler shows Offline / 503**: Verify `COMPILER_API_URL` is reachable from Render's outbound network and points to a Piston v2 base URL without a trailing `/execute`.
