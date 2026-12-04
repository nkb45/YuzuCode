import type { CompilerKind, CompilerOptions, DiagnosticItem } from '../types/ide';

export interface CompilerAvailabilityItem {
  id: CompilerKind;
  name: string;
  version?: string | null;
  available: boolean;
  standards: string[];
  note?: string;
}

export interface CompilerCapabilitiesResponse {
  available: boolean;
  adapter?: string;
  error?: string;
  compilers: CompilerAvailabilityItem[];
}

export interface CompileApiResponse {
  ok: boolean;
  error?: string;
  errorCode?: string;
  adapter?: string;
  compilerUsed?: string;
  standard?: string;
  optimization?: string;
  executionTimeMs?: number;
  compile?: {
    code: number;
    signal: string | null;
    stdout: string;
    stderr: string;
    truncated?: boolean;
  };
  run?: {
    code: number | null;
    signal: string | null;
    stdout: string;
    stderr: string;
    timedOut: boolean;
    truncated?: boolean;
  } | null;
  diagnostics?: Array<Omit<DiagnosticItem, 'id'>>;
}

export async function fetchCompilerCapabilities(): Promise<CompilerCapabilitiesResponse> {
  try {
    const res = await fetch('/api/compilers');
    const data = (await res.json()) as CompilerCapabilitiesResponse;
    return data;
  } catch (err) {
    return {
      available: false,
      error: err instanceof Error ? err.message : 'Unable to reach YuzuCode backend API.',
      compilers: [
        { id: 'gcc', name: 'GCC (g++)', available: false, standards: ['c++11', 'c++14', 'c++17', 'c++20', 'c++23'] },
        { id: 'clang', name: 'Clang (clang++)', available: false, standards: ['c++11', 'c++14', 'c++17', 'c++20', 'c++23'] },
      ],
    };
  }
}

export async function compileAndRunRemote(
  params: {
    options: CompilerOptions;
    mainFile: string;
    files: Array<{ name: string; content: string }>;
    stdin: string;
  },
  signal?: AbortSignal
): Promise<CompileApiResponse> {
  const customFlags = params.options.customFlags
    .split(/\s+/)
    .map((f) => f.trim())
    .filter(Boolean);
  const includeFlags = params.options.includePaths
    .split(/[,\s]+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (p.startsWith('-I') ? p : `-I${p}`));

  const res = await fetch('/api/compile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      compiler: params.options.compiler,
      standard: params.options.standard,
      optimization: params.options.optimization,
      mainFile: params.mainFile,
      files: params.files,
      stdin: params.stdin,
      flags: [...customFlags, ...includeFlags],
      warnings: params.options.warnings,
      debugInfo: params.options.debugInfo,
      timeoutMs: params.options.timeoutMs,
      memoryLimitMb: params.options.memoryLimitMb,
    }),
  });

  const data = (await res.json()) as CompileApiResponse;
  return data;
}
