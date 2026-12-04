import React, { useMemo, useState } from 'react';
import { marked } from 'marked';
import {
  Check,
  Copy,
  Download,
  FilePlus,
  GitCompare,
  Play,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import {
  compareOutputs,
  computeSideBySideDiff,
  computeUnifiedDiff,
  expandSnippetBody,
} from '../utils/cppTools';
import type { ComparisonMode, NoteItem, SnippetItem, TemplateItem } from '../types/ide';

export default function ProductivityPanels({ panelId }: { panelId: string }) {
  switch (panelId) {
    case 'snippets':
      return <SnippetsPanel />;
    case 'templates':
      return <TemplatesPanel />;
    case 'test-cases':
      return <TestCasesPanel />;
    case 'test-runner':
      return <TestRunnerPanel />;
    case 'diff-viewer':
      return <DiffViewerPanel />;
    case 'history':
      return <HistoryPanel />;
    case 'notes':
      return <NotesPanel />;
    case 'markdown':
      return <MarkdownPanel />;
    case 'json':
      return <JsonPanel />;
    case 'scratchpad':
      return <ScratchpadPanel />;
    default:
      return null;
  }
}

function SnippetsPanel() {
  const { snippets, saveSnippet, deleteSnippet, importSnippets, insertSnippetText, showToast } = useIdeStore();
  const [query, setQuery] = useState('');
  const [onlyFav, setOnlyFav] = useState(false);
  const [editing, setEditing] = useState<SnippetItem | null>(null);

  const filtered = snippets.filter((s) => {
    if (onlyFav && !s.favorite) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      s.title.toLowerCase().includes(q) ||
      s.prefix.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q) ||
      s.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(snippets, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'yuzucode-snippets.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs">
      <div className="p-2 border-b border-[var(--yuzu-border)] flex items-center gap-1.5">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search snippets or prefixes..."
          aria-label="Search snippets"
          className="flex-1 min-w-0 px-2 py-1 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
        />
        <button
          type="button"
          onClick={() => setOnlyFav(!onlyFav)}
          title="Filter Favorites"
          aria-label="Filter Favorites"
          className={`p-1.5 rounded border ${onlyFav ? 'border-[var(--yuzu-accent)] text-[var(--yuzu-accent)]' : 'border-[var(--yuzu-border)]'}`}
        >
          <Star className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="New Snippet"
          aria-label="New Snippet"
          onClick={() =>
            setEditing({
              id: `snip-${Date.now()}`,
              prefix: 'mysnip',
              title: 'New Snippet',
              category: 'Custom',
              tags: [],
              favorite: false,
              folder: 'Custom',
              description: '',
              body: '// snippet code\n',
              updatedAt: Date.now(),
            })
          }
          className="p-1.5 rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)]"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={handleExport} title="Export Snippets JSON" aria-label="Export Snippets" className="p-1.5 rounded border border-[var(--yuzu-border)]">
          <Download className="w-3.5 h-3.5" />
        </button>
        <label className="p-1.5 rounded border border-[var(--yuzu-border)] cursor-pointer" title="Import Snippets JSON">
          <Upload className="w-3.5 h-3.5" />
          <input
            type="file"
            accept=".json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const parsed = JSON.parse(await f.text()) as SnippetItem[];
                if (Array.isArray(parsed)) {
                  await importSnippets(parsed);
                  showToast(`Imported ${parsed.length} snippet(s).`, 'success');
                }
              } catch {
                showToast('Invalid snippets JSON file.', 'error');
              }
              e.target.value = '';
            }}
          />
        </label>
      </div>

      {editing ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await saveSnippet({ ...editing, updatedAt: Date.now() });
            setEditing(null);
            showToast('Snippet saved.', 'success');
          }}
          className="p-3 flex-1 overflow-y-auto flex flex-col gap-2"
        >
          <input
            type="text"
            required
            value={editing.title}
            onChange={(e) => setEditing({ ...editing, title: e.target.value })}
            placeholder="Snippet title"
            className="px-2 py-1 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={editing.prefix}
              onChange={(e) => setEditing({ ...editing, prefix: e.target.value })}
              placeholder="Trigger prefix (e.g. seg)"
              className="px-2 py-1 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] font-mono"
            />
            <input
              type="text"
              value={editing.category}
              onChange={(e) => setEditing({ ...editing, category: e.target.value })}
              placeholder="Category"
              className="px-2 py-1 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
            />
          </div>
          <input
            type="text"
            value={editing.tags.join(', ')}
            onChange={(e) => setEditing({ ...editing, tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })}
            placeholder="Tags (comma-separated)"
            className="px-2 py-1 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
          />
          <textarea
            value={editing.body}
            onChange={(e) => setEditing({ ...editing, body: e.target.value })}
            rows={8}
            className="flex-1 p-2 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] font-mono resize-none"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-3 py-1 rounded border border-[var(--yuzu-border)]">
              Cancel
            </button>
            <button type="submit" className="px-3 py-1 rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] font-medium">
              Save Snippet
            </button>
          </div>
        </form>
      ) : (
        <div className="flex-1 overflow-y-auto divide-y divide-[var(--yuzu-border)]">
          {filtered.map((s) => (
            <div key={s.id} className="p-2.5 flex flex-col gap-1.5 hover:bg-[var(--yuzu-bg-elevated)]">
              <div className="flex items-center justify-between gap-2">
                <div className="font-medium text-[var(--yuzu-text-primary)] truncate min-w-0">{s.title}</div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Toggle favorite ${s.title}`}
                    onClick={() => saveSnippet({ ...s, favorite: !s.favorite })}
                    className={`p-1 rounded ${s.favorite ? 'text-[var(--yuzu-warning)]' : 'text-[var(--yuzu-text-secondary)]'}`}
                  >
                    <Star className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(s)}
                    className="px-1.5 py-0.5 rounded border border-[var(--yuzu-border)]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${s.title}`}
                    onClick={() => deleteSnippet(s.id)}
                    className="p-1 rounded text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-error)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] text-[var(--yuzu-text-secondary)] truncate flex items-center gap-1.5 min-w-0">
                  <span className="font-mono text-[var(--yuzu-accent)] shrink-0">{s.prefix}</span>
                  <span>·</span>
                  <span className="truncate">{s.category}</span>
                </div>
                <button
                  type="button"
                  onClick={() => insertSnippetText(expandSnippetBody(s.body))}
                  className="px-2 py-0.5 rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] font-medium shrink-0"
                >
                  Insert
                </button>
              </div>
              <pre className="p-2 rounded bg-[var(--yuzu-bg-main)] border border-[var(--yuzu-border)] font-mono text-[11px] max-h-24 overflow-hidden">
                {s.body}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TemplatesPanel() {
  const { templates, saveTemplate, deleteTemplate, createFileFromTemplate, showToast } = useIdeStore();
  const [selectedId, setSelectedId] = useState<string>(templates[0]?.id || '');
  const [targetName, setTargetName] = useState('');
  const [editing, setEditing] = useState<TemplateItem | null>(null);

  const selected = templates.find((t) => t.id === selectedId) || templates[0];

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs">
      <div className="p-2 border-b border-[var(--yuzu-border)] flex items-center justify-between gap-2">
        <span className="font-semibold">File Templates</span>
        <button
          type="button"
          onClick={() =>
            setEditing({
              id: `tpl-${Date.now()}`,
              name: 'Custom C++ Template',
              category: 'Custom',
              description: 'Reusable starter template',
              defaultFilename: 'solution.cpp',
              content: '#include <iostream>\n\nint main() {\n  return 0;\n}\n',
              updatedAt: Date.now(),
            })
          }
          className="flex items-center gap-1 px-2 py-1 rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] font-medium"
        >
          <Plus className="w-3 h-3" />
          <span>New</span>
        </button>
      </div>

      {editing ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await saveTemplate({ ...editing, updatedAt: Date.now() });
            setSelectedId(editing.id);
            setEditing(null);
            showToast('Template saved.', 'success');
          }}
          className="p-3 flex-1 overflow-y-auto flex flex-col gap-2"
        >
          <input
            type="text"
            required
            value={editing.name}
            onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            placeholder="Template name"
            className="px-2 py-1 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
          />
          <input
            type="text"
            required
            value={editing.defaultFilename}
            onChange={(e) => setEditing({ ...editing, defaultFilename: e.target.value })}
            placeholder="Default filename (e.g. main.cpp)"
            className="px-2 py-1 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] font-mono"
          />
          <textarea
            value={editing.content}
            onChange={(e) => setEditing({ ...editing, content: e.target.value })}
            rows={10}
            className="flex-1 p-2 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] font-mono resize-none"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-3 py-1 rounded border border-[var(--yuzu-border)]">
              Cancel
            </button>
            <button type="submit" className="px-3 py-1 rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)]">
              Save
            </button>
          </div>
        </form>
      ) : (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="max-h-40 overflow-y-auto divide-y divide-[var(--yuzu-border)] border-b border-[var(--yuzu-border)]">
            {templates.map((t) => (
              <div
                key={t.id}
                className={`px-3 py-2 flex items-center justify-between gap-2 cursor-pointer ${
                  selected?.id === t.id ? 'bg-[var(--yuzu-bg-elevated)]' : 'hover:bg-[var(--yuzu-bg-elevated)]'
                }`}
              >
                <button type="button" onClick={() => setSelectedId(t.id)} className="flex-1 text-left min-w-0">
                  <div className="font-medium truncate">{t.name}</div>
                  <div className="text-[11px] text-[var(--yuzu-text-secondary)] truncate">
                    {t.category} · {t.defaultFilename}
                  </div>
                </button>
                <button type="button" onClick={() => setEditing(t)} className="px-1.5 py-0.5 rounded border border-[var(--yuzu-border)]">
                  Edit
                </button>
                <button
                  type="button"
                  aria-label={`Delete template ${t.name}`}
                  onClick={() => deleteTemplate(t.id)}
                  className="p-1 text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-error)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          {selected && (
            <div className="flex-1 p-2.5 flex flex-col gap-2 min-h-0">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={targetName}
                  onChange={(e) => setTargetName(e.target.value)}
                  placeholder={`Target filename (${selected.defaultFilename})`}
                  className="flex-1 px-2 py-1 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] font-mono"
                />
                <button
                  type="button"
                  onClick={() => createFileFromTemplate(selected.id, targetName.trim() || selected.defaultFilename)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] font-medium whitespace-nowrap"
                >
                  <FilePlus className="w-3.5 h-3.5" />
                  <span>Create File</span>
                </button>
              </div>
              <pre className="flex-1 overflow-auto p-2 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] font-mono text-[11px]">
                {selected.content}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TestCasesPanel() {
  const {
    testCases,
    runningTests,
    createTestCase,
    updateTestCase,
    deleteTestCase,
    duplicateTestCase,
    runTestCase,
    runAllEnabledTests,
  } = useIdeStore();
  const [selectedId, setSelectedId] = useState<string>(testCases[0]?.id || '');

  const activeCase = testCases.find((t) => t.id === selectedId) || testCases[0];

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs">
      <div className="px-2.5 py-2 border-b border-[var(--yuzu-border)] flex items-center justify-between gap-2">
        <span className="font-semibold">Test Cases ({testCases.length})</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              createTestCase({
                name: `Case ${testCases.length + 1}`,
                group: 'Default',
                input: '',
                expectedOutput: '',
                enabled: true,
              })
            }
            className="flex items-center gap-1 px-2 py-1 rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
          >
            <Plus className="w-3 h-3" />
            <span>Add</span>
          </button>
          <button
            type="button"
            disabled={runningTests}
            onClick={runAllEnabledTests}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] font-medium disabled:opacity-50"
          >
            <Play className="w-3 h-3" />
            <span>Run All</span>
          </button>
        </div>
      </div>

      <div className="max-h-40 overflow-y-auto divide-y divide-[var(--yuzu-border)] border-b border-[var(--yuzu-border)]">
        {testCases.length === 0 ? (
          <div className="p-3 text-[var(--yuzu-text-secondary)]">No test cases yet. Click Add to create one.</div>
        ) : (
          testCases.map((tc) => (
            <div
              key={tc.id}
              className={`px-2.5 py-1.5 flex items-center justify-between gap-2 ${
                activeCase?.id === tc.id ? 'bg-[var(--yuzu-bg-elevated)]' : 'hover:bg-[var(--yuzu-bg-elevated)]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <input
                  type="checkbox"
                  checked={tc.enabled}
                  aria-label={`Enable ${tc.name}`}
                  onChange={(e) => updateTestCase(tc.id, { enabled: e.target.checked })}
                />
                <button
                  type="button"
                  onClick={() => setSelectedId(tc.id)}
                  className="flex-1 text-left truncate font-medium"
                >
                  {tc.name}
                </button>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {tc.lastVerdict && (
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      tc.lastVerdict === 'AC'
                        ? 'text-[var(--yuzu-success)]'
                        : tc.lastVerdict === 'WA' || tc.lastVerdict === 'CE'
                        ? 'text-[var(--yuzu-error)]'
                        : 'text-[var(--yuzu-warning)]'
                    }`}
                  >
                    {tc.lastVerdict}
                  </span>
                )}
                <button
                  type="button"
                  title="Run this test case"
                  aria-label={`Run ${tc.name}`}
                  onClick={() => runTestCase(tc.id)}
                  className="p-1 rounded hover:bg-[var(--yuzu-bg-main)]"
                >
                  <Play className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  title="Duplicate test case"
                  aria-label={`Duplicate ${tc.name}`}
                  onClick={() => duplicateTestCase(tc.id)}
                  className="p-1 rounded hover:bg-[var(--yuzu-bg-main)]"
                >
                  <Copy className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  title="Delete test case"
                  aria-label={`Delete ${tc.name}`}
                  onClick={() => deleteTestCase(tc.id)}
                  className="p-1 rounded hover:bg-[var(--yuzu-bg-main)] hover:text-[var(--yuzu-error)]"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {activeCase && (
        <div className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={activeCase.name}
              onChange={(e) => updateTestCase(activeCase.id, { name: e.target.value })}
              aria-label="Test case name"
              className="px-2 py-1 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
            />
            <input
              type="text"
              value={activeCase.group}
              onChange={(e) => updateTestCase(activeCase.id, { group: e.target.value })}
              aria-label="Test case group"
              placeholder="Group"
              className="px-2 py-1 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
            />
          </div>

          <label className="flex flex-col gap-1 flex-1">
            <span className="text-[11px] text-[var(--yuzu-text-secondary)]">Input (stdin)</span>
            <textarea
              value={activeCase.input}
              onChange={(e) => updateTestCase(activeCase.id, { input: e.target.value })}
              rows={3}
              className="p-2 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] font-mono resize-y"
            />
          </label>

          <label className="flex flex-col gap-1 flex-1">
            <span className="text-[11px] text-[var(--yuzu-text-secondary)]">Expected Output (stdout)</span>
            <textarea
              value={activeCase.expectedOutput}
              onChange={(e) => updateTestCase(activeCase.id, { expectedOutput: e.target.value })}
              rows={3}
              className="p-2 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] font-mono resize-y"
            />
          </label>
        </div>
      )}
    </div>
  );
}

function TestRunnerPanel() {
  const { testCases, runningTests, runAllEnabledTests, runTestCase, setSelectedDiffPair, openOrFocusPanel } =
    useIdeStore();

  const acCount = testCases.filter((t) => t.lastVerdict === 'AC').length;
  const enabledCount = testCases.filter((t) => t.enabled).length;

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs">
      <div className="px-3 py-1.5 border-b border-[var(--yuzu-border)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 tabular-nums">
          <span className="font-semibold">Test Runner</span>
          <span className="text-[var(--yuzu-text-secondary)]">
            {acCount}/{enabledCount} Passed
          </span>
        </div>
        <button
          type="button"
          disabled={runningTests}
          onClick={runAllEnabledTests}
          className="flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] font-medium disabled:opacity-50"
        >
          <Play className="w-3 h-3" />
          <span>{runningTests ? 'Running Suite...' : 'Run Enabled Tests'}</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[var(--yuzu-border)]">
        {testCases.map((tc) => (
          <div key={tc.id} className="p-2.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-medium truncate">{tc.name}</span>
                <span className="text-[11px] text-[var(--yuzu-text-secondary)]">({tc.group})</span>
                {!tc.enabled && <span className="text-[11px] text-[var(--yuzu-text-secondary)]">[Disabled]</span>}
              </div>
              <div className="flex items-center gap-2 shrink-0 tabular-nums">
                {tc.lastTimeMs !== undefined && (
                  <span className="text-[11px] font-mono text-[var(--yuzu-text-secondary)]">{tc.lastTimeMs} ms</span>
                )}
                <span
                  className={`font-mono font-semibold ${
                    tc.lastVerdict === 'AC'
                      ? 'text-[var(--yuzu-success)]'
                      : tc.lastVerdict === 'WA' || tc.lastVerdict === 'CE'
                      ? 'text-[var(--yuzu-error)]'
                      : 'text-[var(--yuzu-warning)]'
                  }`}
                >
                  {tc.lastVerdict || 'PENDING'}
                </span>
                <button
                  type="button"
                  onClick={() => runTestCase(tc.id)}
                  className="px-2 py-0.5 rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
                >
                  Run
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDiffPair({
                      title: tc.name,
                      expected: tc.expectedOutput,
                      actual: tc.lastActualOutput || '',
                    });
                    openOrFocusPanel('diff-viewer', 'Diff Viewer');
                  }}
                  className="flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
                >
                  <GitCompare className="w-3 h-3" />
                  <span>Diff</span>
                </button>
              </div>
            </div>
            {tc.lastErrorOutput && (
              <pre className="p-1.5 rounded bg-[var(--yuzu-bg-main)] text-[var(--yuzu-error)] font-mono text-[11px] whitespace-pre-wrap">
                {tc.lastErrorOutput}
              </pre>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function DiffViewerPanel() {
  const { selectedDiffPair, settings, updateSettings } = useIdeStore();
  const [leftText, setLeftText] = useState(selectedDiffPair?.expected ?? 'hello\nworld\n');
  const [rightText, setRightText] = useState(selectedDiffPair?.actual ?? 'hello\nyuzucode\n');
  const [viewMode, setViewMode] = useState<'side-by-side' | 'unified'>('side-by-side');

  React.useEffect(() => {
    if (selectedDiffPair) {
      setLeftText(selectedDiffPair.expected);
      setRightText(selectedDiffPair.actual);
    }
  }, [selectedDiffPair]);

  const rows = useMemo(() => computeSideBySideDiff(leftText, rightText), [leftText, rightText]);
  const unified = useMemo(() => computeUnifiedDiff(leftText, rightText, 'expected', 'actual'), [leftText, rightText]);
  const matches = compareOutputs(leftText, rightText, settings.comparisonMode, settings.floatTolerance);

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs overflow-hidden">
      <div className="px-3 py-1.5 border-b border-[var(--yuzu-border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <span className="font-semibold">Diff Viewer</span>
          <span className={`font-mono ${matches ? 'text-[var(--yuzu-success)]' : 'text-[var(--yuzu-error)]'}`}>
            {matches ? 'MATCH' : 'DIFFERS'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Comparison mode"
            value={settings.comparisonMode}
            onChange={(e) => updateSettings({ comparisonMode: e.target.value as ComparisonMode })}
            className="px-2 py-0.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
          >
            <option value="exact">Exact match</option>
            <option value="ignore-trailing">Ignore trailing whitespace</option>
            <option value="ignore-leading-trailing">Ignore leading/trailing</option>
            <option value="ignore-repeated-whitespace">Ignore repeated whitespace</option>
            <option value="ignore-line-endings">Ignore line endings</option>
            <option value="float-tolerance">Float tolerance</option>
          </select>
          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'side-by-side' ? 'unified' : 'side-by-side')}
            className="px-2 py-0.5 rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
          >
            {viewMode === 'side-by-side' ? 'Unified View' : 'Side-by-Side'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 border-b border-[var(--yuzu-border)] shrink-0">
        <textarea
          value={leftText}
          onChange={(e) => setLeftText(e.target.value)}
          rows={3}
          aria-label="Expected output"
          placeholder="Expected text..."
          className="p-2 bg-[var(--yuzu-bg-main)] border-r border-[var(--yuzu-border)] font-mono text-[11px] resize-none"
        />
        <textarea
          value={rightText}
          onChange={(e) => setRightText(e.target.value)}
          rows={3}
          aria-label="Actual output"
          placeholder="Actual text..."
          className="p-2 bg-[var(--yuzu-bg-main)] font-mono text-[11px] resize-none"
        />
      </div>

      <div className="flex-1 overflow-auto font-mono text-[11px]">
        {viewMode === 'unified' ? (
          <pre className="p-3 whitespace-pre-wrap">{unified}</pre>
        ) : (
          <div className="divide-y divide-[var(--yuzu-border)]">
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-2">
                <div
                  className={`px-2 py-0.5 border-r border-[var(--yuzu-border)] flex gap-2 ${
                    r.kind === 'removed' || r.kind === 'modified' ? 'bg-red-500/15' : ''
                  }`}
                >
                  <span className="w-7 text-[var(--yuzu-text-secondary)] tabular-nums shrink-0">{r.leftLine ?? ''}</span>
                  <span className="whitespace-pre-wrap break-all">{r.leftText}</span>
                </div>
                <div
                  className={`px-2 py-0.5 flex gap-2 ${
                    r.kind === 'added' || r.kind === 'modified' ? 'bg-emerald-500/15' : ''
                  }`}
                >
                  <span className="w-7 text-[var(--yuzu-text-secondary)] tabular-nums shrink-0">{r.rightLine ?? ''}</span>
                  <span className="whitespace-pre-wrap break-all">{r.rightText}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function HistoryPanel() {
  const { history, restoreHistoryEntry, cleanupHistory } = useIdeStore();
  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs">
      <div className="px-3 py-2 border-b border-[var(--yuzu-border)] flex items-center justify-between">
        <span className="font-semibold">Local History ({history.length})</span>
        <button
          type="button"
          onClick={cleanupHistory}
          className="px-2 py-0.5 rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
        >
          Trim Old
        </button>
      </div>
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--yuzu-border)]">
        {history.length === 0 ? (
          <div className="p-4 text-[var(--yuzu-text-secondary)]">Save files or run builds to record local history.</div>
        ) : (
          history.map((h) => (
            <div key={h.id} className="p-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-medium truncate">{h.label}</div>
                <div className="text-[11px] text-[var(--yuzu-text-secondary)] tabular-nums">
                  {h.summary} · {new Date(h.timestamp).toLocaleTimeString()}
                </div>
              </div>
              {h.codeSnapshot !== undefined && (
                <button
                  type="button"
                  onClick={() => restoreHistoryEntry(h.id)}
                  className="flex items-center gap-1 px-2 py-1 rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)] shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restore</span>
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function NotesPanel() {
  const { currentProject, notes, saveNote, deleteNote } = useIdeStore();
  const [search, setSearch] = useState('');
  const [activeNoteId, setActiveNoteId] = useState(notes[0]?.id || '');
  const filtered = notes.filter(
    (n) => n.title.toLowerCase().includes(search.toLowerCase()) || n.content.toLowerCase().includes(search.toLowerCase())
  );
  const active = filtered.find((n) => n.id === activeNoteId) || filtered[0];

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs">
      <div className="p-2 border-b border-[var(--yuzu-border)] flex items-center gap-1.5">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search notes..."
          className="flex-1 px-2 py-1 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
        />
        <button
          type="button"
          onClick={async () => {
            if (!currentProject) return;
            const n: NoteItem = {
              id: `note-${Date.now()}`,
              projectId: currentProject.id,
              title: `Note ${notes.length + 1}`,
              folder: 'General',
              content: '',
              updatedAt: Date.now(),
            };
            await saveNote(n);
            setActiveNoteId(n.id);
          }}
          className="p-1.5 rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)]"
          aria-label="New Note"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="max-h-28 overflow-y-auto divide-y divide-[var(--yuzu-border)] border-b border-[var(--yuzu-border)]">
        {filtered.map((n) => (
          <div
            key={n.id}
            className={`px-2.5 py-1.5 flex items-center justify-between gap-2 ${
              active?.id === n.id ? 'bg-[var(--yuzu-bg-elevated)]' : ''
            }`}
          >
            <button type="button" onClick={() => setActiveNoteId(n.id)} className="flex-1 text-left truncate font-medium">
              {n.title}
            </button>
            <button
              type="button"
              aria-label={`Delete note ${n.title}`}
              onClick={() => deleteNote(n.id)}
              className="p-0.5 text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-error)]"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      {active && (
        <div className="flex-1 p-2.5 flex flex-col gap-2 min-h-0">
          <input
            type="text"
            value={active.title}
            onChange={(e) => saveNote({ ...active, title: e.target.value, updatedAt: Date.now() })}
            className="px-2 py-1 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] font-medium"
          />
          <textarea
            value={active.content}
            onChange={(e) => saveNote({ ...active, content: e.target.value, updatedAt: Date.now() })}
            placeholder="Write project notes (auto-saved)..."
            className="flex-1 p-2 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] resize-none"
          />
        </div>
      )}
    </div>
  );
}

function MarkdownPanel() {
  const { nodes, editorGroups, activeGroupId } = useIdeStore();
  const mdFiles = nodes.filter((n) => n.type === 'file' && /\.md$/i.test(n.name));
  const activePath = editorGroups[activeGroupId]?.activeFile;
  const [selectedPath, setSelectedPath] = useState<string>(
    activePath && /\.md$/i.test(activePath) ? activePath : mdFiles[0]?.path || ''
  );

  const file = nodes.find((n) => n.type === 'file' && n.path === selectedPath) || mdFiles[0];
  const tokens = useMemo(() => (file ? marked.lexer(file.content) : []), [file?.content]);

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs">
      <div className="px-3 py-1.5 border-b border-[var(--yuzu-border)] flex items-center justify-between gap-2">
        <span className="font-semibold">Markdown Viewer</span>
        <select
          value={file?.path || ''}
          onChange={(e) => setSelectedPath(e.target.value)}
          className="px-2 py-0.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
        >
          {mdFiles.map((f) => (
            <option key={f.id} value={f.path}>
              {f.path}
            </option>
          ))}
        </select>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-2.5 leading-relaxed">
        {!file ? (
          <div className="text-[var(--yuzu-text-secondary)]">No Markdown (.md) file in project.</div>
        ) : (
          tokens.map((tok, i) => {
            if (tok.type === 'heading') {
              const cls = tok.depth === 1 ? 'text-lg font-semibold' : tok.depth === 2 ? 'text-base font-semibold' : 'text-sm font-semibold';
              return (
                <div key={i} className={cls} style={{ fontFamily: 'var(--font-display)' }}>
                  {tok.text}
                </div>
              );
            }
            if (tok.type === 'code') {
              return (
                <pre key={i} className="p-2.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] font-mono text-[11px] overflow-x-auto">
                  {tok.text}
                </pre>
              );
            }
            if (tok.type === 'list') {
              return (
                <ul key={i} className="list-disc pl-5 space-y-1">
                  {tok.items.map((item: { text: string }, idx: number) => (
                    <li key={idx}>{item.text}</li>
                  ))}
                </ul>
              );
            }
            if ('text' in tok && tok.text) {
              return <p key={i} className="text-[var(--yuzu-text-primary)]">{tok.text}</p>;
            }
            return null;
          })
        )}
      </div>
    </div>
  );
}

function JsonTreeNode({ label, value }: { label: string; value: unknown }) {
  const [collapsed, setCollapsed] = useState(false);
  const isObject = value !== null && typeof value === 'object';

  if (!isObject) {
    return (
      <div className="pl-3 py-0.5 font-mono text-[11px]">
        <span className="text-[var(--yuzu-text-secondary)]">{label}: </span>
        <span className="text-[var(--yuzu-accent)]">{JSON.stringify(value)}</span>
      </div>
    );
  }

  const entries = Array.isArray(value) ? value.map((v, i) => [String(i), v] as const) : Object.entries(value);
  return (
    <div className="pl-3 py-0.5 font-mono text-[11px]">
      <button
        type="button"
        onClick={() => setCollapsed(!collapsed)}
        className="text-left hover:underline text-[var(--yuzu-text-primary)]"
      >
        {collapsed ? '▸' : '▾'} {label} ({Array.isArray(value) ? `[${entries.length}]` : `{${entries.length}}`})
      </button>
      {!collapsed && (
        <div className="border-l border-[var(--yuzu-border)] ml-1.5">
          {entries.map(([k, v]) => (
            <JsonTreeNode key={k} label={k} value={v} />
          ))}
        </div>
      )}
    </div>
  );
}

function JsonPanel() {
  const [raw, setRaw] = useState('{\n  "ide": "YuzuCode",\n  "standards": ["C++17", "C++20", "C++23"],\n  "localFirst": true\n}');
  const parsedState = useMemo(() => {
    try {
      return { ok: true as const, value: JSON.parse(raw) };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : 'Invalid JSON' };
    }
  }, [raw]);

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs">
      <div className="px-3 py-1.5 border-b border-[var(--yuzu-border)] flex items-center justify-between">
        <span className="font-semibold">JSON Viewer</span>
        <div className="flex items-center gap-2">
          <span className={parsedState.ok ? 'text-[var(--yuzu-success)]' : 'text-[var(--yuzu-error)]'}>
            {parsedState.ok ? 'Valid JSON' : parsedState.error}
          </span>
          {parsedState.ok && (
            <button
              type="button"
              onClick={() => setRaw(JSON.stringify(parsedState.value, null, 2))}
              className="px-2 py-0.5 rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
            >
              Pretty Print
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 md:grid-cols-2 min-h-0 divide-y md:divide-y-0 md:divide-x divide-[var(--yuzu-border)]">
        <textarea
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          aria-label="JSON input"
          className="p-2.5 bg-[var(--yuzu-bg-main)] font-mono text-[11px] resize-none focus:outline-none"
        />
        <div className="p-2.5 overflow-auto">
          {parsedState.ok ? (
            <JsonTreeNode label="root" value={parsedState.value} />
          ) : (
            <div className="text-[var(--yuzu-error)]">{parsedState.error}</div>
          )}
        </div>
      </div>
    </div>
  );
}

function ScratchpadPanel() {
  const { scratchpad, setScratchpad, createFile, showToast } = useIdeStore();
  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs">
      <div className="px-3 py-1.5 border-b border-[var(--yuzu-border)] flex items-center justify-between gap-2">
        <span className="font-semibold">Scratchpad (Independent)</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => createFile(`scratch_${Date.now().toString(36)}.cpp`, scratchpad)}
            className="px-2 py-0.5 rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
          >
            Save as File
          </button>
          <button
            type="button"
            onClick={() => {
              setScratchpad('');
              showToast('Scratchpad cleared.', 'info');
            }}
            className="px-2 py-0.5 rounded border border-[var(--yuzu-border)]"
          >
            Clear
          </button>
        </div>
      </div>
      <textarea
        value={scratchpad}
        onChange={(e) => setScratchpad(e.target.value)}
        aria-label="Scratchpad"
        className="flex-1 p-3 bg-[var(--yuzu-bg-main)] font-mono text-xs resize-none focus:outline-none"
      />
    </div>
  );
}
