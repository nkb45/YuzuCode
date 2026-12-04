import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  File,
  FilePlus,
  Folder,
  FolderPlus,
  Info,
  Play,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { EN_STRINGS } from '../i18n/en';
import { exportProjectAsZip } from '../services/storage';
import { useIdeStore } from '../stores/useIdeStore';
import { executeVirtualCommand, extractCppSymbols } from '../utils/cppTools';
import type { CompilerKind, CppStandard, OptimizationLevel, ProjectNode } from '../types/ide';

export default function CorePanels({ panelId }: { panelId: string }) {
  switch (panelId) {
    case 'explorer':
      return <ExplorerPanel />;
    case 'search':
      return <SearchPanel />;
    case 'symbols':
      return <SymbolsPanel />;
    case 'outline':
      return <OutlinePanel />;
    case 'problems':
      return <ProblemsPanel />;
    case 'output':
      return <OutputPanel />;
    case 'terminal':
      return <TerminalPanel />;
    case 'compiler':
      return <CompilerPanel />;
    default:
      return null;
  }
}

function ExplorerPanel() {
  const {
    currentProject,
    nodes,
    editorGroups,
    activeGroupId,
    dirtyFiles,
    createFile,
    createFolder,
    renameNode,
    deleteNode,
    duplicateFile,
    moveNode,
    openFileInEditor,
    setMainFile,
    showToast,
  } = useIdeStore();

  const [filterText, setFilterText] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [creatingMode, setCreatingMode] = useState<'file' | 'folder' | null>(null);
  const [newItemName, setNewItemName] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const activeFile = editorGroups[activeGroupId]?.activeFile;

  const toggleFolder = (path: string) => {
    setExpanded((prev) => ({ ...prev, [path]: !(prev[path] ?? true) }));
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newItemName.trim();
    if (!clean) return;
    if (creatingMode === 'file') {
      const defaultContent = /\.(cpp|cc|cxx)$/i.test(clean)
        ? '#include <iostream>\n\nint main() {\n  return 0;\n}\n'
        : /\.(h|hpp)$/i.test(clean)
        ? '#pragma once\n'
        : '';
      await createFile(clean, defaultContent);
    } else if (creatingMode === 'folder') {
      await createFolder(clean);
    }
    setCreatingMode(null);
    setNewItemName('');
  };

  const handleExportZip = async () => {
    if (!currentProject) return;
    const blob = await exportProjectAsZip(currentProject, nodes);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentProject.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.zip`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported project ZIP.', 'success');
  };

  const filteredNodes = useMemo(() => {
    if (!filterText.trim()) return nodes;
    const q = filterText.toLowerCase();
    return nodes.filter((n) => n.path.toLowerCase().includes(q));
  }, [nodes, filterText]);

  const renderTree = (parentPath: string, depth: number) => {
    const children = filteredNodes
      .filter((n) => (filterText.trim() ? true : n.parentPath === parentPath))
      .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'folder' ? -1 : 1));

    if (filterText.trim() && depth > 0) return null;

    return children.map((node: ProjectNode) => {
      const isFolder = node.type === 'folder';
      const isOpen = expanded[node.path] ?? true;
      const isActive = node.path === activeFile;
      const isMain = currentProject?.mainFile === node.path;
      const isDirty = Boolean(dirtyFiles[node.path]);

      return (
        <div key={node.id}>
          <div
            draggable
            onDragStart={(e) => e.dataTransfer.setData('text/plain', node.path)}
            onDragOver={(e) => {
              if (isFolder) e.preventDefault();
            }}
            onDrop={(e) => {
              if (!isFolder) return;
              e.preventDefault();
              const src = e.dataTransfer.getData('text/plain');
              if (src) moveNode(src, node.path);
            }}
            style={{ paddingLeft: `${8 + depth * 14}px` }}
            className={`group pr-2 py-1 flex items-center justify-between gap-1 text-xs cursor-pointer ${
              isActive
                ? 'bg-[var(--yuzu-bg-elevated)] text-[var(--yuzu-text-primary)] font-medium'
                : 'text-[var(--yuzu-text-secondary)] hover:bg-[var(--yuzu-bg-elevated)] hover:text-[var(--yuzu-text-primary)]'
            }`}
          >
            {renamingPath === node.path ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await renameNode(node.path, renameValue);
                  setRenamingPath(null);
                }}
                className="flex-1 flex items-center gap-1"
              >
                <input
                  type="text"
                  autoFocus
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onBlur={() => setRenamingPath(null)}
                  className="w-full px-1.5 py-0.5 text-xs rounded border border-[var(--yuzu-accent)] bg-[var(--yuzu-bg-main)] text-[var(--yuzu-text-primary)]"
                />
              </form>
            ) : (
              <button
                type="button"
                onClick={() => (isFolder ? toggleFolder(node.path) : openFileInEditor(node.path))}
                className="flex-1 min-w-0 flex items-center gap-1.5 text-left"
              >
                {isFolder ? (
                  isOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  )
                ) : null}
                {isFolder ? (
                  <Folder className="w-3.5 h-3.5 text-[var(--yuzu-warning)] shrink-0" />
                ) : (
                  <File className="w-3.5 h-3.5 text-[var(--yuzu-accent)] shrink-0" />
                )}
                <span className="truncate">{filterText.trim() ? node.path : node.name}</span>
                {isDirty && <span className="text-[var(--yuzu-accent)]">•</span>}
                {isMain && (
                  <span className="text-[10px] text-[var(--yuzu-accent)] font-mono shrink-0" title="Main entrypoint">
                    [main]
                  </span>
                )}
              </button>
            )}

            <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
              {!isFolder && /\.(cpp|cc|cxx)$/i.test(node.name) && !isMain && (
                <button
                  type="button"
                  title="Set as Main Entrypoint"
                  aria-label={`Set ${node.name} as main entrypoint`}
                  onClick={() => setMainFile(node.path)}
                  className="p-0.5 rounded hover:bg-[var(--yuzu-bg-main)]"
                >
                  <Star className="w-3 h-3" />
                </button>
              )}
              {!isFolder && (
                <button
                  type="button"
                  title="Duplicate File"
                  aria-label={`Duplicate ${node.name}`}
                  onClick={() => duplicateFile(node.path)}
                  className="p-0.5 rounded hover:bg-[var(--yuzu-bg-main)]"
                >
                  <Copy className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                title="Rename"
                aria-label={`Rename ${node.name}`}
                onClick={() => {
                  setRenamingPath(node.path);
                  setRenameValue(node.name);
                }}
                className="p-0.5 rounded hover:bg-[var(--yuzu-bg-main)]"
              >
                <Edit3 className="w-3 h-3" />
              </button>
              <button
                type="button"
                title="Delete"
                aria-label={`Delete ${node.name}`}
                onClick={() => deleteNode(node.path)}
                className="p-0.5 rounded hover:bg-[var(--yuzu-bg-main)] hover:text-[var(--yuzu-error)]"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
          {isFolder && isOpen && !filterText.trim() && renderTree(node.path, depth + 1)}
        </div>
      );
    });
  };

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)]">
      <div className="px-2.5 py-2 border-b border-[var(--yuzu-border)] flex items-center justify-between gap-1 shrink-0">
        <span className="text-xs font-semibold truncate">{currentProject?.name || 'Files'}</span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title="New File"
            aria-label="New File"
            onClick={() => {
              setCreatingMode('file');
              setNewItemName('');
            }}
            className="p-1 rounded hover:bg-[var(--yuzu-bg-elevated)] text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)]"
          >
            <FilePlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="New Folder"
            aria-label="New Folder"
            onClick={() => {
              setCreatingMode('folder');
              setNewItemName('');
            }}
            className="p-1 rounded hover:bg-[var(--yuzu-bg-elevated)] text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)]"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Export Project ZIP"
            aria-label="Export Project ZIP"
            onClick={handleExportZip}
            className="p-1 rounded hover:bg-[var(--yuzu-bg-elevated)] text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)]"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="px-2 py-1.5 border-b border-[var(--yuzu-border)]">
        <input
          type="text"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          placeholder="Filter files..."
          aria-label="Filter project files"
          className="w-full px-2 py-1 text-xs rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] text-[var(--yuzu-text-primary)] focus:outline-none focus:border-[var(--yuzu-accent)]"
        />
      </div>

      {creatingMode && (
        <form onSubmit={handleCreateSubmit} className="px-2 py-1.5 border-b border-[var(--yuzu-border)] bg-[var(--yuzu-bg-secondary)] flex gap-1">
          <input
            type="text"
            autoFocus
            value={newItemName}
            onChange={(e) => setNewItemName(e.target.value)}
            placeholder={creatingMode === 'file' ? 'src/helper.hpp' : 'src'}
            className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-[var(--yuzu-accent)] bg-[var(--yuzu-bg-main)]"
          />
          <button type="submit" className="px-2 py-1 text-xs rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)]">
            Add
          </button>
          <button type="button" onClick={() => setCreatingMode(null)} aria-label="Cancel creation" className="p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </form>
      )}

      <div
        className="flex-1 overflow-y-auto py-1"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const src = e.dataTransfer.getData('text/plain');
          if (src) moveNode(src, '');
        }}
      >
        {renderTree('', 0)}
      </div>
    </div>
  );
}

function SearchPanel() {
  const { nodes, updateFileContent, saveFile, jumpToLocation, showToast } = useIdeStore();
  const [query, setQuery] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);

  const matches = useMemo(() => {
    if (!query) return [];
    const results: Array<{ filePath: string; line: number; preview: string }> = [];
    const needle = caseSensitive ? query : query.toLowerCase();
    for (const node of nodes) {
      if (node.type !== 'file') continue;
      const lines = node.content.split(/\r?\n/);
      lines.forEach((lineText, idx) => {
        const haystack = caseSensitive ? lineText : lineText.toLowerCase();
        if (haystack.includes(needle)) {
          results.push({ filePath: node.path, line: idx + 1, preview: lineText.trim() });
        }
      });
    }
    return results.slice(0, 200);
  }, [nodes, query, caseSensitive]);

  const handleReplaceAll = async () => {
    if (!query) return;
    let count = 0;
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, caseSensitive ? 'g' : 'gi');
    for (const node of nodes) {
      if (node.type !== 'file') continue;
      const occurrences = node.content.match(regex)?.length || 0;
      if (occurrences > 0) {
        count += occurrences;
        updateFileContent(node.path, node.content.replace(regex, replaceText));
        await saveFile(node.path, true);
      }
    }
    showToast(`Replaced ${count} occurrence(s) across project.`, 'success');
  };

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)]">
      <div className="p-2.5 border-b border-[var(--yuzu-border)] flex flex-col gap-2">
        <div className="flex items-center gap-1">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-2 top-2 text-[var(--yuzu-text-secondary)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search in project..."
              aria-label="Search in project"
              className="w-full pl-7 pr-2 py-1 text-xs rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
            />
          </div>
          <button
            type="button"
            onClick={() => setCaseSensitive(!caseSensitive)}
            title="Match Case"
            className={`px-2 py-1 text-xs font-mono rounded border ${
              caseSensitive
                ? 'border-[var(--yuzu-accent)] text-[var(--yuzu-accent)]'
                : 'border-[var(--yuzu-border)] text-[var(--yuzu-text-secondary)]'
            }`}
          >
            Aa
          </button>
        </div>

        <div className="flex items-center gap-1">
          <input
            type="text"
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder="Replace with..."
            aria-label="Replace text"
            className="flex-1 px-2 py-1 text-xs rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
          />
          <button
            type="button"
            onClick={handleReplaceAll}
            disabled={!query}
            className="px-2.5 py-1 text-xs rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-secondary)] hover:bg-[var(--yuzu-bg-elevated)] disabled:opacity-40"
          >
            Replace All
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[var(--yuzu-border)]">
        {!query ? (
          <div className="p-4 text-xs text-[var(--yuzu-text-secondary)]">Enter text to search across workspace files.</div>
        ) : matches.length === 0 ? (
          <div className="p-4 text-xs text-[var(--yuzu-text-secondary)]">No matches found.</div>
        ) : (
          matches.map((m, i) => (
            <button
              key={`${m.filePath}-${m.line}-${i}`}
              type="button"
              onClick={() => jumpToLocation(m.filePath, m.line)}
              className="w-full px-3 py-1.5 text-left hover:bg-[var(--yuzu-bg-elevated)] flex flex-col gap-0.5"
            >
              <span className="text-[11px] font-medium text-[var(--yuzu-text-primary)] tabular-nums">
                {m.filePath}:{m.line}
              </span>
              <span className="text-[11px] font-mono text-[var(--yuzu-text-secondary)] truncate">{m.preview}</span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

function SymbolsPanel() {
  const { nodes, jumpToLocation } = useIdeStore();
  const [filter, setFilter] = useState('');

  const allSymbols = useMemo(() => {
    const out: Array<{ filePath: string; name: string; kind: string; line: number }> = [];
    for (const node of nodes) {
      if (node.type !== 'file' || !/\.(cpp|cc|cxx|h|hpp|c)$/i.test(node.name)) continue;
      for (const sym of extractCppSymbols(node.content)) {
        out.push({ filePath: node.path, name: sym.name, kind: sym.kind, line: sym.line });
      }
    }
    return out.filter((s) => s.name.toLowerCase().includes(filter.toLowerCase()));
  }, [nodes, filter]);

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)]">
      <div className="p-2 border-b border-[var(--yuzu-border)]">
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter workspace symbols..."
          aria-label="Filter workspace symbols"
          className="w-full px-2 py-1 text-xs rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
        />
      </div>
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--yuzu-border)]">
        {allSymbols.length === 0 ? (
          <div className="p-4 text-xs text-[var(--yuzu-text-secondary)]">No C++ symbols found.</div>
        ) : (
          allSymbols.map((s, idx) => (
            <button
              key={`${s.filePath}-${s.line}-${idx}`}
              type="button"
              onClick={() => jumpToLocation(s.filePath, s.line)}
              className="w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 text-xs hover:bg-[var(--yuzu-bg-elevated)]"
            >
              <span className="font-mono text-[var(--yuzu-text-primary)] truncate">{s.name}</span>
              <span className="text-[11px] text-[var(--yuzu-text-secondary)] shrink-0 tabular-nums">
                {s.kind} · {s.filePath}:{s.line}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

function OutlinePanel() {
  const { nodes, editorGroups, activeGroupId, jumpToLocation } = useIdeStore();
  const activePath = editorGroups[activeGroupId]?.activeFile;
  const activeNode = nodes.find((n) => n.type === 'file' && n.path === activePath);

  const symbols = useMemo(() => {
    if (!activeNode) return [];
    return extractCppSymbols(activeNode.content);
  }, [activeNode?.content]);

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)]">
      <div className="px-3 py-2 border-b border-[var(--yuzu-border)] text-xs font-medium truncate">
        {activePath ? `Outline: ${activePath}` : 'Outline'}
      </div>
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--yuzu-border)]">
        {!activeNode ? (
          <div className="p-4 text-xs text-[var(--yuzu-text-secondary)]">Open a C++ file to inspect its outline.</div>
        ) : symbols.length === 0 ? (
          <div className="p-4 text-xs text-[var(--yuzu-text-secondary)]">No declarations detected in active file.</div>
        ) : (
          symbols.map((sym, i) => (
            <button
              key={`${sym.line}-${i}`}
              type="button"
              onClick={() => jumpToLocation(activeNode.path, sym.line)}
              className="w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 text-xs hover:bg-[var(--yuzu-bg-elevated)]"
            >
              <span className="font-mono truncate">{sym.signature}</span>
              <span className="text-[11px] text-[var(--yuzu-text-secondary)] shrink-0 tabular-nums">
                {sym.kind} · L{sym.line}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

function ProblemsPanel() {
  const { diagnostics, jumpToLocation, clearDiagnostics, runProgram } = useIdeStore();
  const [filter, setFilter] = useState<'all' | 'error' | 'warning'>('all');

  const filtered = diagnostics
    .filter((d) => (filter === 'all' ? true : d.severity === filter))
    .sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)]">
      <div className="px-3 py-1.5 border-b border-[var(--yuzu-border)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1">
          {(['all', 'error', 'warning'] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => setFilter(kind)}
              className={`px-2 py-0.5 text-xs rounded capitalize ${
                filter === kind
                  ? 'bg-[var(--yuzu-bg-elevated)] text-[var(--yuzu-text-primary)] font-medium'
                  : 'text-[var(--yuzu-text-secondary)]'
              }`}
            >
              {kind}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => runProgram(true)}
            className="px-2 py-0.5 text-xs rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
          >
            Rebuild
          </button>
          <button
            type="button"
            onClick={clearDiagnostics}
            className="px-2 py-0.5 text-xs rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[var(--yuzu-border)]">
        {filtered.length === 0 ? (
          <div className="p-4 text-xs text-[var(--yuzu-text-secondary)]">
            No compiler diagnostics reported. Run Build or Compile &amp; Run to check your code.
          </div>
        ) : (
          filtered.map((diag) => (
            <button
              key={diag.id}
              type="button"
              onClick={() => jumpToLocation(diag.file, diag.line, diag.column)}
              className="w-full px-3 py-2 text-left flex items-start gap-2 text-xs hover:bg-[var(--yuzu-bg-elevated)]"
            >
              {diag.severity === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5 text-[var(--yuzu-error)] mt-0.5 shrink-0" />
              ) : diag.severity === 'warning' ? (
                <AlertTriangle className="w-3.5 h-3.5 text-[var(--yuzu-warning)] mt-0.5 shrink-0" />
              ) : (
                <Info className="w-3.5 h-3.5 text-[var(--yuzu-text-secondary)] mt-0.5 shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-[var(--yuzu-text-primary)]">{diag.message}</div>
                <div className="text-[11px] font-mono text-[var(--yuzu-text-secondary)] tabular-nums">
                  {diag.file}:{diag.line}:{diag.column}
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

function OutputPanel() {
  const { stdinInput, setStdinInput, lastExecution, isRunning, runProgram, clearExecutionOutput } = useIdeStore();

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] overflow-hidden">
      <div className="px-3 py-1.5 border-b border-[var(--yuzu-border)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold">Execution Output</span>
          {lastExecution && lastExecution.ok && (
            <span className="text-[11px] font-mono text-[var(--yuzu-text-secondary)] tabular-nums">
              {lastExecution.compilerUsed} · Exit {lastExecution.compileCode !== 0 ? lastExecution.compileCode : lastExecution.runCode ?? 0} ·{' '}
              {lastExecution.executionTimeMs} ms
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => runProgram(false)}
            className="flex items-center gap-1 px-2.5 py-0.5 text-xs rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] disabled:opacity-50"
          >
            <Play className="w-3 h-3" />
            <span>{isRunning ? 'Running...' : 'Run'}</span>
          </button>
          <button
            type="button"
            onClick={clearExecutionOutput}
            className="px-2 py-0.5 text-xs rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 md:grid-cols-3 min-h-0 divide-y md:divide-y-0 md:divide-x divide-[var(--yuzu-border)]">
        {/* Stdin */}
        <div className="flex flex-col min-h-0">
          <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--yuzu-text-secondary)] border-b border-[var(--yuzu-border)] bg-[var(--yuzu-bg-secondary)]">
            Standard Input (stdin)
          </div>
          <textarea
            value={stdinInput}
            onChange={(e) => setStdinInput(e.target.value)}
            placeholder="Enter program stdin here..."
            aria-label="Standard Input"
            className="flex-1 w-full p-2.5 bg-[var(--yuzu-bg-main)] text-xs font-mono resize-none focus:outline-none"
          />
        </div>

        {/* Stdout + Compiler Errors */}
        <div className="md:col-span-2 flex flex-col min-h-0 overflow-y-auto p-3 gap-3 font-mono text-xs">
          {isRunning && <div className="text-[var(--yuzu-text-secondary)]">Compiling and running in isolated sandbox...</div>}

          {!isRunning && !lastExecution && (
            <div className="text-[var(--yuzu-text-secondary)] font-sans">
              Press Run (Ctrl+Enter) to compile and execute the active C++ project inside the isolated compiler sandbox.
            </div>
          )}

          {lastExecution && !lastExecution.ok && (
            <div className="p-3 rounded border border-[var(--yuzu-error)] bg-[var(--yuzu-bg-main)] font-sans flex flex-col gap-1">
              <div className="font-semibold text-[var(--yuzu-error)]">{EN_STRINGS.compiler.unavailableTitle}</div>
              <div className="text-xs text-[var(--yuzu-text-primary)]">{lastExecution.errorMessage}</div>
              <div className="text-[11px] text-[var(--yuzu-text-secondary)]">{EN_STRINGS.compiler.unavailableHint}</div>
            </div>
          )}

          {lastExecution && lastExecution.ok && (
            <>
              {lastExecution.compileStderr && (
                <div>
                  <div className="text-[11px] font-sans font-semibold text-[var(--yuzu-warning)] mb-1">Compiler Output</div>
                  <pre className="whitespace-pre-wrap text-[var(--yuzu-error)] bg-[var(--yuzu-bg-main)] p-2 rounded border border-[var(--yuzu-border)]">
                    {lastExecution.compileStderr}
                  </pre>
                </div>
              )}

              <div>
                <div className="text-[11px] font-sans font-semibold text-[var(--yuzu-text-secondary)] mb-1">Standard Output (stdout)</div>
                <pre className="whitespace-pre-wrap text-[var(--yuzu-text-primary)] bg-[var(--yuzu-bg-main)] p-2 rounded border border-[var(--yuzu-border)] min-h-[48px]">
                  {lastExecution.stdout || '(empty)'}
                </pre>
              </div>

              {(lastExecution.stderr || lastExecution.timedOut) && (
                <div>
                  <div className="text-[11px] font-sans font-semibold text-[var(--yuzu-error)] mb-1">
                    Standard Error (stderr){lastExecution.timedOut ? ' — Time Limit Exceeded' : ''}
                  </div>
                  <pre className="whitespace-pre-wrap text-[var(--yuzu-error)] bg-[var(--yuzu-bg-main)] p-2 rounded border border-[var(--yuzu-border)]">
                    {lastExecution.stderr || 'Process terminated due to timeout.'}
                  </pre>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function TerminalPanel() {
  const { currentProject, nodes, createFile, createFolder, deleteNode, runProgram } = useIdeStore();
  const [sessions, setSessions] = useState<Array<{ id: string; title: string; cwd: string; lines: string[]; history: string[] }>>([
    {
      id: 'term-1',
      title: 'Workspace 1',
      cwd: '',
      lines: [EN_STRINGS.terminal.scopedNotice],
      history: [],
    },
  ]);
  const [activeId, setActiveId] = useState('term-1');
  const [input, setInput] = useState('');
  const [histCursor, setHistCursor] = useState(-1);

  const activeSession = sessions.find((s) => s.id === activeId) || sessions[0];

  const handleRunCmd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    const cmdText = input;
    const res = executeVirtualCommand(cmdText, {
      projectName: currentProject?.name || 'workspace',
      nodes,
      cwd: activeSession.cwd,
      onCreateFile: (path, content) => createFile(path, content),
      onCreateFolder: (path) => createFolder(path),
      onDeletePath: (path) => deleteNode(path),
    });

    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== activeSession.id) return s;
        const prompt = `${currentProject?.name || 'yuzu'}:${s.cwd || '/'}$ ${cmdText}`;
        return {
          ...s,
          cwd: res.nextCwd,
          lines: res.clear ? [] : [...s.lines, prompt, ...res.lines],
          history: [cmdText, ...s.history].slice(0, 50),
        };
      })
    );
    setInput('');
    setHistCursor(-1);
    if (res.triggerRun) {
      runProgram(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-main)] font-mono text-xs">
      <div className="px-2 py-1 border-b border-[var(--yuzu-border)] bg-[var(--yuzu-bg-secondary)] flex items-center justify-between gap-2 font-sans shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto">
          {sessions.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveId(s.id)}
              className={`px-2 py-0.5 text-xs rounded ${
                s.id === activeSession.id
                  ? 'bg-[var(--yuzu-bg-panel)] text-[var(--yuzu-text-primary)] font-medium'
                  : 'text-[var(--yuzu-text-secondary)]'
              }`}
            >
              {s.title}
            </button>
          ))}
          <button
            type="button"
            title="New Terminal Tab"
            aria-label="New Terminal Tab"
            onClick={() => {
              const id = `term-${Date.now()}`;
              setSessions((p) => [
                ...p,
                { id, title: `Workspace ${p.length + 1}`, cwd: '', lines: [EN_STRINGS.terminal.scopedNotice], history: [] },
              ]);
              setActiveId(id);
            }}
            className="p-1 rounded hover:bg-[var(--yuzu-bg-elevated)]"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>
        <button
          type="button"
          onClick={() =>
            setSessions((p) => p.map((s) => (s.id === activeSession.id ? { ...s, lines: [] } : s)))
          }
          className="px-2 py-0.5 text-[11px] rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
        >
          Clear
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
        {activeSession.lines.map((line, idx) => (
          <div key={idx} className="whitespace-pre-wrap text-[var(--yuzu-text-primary)]">
            {line}
          </div>
        ))}
      </div>

      <form onSubmit={handleRunCmd} className="px-2.5 py-1.5 border-t border-[var(--yuzu-border)] flex items-center gap-2 bg-[var(--yuzu-bg-secondary)]">
        <span className="text-[var(--yuzu-accent)] shrink-0">
          {currentProject?.name || 'yuzu'}:{activeSession.cwd || '/'}$
        </span>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' && activeSession.history.length > 0) {
              e.preventDefault();
              const next = Math.min(activeSession.history.length - 1, histCursor + 1);
              setHistCursor(next);
              setInput(activeSession.history[next]);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              const next = histCursor - 1;
              setHistCursor(next);
              setInput(next >= 0 ? activeSession.history[next] : '');
            }
          }}
          placeholder="Type 'help', 'ls', 'cat main.cpp', or 'run'..."
          aria-label="Virtual terminal input"
          className="flex-1 bg-transparent text-[var(--yuzu-text-primary)] focus:outline-none"
        />
      </form>
    </div>
  );
}

function CompilerPanel() {
  const {
    currentProject,
    nodes,
    compilerOptions,
    compilerCapabilities,
    updateCompilerOptions,
    setMainFile,
    refreshCompilerCapabilities,
    runProgram,
  } = useIdeStore();

  const cppFiles = nodes.filter((n) => n.type === 'file' && /\.(cpp|cc|cxx|c)$/i.test(n.path));

  return (
    <div className="h-full overflow-y-auto p-3.5 bg-[var(--yuzu-bg-panel)] flex flex-col gap-4 text-xs">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--yuzu-border)]">
        <div>
          <div className="font-semibold text-[var(--yuzu-text-primary)]">Compiler Adapter Configuration</div>
          <div className="text-[11px] text-[var(--yuzu-text-secondary)]">
            {compilerCapabilities?.available
              ? `Connected (${compilerCapabilities.adapter || 'sandbox'})`
              : compilerCapabilities?.error || 'Checking compiler sandbox availability...'}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={refreshCompilerCapabilities}
            className="flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Check</span>
          </button>
          <button
            type="button"
            onClick={() => runProgram(true)}
            className="px-3 py-1 rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] font-medium"
          >
            Build Project
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[var(--yuzu-text-secondary)]">Compiler</span>
          <select
            value={compilerOptions.compiler}
            onChange={(e) => updateCompilerOptions({ compiler: e.target.value as CompilerKind })}
            className="px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
          >
            <option value="gcc">GCC (g++)</option>
            <option value="clang">Clang (clang++)</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[var(--yuzu-text-secondary)]">C++ Standard</span>
          <select
            value={compilerOptions.standard}
            onChange={(e) => updateCompilerOptions({ standard: e.target.value as CppStandard })}
            className="px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
          >
            <option value="c++11">C++11</option>
            <option value="c++14">C++14</option>
            <option value="c++17">C++17</option>
            <option value="c++20">C++20</option>
            <option value="c++23">C++23</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[var(--yuzu-text-secondary)]">Optimization Level</span>
          <select
            value={compilerOptions.optimization}
            onChange={(e) => updateCompilerOptions({ optimization: e.target.value as OptimizationLevel })}
            className="px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
          >
            <option value="O0">-O0 (No optimization)</option>
            <option value="O1">-O1</option>
            <option value="O2">-O2 (Recommended)</option>
            <option value="O3">-O3 (Aggressive)</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[var(--yuzu-text-secondary)]">Main Entrypoint File</span>
          <select
            value={currentProject?.mainFile || ''}
            onChange={(e) => setMainFile(e.target.value)}
            className="px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
          >
            {cppFiles.map((f) => (
              <option key={f.id} value={f.path}>
                {f.path}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[var(--yuzu-text-secondary)]">Execution Timeout (ms)</span>
          <input
            type="number"
            min={500}
            max={10000}
            step={500}
            value={compilerOptions.timeoutMs}
            onChange={(e) => updateCompilerOptions({ timeoutMs: Number(e.target.value) || 3000 })}
            className="px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] tabular-nums"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[var(--yuzu-text-secondary)]">Memory Limit (MB)</span>
          <input
            type="number"
            min={32}
            max={512}
            step={32}
            value={compilerOptions.memoryLimitMb}
            onChange={(e) => updateCompilerOptions({ memoryLimitMb: Number(e.target.value) || 256 })}
            className="px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] tabular-nums"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[var(--yuzu-text-secondary)]">Custom Compiler Flags</span>
          <input
            type="text"
            value={compilerOptions.customFlags}
            onChange={(e) => updateCompilerOptions({ customFlags: e.target.value })}
            placeholder="-DLOCAL -Wshadow"
            className="px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] font-mono"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[var(--yuzu-text-secondary)]">Include Paths</span>
          <input
            type="text"
            value={compilerOptions.includePaths}
            onChange={(e) => updateCompilerOptions({ includePaths: e.target.value })}
            placeholder="include, src"
            className="px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] font-mono"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-5">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={compilerOptions.warnings}
            onChange={(e) => updateCompilerOptions({ warnings: e.target.checked })}
          />
          <span>Enable -Wall -Wextra warnings</span>
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={compilerOptions.debugInfo}
            onChange={(e) => updateCompilerOptions({ debugInfo: e.target.checked })}
          />
          <span>Emit debug symbols (-g)</span>
        </label>
      </div>
    </div>
  );
}
