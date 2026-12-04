import { createTwoFilesPatch, diffLines } from 'diff';
import type { IJsonModel } from 'flexlayout-react';
import type { ComparisonMode, DiagnosticItem, ProjectNode } from '../types/ide';

export interface DiffRow {
  leftLine: number | null;
  rightLine: number | null;
  leftText: string;
  rightText: string;
  kind: 'same' | 'removed' | 'added' | 'modified';
}

export function normalizeForComparison(text: string, mode: ComparisonMode): string {
  const lf = text.replace(/\r\n/g, '\n');
  switch (mode) {
    case 'exact':
      return text;
    case 'ignore-line-endings':
      return lf;
    case 'ignore-trailing':
      return lf
        .split('\n')
        .map((line) => line.replace(/[ \t]+$/, ''))
        .join('\n')
        .replace(/\n+$/, '');
    case 'ignore-leading-trailing':
      return lf
        .split('\n')
        .map((line) => line.trim())
        .join('\n')
        .trim();
    case 'ignore-repeated-whitespace':
      return lf
        .trim()
        .replace(/[ \t\n]+/g, ' ');
    case 'float-tolerance':
      return lf.trim();
  }
}

export function compareOutputs(
  expected: string,
  actual: string,
  mode: ComparisonMode,
  floatTolerance = 1e-6
): boolean {
  if (mode === 'float-tolerance') {
    const expTokens = expected.trim().split(/\s+/).filter(Boolean);
    const actTokens = actual.trim().split(/\s+/).filter(Boolean);
    if (expTokens.length !== actTokens.length) return false;
    for (let i = 0; i < expTokens.length; i++) {
      const a = expTokens[i];
      const b = actTokens[i];
      if (a === b) continue;
      const numA = Number(a);
      const numB = Number(b);
      if (!Number.isNaN(numA) && !Number.isNaN(numB) && Number.isFinite(numA) && Number.isFinite(numB)) {
        const diff = Math.abs(numA - numB);
        const rel = diff / Math.max(1, Math.abs(numA), Math.abs(numB));
        if (diff > floatTolerance && rel > floatTolerance) {
          return false;
        }
      } else {
        return false;
      }
    }
    return true;
  }

  return normalizeForComparison(expected, mode) === normalizeForComparison(actual, mode);
}

export function computeUnifiedDiff(expected: string, actual: string, leftLabel = 'expected', rightLabel = 'actual'): string {
  return createTwoFilesPatch(leftLabel, rightLabel, expected.replace(/\r\n/g, '\n'), actual.replace(/\r\n/g, '\n'));
}

export function computeSideBySideDiff(expected: string, actual: string): DiffRow[] {
  const parts = diffLines(expected.replace(/\r\n/g, '\n'), actual.replace(/\r\n/g, '\n'));
  const rows: DiffRow[] = [];
  let leftLine = 1;
  let rightLine = 1;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const lines = part.value.replace(/\n$/, '').split('\n');
    if (part.value === '') continue;

    if (!part.added && !part.removed) {
      for (const line of lines) {
        rows.push({
          leftLine: leftLine++,
          rightLine: rightLine++,
          leftText: line,
          rightText: line,
          kind: 'same',
        });
      }
    } else if (part.removed && parts[i + 1]?.added) {
      const addedLines = parts[i + 1].value.replace(/\n$/, '').split('\n');
      const maxLen = Math.max(lines.length, addedLines.length);
      for (let j = 0; j < maxLen; j++) {
        const hasLeft = j < lines.length;
        const hasRight = j < addedLines.length;
        rows.push({
          leftLine: hasLeft ? leftLine++ : null,
          rightLine: hasRight ? rightLine++ : null,
          leftText: hasLeft ? lines[j] : '',
          rightText: hasRight ? addedLines[j] : '',
          kind: hasLeft && hasRight ? 'modified' : hasLeft ? 'removed' : 'added',
        });
      }
      i++;
    } else if (part.removed) {
      for (const line of lines) {
        rows.push({
          leftLine: leftLine++,
          rightLine: null,
          leftText: line,
          rightText: '',
          kind: 'removed',
        });
      }
    } else if (part.added) {
      for (const line of lines) {
        rows.push({
          leftLine: null,
          rightLine: rightLine++,
          leftText: '',
          rightText: line,
          kind: 'added',
        });
      }
    }
  }

  return rows;
}

export interface CppSymbol {
  name: string;
  kind: 'namespace' | 'class' | 'struct' | 'enum' | 'function' | 'macro';
  line: number;
  signature: string;
}

export function extractCppSymbols(code: string): CppSymbol[] {
  const symbols: CppSymbol[] = [];
  const lines = code.split(/\r?\n/);
  let inBlockComment = false;

  const controlKeywords = new Set(['if', 'for', 'while', 'switch', 'catch', 'else', 'return', 'sizeof', 'alignof']);

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (inBlockComment) {
      const endIdx = line.indexOf('*/');
      if (endIdx === -1) continue;
      line = line.slice(endIdx + 2);
      inBlockComment = false;
    }
    const startBlock = line.indexOf('/*');
    if (startBlock !== -1) {
      const endBlock = line.indexOf('*/', startBlock + 2);
      if (endBlock === -1) {
        line = line.slice(0, startBlock);
        inBlockComment = true;
      } else {
        line = line.slice(0, startBlock) + line.slice(endBlock + 2);
      }
    }
    const slashIdx = line.indexOf('//');
    if (slashIdx !== -1) line = line.slice(0, slashIdx);
    const trimmed = line.trim();
    if (!trimmed) continue;

    const macroMatch = /^#define\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(trimmed);
    if (macroMatch) {
      symbols.push({ name: macroMatch[1], kind: 'macro', line: i + 1, signature: trimmed });
      continue;
    }

    const nsMatch = /^namespace\s+([A-Za-z_][A-Za-z0-9_:]*)/.exec(trimmed);
    if (nsMatch) {
      symbols.push({ name: nsMatch[1], kind: 'namespace', line: i + 1, signature: trimmed });
      continue;
    }

    const typeMatch = /^(?:template\s*<[^>]*>\s*)?(class|struct|enum(?:\s+class)?)\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(trimmed);
    if (typeMatch && !trimmed.endsWith(';')) {
      const kindRaw = typeMatch[1].startsWith('enum') ? 'enum' : (typeMatch[1] as 'class' | 'struct');
      symbols.push({ name: typeMatch[2], kind: kindRaw, line: i + 1, signature: trimmed.replace(/\{.*$/, '').trim() });
      continue;
    }

    const fnMatch =
      /^(?:template\s*<[^>]*>\s*)?(?:inline|static|virtual|constexpr|explicit|const|unsigned|signed|long|short|void|bool|char|int|float|double|auto|std::[A-Za-z0-9_:<>]+|[A-Za-z_][A-Za-z0-9_:<>]*)\s+(?:[A-Za-z0-9_:<>*&\s]+?\s+)?([A-Za-z_~][A-Za-z0-9_:~]*)\s*\(([^;{}]*)\)\s*(?:const|noexcept|override|final|\s)*(?:\{|$)/.exec(
        trimmed
      );
    if (fnMatch && !controlKeywords.has(fnMatch[1]) && !trimmed.startsWith('return ')) {
      symbols.push({
        name: fnMatch[1],
        kind: 'function',
        line: i + 1,
        signature: `${fnMatch[1]}(${fnMatch[2].trim()})`,
      });
    }
  }

  return symbols;
}

export function parseDiagnostics(stderr: string, defaultFile: string): DiagnosticItem[] {
  if (!stderr) return [];
  const items: DiagnosticItem[] = [];
  const regex = /^([^:\n]+):(\d+):(\d+):\s*(fatal error|error|warning|note):\s*(.+)$/i;
  const lines = stderr.split(/\r?\n/);
  lines.forEach((line, idx) => {
    const match = regex.exec(line.trim());
    if (match) {
      const sev = match[4].toLowerCase();
      items.push({
        id: `diag-${idx}-${match[2]}-${match[3]}`,
        file: match[1].replace(/^\.\//, '') || defaultFile,
        line: Number(match[2]) || 1,
        column: Number(match[3]) || 1,
        severity: sev.includes('error') ? 'error' : sev === 'warning' ? 'warning' : 'note',
        message: match[5].trim(),
        raw: line,
      });
    }
  });
  return items;
}

export function validateLayoutModel(candidate: unknown): candidate is IJsonModel {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Record<string, unknown>;
  if (!obj.layout || typeof obj.layout !== 'object') return false;
  const layout = obj.layout as Record<string, unknown>;
  if (typeof layout.type !== 'string') return false;
  if (!Array.isArray(layout.children)) return false;
  return true;
}

export function expandSnippetBody(body: string): string {
  return body
    .replace(/\$\{\d+:([^}]*)\}/g, '$1')
    .replace(/\$\d+/g, '');
}

export function formatCppSourceSimple(source: string, tabSize = 2): string {
  const indentUnit = ' '.repeat(Math.max(1, Math.min(8, tabSize)));
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  let level = 0;
  const formatted: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      formatted.push('');
      continue;
    }
    if (trimmed.startsWith('}') || trimmed.startsWith('];')) {
      level = Math.max(0, level - 1);
    }
    const isPreprocessor = trimmed.startsWith('#');
    const isCaseOrLabel = /^(public|private|protected|case\s+.*|default):$/.test(trimmed);
    const effectiveLevel = isPreprocessor ? 0 : isCaseOrLabel ? Math.max(0, level - 1) : level;
    formatted.push(`${indentUnit.repeat(effectiveLevel)}${trimmed}`);
    if (trimmed.endsWith('{') && !trimmed.startsWith('//')) {
      level += 1;
    }
  }

  return formatted.join('\n');
}

export interface VirtualTerminalContext {
  projectName: string;
  nodes: ProjectNode[];
  cwd: string;
  onCreateFile: (path: string, content?: string) => void;
  onCreateFolder: (path: string) => void;
  onDeletePath: (path: string) => void;
}

export interface VirtualTerminalOutput {
  lines: string[];
  nextCwd: string;
  clear?: boolean;
  triggerRun?: boolean;
}

export function executeVirtualCommand(rawCmd: string, ctx: VirtualTerminalContext): VirtualTerminalOutput {
  const trimmed = rawCmd.trim();
  if (!trimmed) return { lines: [], nextCwd: ctx.cwd };

  const parts = trimmed.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
  const cmd = (parts[0] || '').toLowerCase();
  const args = parts.slice(1).map((a) => a.replace(/^["']|["']$/g, ''));

  const resolveRel = (target: string): string => {
    if (!target || target === '.') return ctx.cwd;
    if (target === '/') return '';
    if (target === '..') {
      const segs = ctx.cwd.split('/').filter(Boolean);
      segs.pop();
      return segs.join('/');
    }
    const joined = target.startsWith('/') ? target.slice(1) : ctx.cwd ? `${ctx.cwd}/${target}` : target;
    const out: string[] = [];
    for (const seg of joined.split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') out.pop();
      else out.push(seg);
    }
    return out.join('/');
  };

  switch (cmd) {
    case 'help':
      return {
        nextCwd: ctx.cwd,
        lines: [
          'Scoped Virtual Project Terminal commands:',
          '  ls [dir]        List workspace files and folders',
          '  cd <dir>        Change virtual working directory',
          '  pwd             Print current workspace path',
          '  cat <file>      Print file contents',
          '  touch <file>    Create an empty file in workspace',
          '  mkdir <dir>     Create a folder in workspace',
          '  rm <path>       Delete a file or empty folder',
          '  find <text>     Search filenames matching pattern',
          '  run             Compile and execute the project via isolated sandbox',
          '  clear           Clear terminal scrollback',
        ],
      };
    case 'clear':
      return { nextCwd: ctx.cwd, lines: [], clear: true };
    case 'pwd':
      return { nextCwd: ctx.cwd, lines: [`/${ctx.projectName}${ctx.cwd ? '/' + ctx.cwd : ''}`] };
    case 'ls': {
      const targetDir = resolveRel(args[0] || '.');
      const children = ctx.nodes
        .filter((n) => n.parentPath === targetDir)
        .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'folder' ? -1 : 1));
      if (children.length === 0) {
        return { nextCwd: ctx.cwd, lines: ['(empty directory)'] };
      }
      return {
        nextCwd: ctx.cwd,
        lines: children.map((c) => (c.type === 'folder' ? `${c.name}/` : c.name)),
      };
    }
    case 'cd': {
      const target = resolveRel(args[0] || '');
      if (target === '') return { nextCwd: '', lines: [] };
      const exists = ctx.nodes.some((n) => n.type === 'folder' && n.path === target);
      if (!exists) return { nextCwd: ctx.cwd, lines: [`cd: no such directory: ${args[0] || ''}`] };
      return { nextCwd: target, lines: [] };
    }
    case 'cat': {
      if (!args[0]) return { nextCwd: ctx.cwd, lines: ['cat: missing file operand'] };
      const target = resolveRel(args[0]);
      const file = ctx.nodes.find((n) => n.type === 'file' && n.path === target);
      if (!file) return { nextCwd: ctx.cwd, lines: [`cat: ${args[0]}: No such file`] };
      return { nextCwd: ctx.cwd, lines: file.content.split(/\r?\n/) };
    }
    case 'touch': {
      if (!args[0]) return { nextCwd: ctx.cwd, lines: ['touch: missing file operand'] };
      const target = resolveRel(args[0]);
      if (!ctx.nodes.some((n) => n.path === target)) {
        ctx.onCreateFile(target, '');
      }
      return { nextCwd: ctx.cwd, lines: [`Created ${target}`] };
    }
    case 'mkdir': {
      if (!args[0]) return { nextCwd: ctx.cwd, lines: ['mkdir: missing directory name'] };
      const target = resolveRel(args[0]);
      ctx.onCreateFolder(target);
      return { nextCwd: ctx.cwd, lines: [`Created directory ${target}/`] };
    }
    case 'rm': {
      if (!args[0]) return { nextCwd: ctx.cwd, lines: ['rm: missing operand'] };
      const target = resolveRel(args[0]);
      if (!ctx.nodes.some((n) => n.path === target)) {
        return { nextCwd: ctx.cwd, lines: [`rm: cannot remove '${args[0]}': No such file or directory`] };
      }
      ctx.onDeletePath(target);
      return { nextCwd: ctx.cwd, lines: [`Removed ${target}`] };
    }
    case 'find': {
      const query = (args[0] || '').toLowerCase();
      const matches = ctx.nodes
        .filter((n) => n.path.toLowerCase().includes(query))
        .map((n) => (n.type === 'folder' ? `${n.path}/` : n.path));
      return { nextCwd: ctx.cwd, lines: matches.length ? matches : ['(no matches)'] };
    }
    case 'run':
      return {
        nextCwd: ctx.cwd,
        lines: ['Triggering isolated sandbox compile & run...'],
        triggerRun: true,
      };
    case 'g++':
    case 'clang++':
      return {
        nextCwd: ctx.cwd,
        lines: [
          `Note: Browser virtual terminal cannot spawn local OS binaries. Use "run" (Ctrl+Enter) or the Compiler panel to compile via the isolated sandbox.`,
        ],
      };
    default:
      return {
        nextCwd: ctx.cwd,
        lines: [`${cmd}: command not supported in scoped virtual workspace terminal. Type "help" for commands.`],
      };
  }
}
