import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const NODE_ENV = process.env.NODE_ENV || 'development';
const COMPILER_API_URL = (process.env.COMPILER_API_URL || 'https://wandbox.org/api').trim().replace(/\/+$/, '');
const COMPILER_PROVIDER = (
  process.env.COMPILER_PROVIDER || (COMPILER_API_URL.includes('wandbox.org') ? 'wandbox' : 'piston')
)
  .trim()
  .toLowerCase();
const COMPILER_API_KEY = (process.env.COMPILER_API_KEY || '').trim();
const DEFAULT_COMPILE_TIMEOUT_MS = Math.min(Math.max(Number(process.env.COMPILER_TIMEOUT_MS || 12000), 1000), 25000);
const DEFAULT_RUN_TIMEOUT_MS = Math.min(Math.max(Number(process.env.COMPILER_RUN_TIMEOUT_MS || 4000), 500), 10000);

const MAX_TOTAL_SOURCE_BYTES = 512 * 1024;
const MAX_STDIN_BYTES = 256 * 1024;
const MAX_OUTPUT_CHARS = 128 * 1024;

type CompilerKind = 'gcc' | 'clang';
type CppStandard = 'c++11' | 'c++14' | 'c++17' | 'c++20' | 'c++23';
type OptLevel = 'O0' | 'O1' | 'O2' | 'O3';

interface SourceFileInput {
  name: string;
  content: string;
}

interface CompileRequestBody {
  compiler: CompilerKind;
  standard: CppStandard;
  optimization: OptLevel;
  mainFile: string;
  files: SourceFileInput[];
  stdin?: string;
  flags?: string[];
  warnings?: boolean;
  debugInfo?: boolean;
  timeoutMs?: number;
  memoryLimitMb?: number;
}

interface DiagnosticItem {
  file: string;
  line: number;
  column: number;
  severity: 'error' | 'warning' | 'note';
  message: string;
  raw: string;
}

const ALLOWED_COMPILERS = new Set<CompilerKind>(['gcc', 'clang']);
const ALLOWED_STANDARDS = new Set<CppStandard>(['c++11', 'c++14', 'c++17', 'c++20', 'c++23']);
const ALLOWED_OPT = new Set<OptLevel>(['O0', 'O1', 'O2', 'O3']);

function isValidHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeFilename(name: string): string | null {
  if (typeof name !== 'string') return null;
  const normalized = name.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalized || normalized.length > 180) return null;
  const parts = normalized.split('/');
  if (parts.some((p) => !p || p === '.' || p === '..' || /[\0<>:"|?*]/.test(p))) {
    return null;
  }
  return normalized;
}

function sanitizeCompilerFlag(flag: string): boolean {
  if (typeof flag !== 'string') return false;
  const trimmed = flag.trim();
  if (!trimmed || trimmed.length > 48) return false;
  if (!/^-[A-Za-z0-9_=+.,/-]+$/.test(trimmed)) return false;
  const blockedPrefixes = ['-plugin', '-fplugin', '-specs', '-B', '-wrapper', '-imacros', '-include', '-L', '-l', '-Wl,'];
  if (blockedPrefixes.some((p) => trimmed.startsWith(p))) return false;
  return true;
}

function parseCompilerDiagnostics(stderr: string, defaultFile: string): DiagnosticItem[] {
  if (!stderr) return [];
  const lines = stderr.split(/\r?\n/);
  const items: DiagnosticItem[] = [];
  const regex = /^([^:\n]+):(\d+):(\d+):\s*(fatal error|error|warning|note):\s*(.+)$/i;
  for (const line of lines) {
    const match = regex.exec(line.trim());
    if (match) {
      const sevRaw = match[4].toLowerCase();
      const severity: 'error' | 'warning' | 'note' =
        sevRaw.includes('error') ? 'error' : sevRaw === 'warning' ? 'warning' : 'note';
      const rawFile = match[1].replace(/^\.\//, '');
      const file = rawFile === 'prog.cc' || rawFile === 'prog.cpp' ? defaultFile : rawFile || defaultFile;
      items.push({
        file,
        line: Number(match[2]) || 1,
        column: Number(match[3]) || 1,
        severity,
        message: match[5].trim(),
        raw: line,
      });
    }
  }
  return items;
}

function truncateOutput(text: string): { text: string; truncated: boolean } {
  if (text.length <= MAX_OUTPUT_CHARS) {
    return { text, truncated: false };
  }
  return {
    text: text.slice(0, MAX_OUTPUT_CHARS) + '\n\n[Output truncated at 128 KB limit]',
    truncated: true,
  };
}

interface PistonRuntime {
  language: string;
  version: string;
  aliases?: string[];
}

interface WandboxCompilerInfo {
  name: string;
  version: string;
  language: string;
}

let cachedRuntimes: { fetchedAt: number; data: unknown[] } | null = null;

async function fetchSandboxMetadata(): Promise<unknown[]> {
  if (!isValidHttpUrl(COMPILER_API_URL)) {
    throw new Error('COMPILER_API_URL is not configured with a valid http/https URL.');
  }
  if (cachedRuntimes && Date.now() - cachedRuntimes.fetchedAt < 60_000) {
    return cachedRuntimes.data;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const headers: Record<string, string> = {};
    if (COMPILER_API_KEY) {
      headers['Authorization'] = `Bearer ${COMPILER_API_KEY}`;
    }
    const endpoint = COMPILER_PROVIDER === 'wandbox' ? `${COMPILER_API_URL}/list.json` : `${COMPILER_API_URL}/runtimes`;
    const res = await fetch(endpoint, { method: 'GET', headers, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Compiler service responded with HTTP ${res.status}`);
    }
    const data = (await res.json()) as unknown[];
    if (!Array.isArray(data)) {
      throw new Error('Compiler service returned invalid runtime metadata.');
    }
    cachedRuntimes = { fetchedAt: Date.now(), data };
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function pickWandboxCompiler(compiler: CompilerKind, list: WandboxCompilerInfo[], standard: CppStandard): { name: string; version: string } {
  const cppList = list.filter((c) => c.language === 'C++');
  if (compiler === 'clang') {
    const preferred =
      (standard === 'c++23' ? cppList.find((c) => c.name === 'clang-head') : null) ||
      cppList.find((c) => c.name === 'clang-17.0.1') ||
      cppList.find((c) => c.name === 'clang-head') ||
      cppList.find((c) => c.name.startsWith('clang-'));
    if (preferred) return { name: preferred.name, version: preferred.version };
    return { name: 'clang-head', version: 'latest' };
  }
  const preferredGcc =
    (standard === 'c++23' ? cppList.find((c) => c.name === 'gcc-head') : null) ||
    cppList.find((c) => c.name === 'gcc-13.2.0') ||
    cppList.find((c) => c.name === 'gcc-head') ||
    cppList.find((c) => c.name.startsWith('gcc-'));
  if (preferredGcc) return { name: preferredGcc.name, version: preferredGcc.version };
  return { name: 'gcc-13.2.0', version: '13.2.0' };
}

function resolvePistonLanguage(compiler: CompilerKind, runtimes: PistonRuntime[]): { language: string; version: string } {
  const cppRuntimes = runtimes.filter(
    (r) =>
      r.language === 'c++' ||
      r.language === 'cpp' ||
      r.language === 'clang++' ||
      (Array.isArray(r.aliases) && (r.aliases.includes('cpp') || r.aliases.includes('c++') || r.aliases.includes('g++')))
  );
  if (compiler === 'clang') {
    const clangRuntime = runtimes.find((r) => r.language.toLowerCase().includes('clang'));
    if (clangRuntime) return { language: clangRuntime.language, version: clangRuntime.version };
  }
  const gccRuntime = cppRuntimes.find((r) => r.language === 'c++' || r.language === 'cpp') || cppRuntimes[0];
  if (gccRuntime) return { language: gccRuntime.language, version: gccRuntime.version };
  return { language: 'c++', version: '*' };
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'yuzucode-server',
      environment: NODE_ENV,
      compilerProvider: COMPILER_PROVIDER,
      compilerConfigured: isValidHttpUrl(COMPILER_API_URL),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/compilers', async (_req: Request, res: Response) => {
    const supportedStandards: CppStandard[] = ['c++11', 'c++14', 'c++17', 'c++20', 'c++23'];
    if (!isValidHttpUrl(COMPILER_API_URL)) {
      res.status(503).json({
        available: false,
        error: 'Compiler service URL is not configured on the server (COMPILER_API_URL).',
        compilers: [
          { id: 'gcc', name: 'GCC (g++)', available: false, standards: supportedStandards },
          { id: 'clang', name: 'Clang (clang++)', available: false, standards: supportedStandards },
        ],
      });
      return;
    }

    try {
      const metadata = await fetchSandboxMetadata();
      if (COMPILER_PROVIDER === 'wandbox') {
        const list = metadata as WandboxCompilerInfo[];
        const gccMatch = list.find((c) => c.language === 'C++' && c.name === 'gcc-13.2.0') || list.find((c) => c.language === 'C++' && c.name.startsWith('gcc-'));
        const clangMatch = list.find((c) => c.language === 'C++' && c.name === 'clang-17.0.1') || list.find((c) => c.language === 'C++' && c.name.startsWith('clang-'));
        res.json({
          available: Boolean(gccMatch || clangMatch),
          adapter: 'wandbox-sandbox',
          compilers: [
            { id: 'gcc', name: 'GCC (g++)', version: gccMatch?.version || null, available: Boolean(gccMatch), standards: supportedStandards },
            { id: 'clang', name: 'Clang (clang++)', version: clangMatch?.version || null, available: Boolean(clangMatch), standards: supportedStandards },
          ],
        });
        return;
      }

      const runtimes = metadata as PistonRuntime[];
      const hasCpp = runtimes.some((r) => r.language === 'c++' || r.language === 'cpp');
      const hasClang = runtimes.some((r) => r.language.toLowerCase().includes('clang'));
      const cppMatch = runtimes.find((r) => r.language === 'c++' || r.language === 'cpp');
      const clangMatch = runtimes.find((r) => r.language.toLowerCase().includes('clang'));

      res.json({
        available: hasCpp || hasClang,
        adapter: 'piston-v2',
        compilers: [
          { id: 'gcc', name: 'GCC (g++)', version: cppMatch?.version || null, available: hasCpp, standards: supportedStandards },
          {
            id: 'clang',
            name: 'Clang (clang++)',
            version: clangMatch?.version || null,
            available: hasClang,
            standards: supportedStandards,
            note: hasClang ? undefined : 'Clang runtime is not installed on the connected Piston sandbox.',
          },
        ],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach isolated compiler service.';
      res.status(503).json({
        available: false,
        adapter: COMPILER_PROVIDER,
        error: `Isolated compiler service unreachable: ${message}`,
        compilers: [
          { id: 'gcc', name: 'GCC (g++)', available: false, standards: supportedStandards },
          { id: 'clang', name: 'Clang (clang++)', available: false, standards: supportedStandards },
        ],
      });
    }
  });

  app.post('/api/compile', async (req: Request, res: Response) => {
    if (!isValidHttpUrl(COMPILER_API_URL)) {
      res.status(503).json({
        ok: false,
        errorCode: 'COMPILER_UNCONFIGURED',
        error: 'No isolated compiler service is configured. Set COMPILER_API_URL on the server.',
      });
      return;
    }

    const body = req.body as Partial<CompileRequestBody>;
    const compiler: CompilerKind = ALLOWED_COMPILERS.has(body.compiler as CompilerKind)
      ? (body.compiler as CompilerKind)
      : 'gcc';
    const standard: CppStandard = ALLOWED_STANDARDS.has(body.standard as CppStandard)
      ? (body.standard as CppStandard)
      : 'c++20';
    const optimization: OptLevel = ALLOWED_OPT.has(body.optimization as OptLevel)
      ? (body.optimization as OptLevel)
      : 'O2';

    if (!Array.isArray(body.files) || body.files.length === 0 || body.files.length > 64) {
      res.status(400).json({ ok: false, errorCode: 'INVALID_FILES', error: 'Provide between 1 and 64 source files.' });
      return;
    }

    let totalBytes = 0;
    const sanitizedFiles: SourceFileInput[] = [];
    for (const file of body.files) {
      const safeName = sanitizeFilename(file?.name);
      if (!safeName || typeof file?.content !== 'string') {
        res.status(400).json({ ok: false, errorCode: 'INVALID_FILENAME', error: `Invalid file entry: ${String(file?.name)}` });
        return;
      }
      totalBytes += Buffer.byteLength(file.content, 'utf8');
      if (totalBytes > MAX_TOTAL_SOURCE_BYTES) {
        res.status(413).json({ ok: false, errorCode: 'PAYLOAD_TOO_LARGE', error: 'Total source code size exceeds 512 KB limit.' });
        return;
      }
      sanitizedFiles.push({ name: safeName, content: file.content });
    }

    const stdin = typeof body.stdin === 'string' ? body.stdin : '';
    if (Buffer.byteLength(stdin, 'utf8') > MAX_STDIN_BYTES) {
      res.status(413).json({ ok: false, errorCode: 'STDIN_TOO_LARGE', error: 'Standard input exceeds 256 KB limit.' });
      return;
    }

    const requestedMain = sanitizeFilename(body.mainFile || sanitizedFiles[0].name) || sanitizedFiles[0].name;
    const mainFileEntry = sanitizedFiles.find((f) => f.name === requestedMain) || sanitizedFiles[0];
    const secondaryFiles = sanitizedFiles.filter((f) => f.name !== mainFileEntry.name);
    const orderedFiles = [mainFileEntry, ...secondaryFiles];

    const customFlags = Array.isArray(body.flags)
      ? body.flags.filter((f): f is string => typeof f === 'string' && sanitizeCompilerFlag(f)).slice(0, 16)
      : [];

    const compileArgs = [`-std=${standard}`, `-${optimization}`];
    if (body.warnings !== false) compileArgs.push('-Wall', '-Wextra');
    if (body.debugInfo) compileArgs.push('-g');
    compileArgs.push(...customFlags);

    const runTimeoutMs = Math.min(Math.max(Number(body.timeoutMs || DEFAULT_RUN_TIMEOUT_MS), 500), 10000);
    const memoryLimitBytes = Math.min(Math.max(Number(body.memoryLimitMb || 256), 32), 512) * 1024 * 1024;

    const controller = new AbortController();
    const requestTimer = setTimeout(() => controller.abort(), DEFAULT_COMPILE_TIMEOUT_MS + runTimeoutMs + 5000);
    const startedAt = Date.now();

    try {
      if (COMPILER_PROVIDER === 'wandbox') {
        const list = (await fetchSandboxMetadata().catch(() => [])) as WandboxCompilerInfo[];
        const target = pickWandboxCompiler(compiler, list, standard);
        const extraSources = secondaryFiles.filter((f) => /\.(cpp|cc|cxx|c)$/i.test(f.name)).map((f) => f.name);
        const wandboxFlags = [...compileArgs, ...extraSources].join('\n');

        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (COMPILER_API_KEY) headers['Authorization'] = `Bearer ${COMPILER_API_KEY}`;

        const wbRes = await fetch(`${COMPILER_API_URL}/compile.json`, {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            compiler: target.name,
            code: mainFileEntry.content,
            codes: secondaryFiles.map((f) => ({ file: f.name, code: f.content })),
            stdin,
            'compiler-option-raw': wandboxFlags,
          }),
        });

        const elapsedMs = Date.now() - startedAt;
        if (!wbRes.ok) {
          const errText = await wbRes.text().catch(() => '');
          res.status(502).json({
            ok: false,
            errorCode: 'COMPILER_UPSTREAM_ERROR',
            error: `Compiler service returned HTTP ${wbRes.status}${errText ? `: ${errText.slice(0, 300)}` : ''}`,
          });
          return;
        }

        const wbData = (await wbRes.json()) as {
          status?: string;
          signal?: string;
          compiler_output?: string;
          compiler_error?: string;
          compiler_message?: string;
          program_output?: string;
          program_error?: string;
          program_message?: string;
        };

        const rawCompErr = wbData.compiler_error || wbData.compiler_message || '';
        const compErr = truncateOutput(rawCompErr);
        const compOut = truncateOutput(wbData.compiler_output || '');
        const runOut = truncateOutput(wbData.program_output || '');
        const runErr = truncateOutput(wbData.program_error || '');
        const diagnostics = parseCompilerDiagnostics(compErr.text, mainFileEntry.name);
        const hasCompileError = diagnostics.some((d) => d.severity === 'error') || (wbData.status === undefined && Boolean(rawCompErr));
        const exitCode = wbData.status !== undefined && wbData.status !== '' ? Number(wbData.status) : hasCompileError ? 1 : 0;
        const timedOut = wbData.signal === 'SIGKILL' || wbData.signal === 'SIGTERM' || wbData.signal === 'SIGXCPU';

        res.json({
          ok: true,
          adapter: 'wandbox-sandbox',
          compilerUsed: `${target.name}`,
          standard,
          optimization,
          executionTimeMs: elapsedMs,
          compile: {
            code: hasCompileError ? 1 : 0,
            signal: null,
            stdout: compOut.text,
            stderr: compErr.text,
            truncated: compOut.truncated || compErr.truncated,
          },
          run: hasCompileError
            ? null
            : {
                code: Number.isNaN(exitCode) ? 0 : exitCode,
                signal: wbData.signal || null,
                stdout: runOut.text,
                stderr: runErr.text,
                timedOut,
                truncated: runOut.truncated || runErr.truncated,
              },
          diagnostics,
        });
        return;
      }

      // Piston v2 adapter
      const runtimes = (await fetchSandboxMetadata()) as PistonRuntime[];
      if (compiler === 'clang' && !runtimes.some((r) => r.language.toLowerCase().includes('clang'))) {
        res.status(422).json({
          ok: false,
          errorCode: 'COMPILER_UNAVAILABLE',
          error: 'Clang is not available on the configured Piston sandbox. Switch to GCC or configure a Clang-enabled sandbox.',
        });
        return;
      }
      const runtimeTarget = resolvePistonLanguage(compiler, runtimes);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (COMPILER_API_KEY) headers['Authorization'] = `Bearer ${COMPILER_API_KEY}`;

      const pistonRes = await fetch(`${COMPILER_API_URL}/execute`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          language: runtimeTarget.language,
          version: runtimeTarget.version,
          files: orderedFiles,
          stdin,
          args: [],
          compile_args: compileArgs,
          compile_timeout: DEFAULT_COMPILE_TIMEOUT_MS,
          run_timeout: runTimeoutMs,
          compile_memory_limit: memoryLimitBytes,
          run_memory_limit: memoryLimitBytes,
        }),
      });

      const elapsedMs = Date.now() - startedAt;
      if (!pistonRes.ok) {
        const errorText = await pistonRes.text().catch(() => '');
        res.status(502).json({
          ok: false,
          errorCode: 'COMPILER_UPSTREAM_ERROR',
          error: `Compiler service returned HTTP ${pistonRes.status}${errorText ? `: ${errorText.slice(0, 300)}` : ''}`,
        });
        return;
      }

      const result = (await pistonRes.json()) as {
        version?: string;
        compile?: { stdout?: string; stderr?: string; code?: number | null; signal?: string | null };
        run?: { stdout?: string; stderr?: string; code?: number | null; signal?: string | null };
      };

      const compileStderr = truncateOutput(result.compile?.stderr || '');
      const compileStdout = truncateOutput(result.compile?.stdout || '');
      const runStdout = truncateOutput(result.run?.stdout || '');
      const runStderr = truncateOutput(result.run?.stderr || '');
      const diagnostics = parseCompilerDiagnostics(compileStderr.text, mainFileEntry.name);
      const compileCode = typeof result.compile?.code === 'number' ? result.compile.code : 0;
      const runCode = typeof result.run?.code === 'number' ? result.run.code : null;
      const timedOut = result.run?.signal === 'SIGKILL' || result.run?.signal === 'SIGTERM';

      res.json({
        ok: true,
        adapter: 'piston-v2',
        compilerUsed: `${compiler} (${result.version || runtimeTarget.version})`,
        standard,
        optimization,
        executionTimeMs: elapsedMs,
        compile: {
          code: compileCode,
          signal: result.compile?.signal || null,
          stdout: compileStdout.text,
          stderr: compileStderr.text,
          truncated: compileStdout.truncated || compileStderr.truncated,
        },
        run: result.run
          ? {
              code: runCode,
              signal: result.run.signal || null,
              stdout: runStdout.text,
              stderr: runStderr.text,
              timedOut,
              truncated: runStdout.truncated || runStderr.truncated,
            }
          : null,
        diagnostics,
      });
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      res.status(isAbort ? 504 : 503).json({
        ok: false,
        errorCode: isAbort ? 'COMPILER_TIMEOUT' : 'COMPILER_CONNECTION_FAILED',
        error: isAbort
          ? 'Compilation/execution request timed out waiting for the sandbox.'
          : `Failed to communicate with compiler service: ${err instanceof Error ? err.message : 'Unknown error'}`,
      });
    } finally {
      clearTimeout(requestTimer);
    }
  });

  if (NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[YuzuCode Server Error]', err);
    if (!res.headersSent) {
      res.status(500).json({ ok: false, errorCode: 'INTERNAL_ERROR', error: 'Internal server error.' });
    }
  });

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`YuzuCode server listening on http://0.0.0.0:${PORT} (${NODE_ENV})`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down YuzuCode server gracefully...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

createServer().catch((err) => {
  console.error('Failed to start YuzuCode server:', err);
  process.exit(1);
});
