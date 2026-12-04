import React, { useEffect, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Download,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { EN_STRINGS } from '../i18n/en';
import {
  estimateStorageUsage,
  exportAllDataBundle,
  importAllDataBundle,
} from '../services/storage';
import { useIdeStore } from '../stores/useIdeStore';
import type { ComparisonMode, ThemeMode } from '../types/ide';

export default function DebugAndConfigPanels({ panelId }: { panelId: string }) {
  switch (panelId) {
    case 'debugger':
      return <DebuggerPanel />;
    case 'variables':
      return <VariablesPanel />;
    case 'callstack':
      return <CallStackPanel />;
    case 'watch':
      return <WatchPanel />;
    case 'memory':
      return <MemoryViewerPanel />;
    case 'execution-time':
      return <ExecutionTimePanel />;
    case 'clipboard':
      return <ClipboardPanel />;
    case 'theme-editor':
      return <ThemeEditorPanel />;
    case 'shortcuts':
      return <ShortcutsPanel />;
    case 'settings':
      return <SettingsPanel />;
    default:
      return null;
  }
}

function DebuggerPanel() {
  const { breakpoints, removeBreakpoint, jumpToLocation } = useIdeStore();

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs overflow-hidden">
      <div className="px-3 py-1.5 border-b border-[var(--yuzu-border)] flex items-center justify-between gap-2 shrink-0">
        <span className="font-semibold">Debugger (GDB / LLDB)</span>
        <div className="flex items-center gap-1" title="Requires a stateful GDB/LLDB debug backend">
          <button type="button" disabled className="p-1 rounded border border-[var(--yuzu-border)] opacity-45" aria-label="Start Debugging">
            <Play className="w-3.5 h-3.5" />
          </button>
          <button type="button" disabled className="p-1 rounded border border-[var(--yuzu-border)] opacity-45" aria-label="Pause">
            <Pause className="w-3.5 h-3.5" />
          </button>
          <button type="button" disabled className="p-1 rounded border border-[var(--yuzu-border)] opacity-45" aria-label="Step Over">
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button type="button" disabled className="p-1 rounded border border-[var(--yuzu-border)] opacity-45" aria-label="Step Into">
            <ArrowDownRight className="w-3.5 h-3.5" />
          </button>
          <button type="button" disabled className="p-1 rounded border border-[var(--yuzu-border)] opacity-45" aria-label="Step Out">
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
          <button type="button" disabled className="p-1 rounded border border-[var(--yuzu-border)] opacity-45" aria-label="Stop Debugging">
            <Square className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="p-3 border-b border-[var(--yuzu-border)] bg-[var(--yuzu-bg-secondary)]">
        <div className="font-semibold text-[var(--yuzu-warning)]">{EN_STRINGS.debugger.unavailableTitle}</div>
        <p className="mt-1 text-[11px] text-[var(--yuzu-text-secondary)] leading-relaxed">
          {EN_STRINGS.debugger.unavailableHint}
        </p>
      </div>

      <div className="px-3 py-1.5 border-b border-[var(--yuzu-border)] font-medium text-[var(--yuzu-text-secondary)]">
        Configured Breakpoints ({breakpoints.length})
      </div>
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--yuzu-border)]">
        {breakpoints.length === 0 ? (
          <div className="p-3 text-[var(--yuzu-text-secondary)]">
            No breakpoints set. Click the bug icon in the Code Editor toolbar to toggle a breakpoint on the active line.
          </div>
        ) : (
          breakpoints.map((bp) => (
            <div key={bp.id} className="px-3 py-1.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => jumpToLocation(bp.filePath, bp.line)}
                className="font-mono text-left hover:underline truncate"
              >
                {bp.filePath}:{bp.line}
              </button>
              <button
                type="button"
                aria-label={`Remove breakpoint ${bp.filePath}:${bp.line}`}
                onClick={() => removeBreakpoint(bp.id)}
                className="p-1 text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-error)]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function VariablesPanel() {
  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs p-3 gap-2">
      <div className="font-semibold">Variables</div>
      <p className="text-[var(--yuzu-text-secondary)] leading-relaxed">
        No active debug session. Local and frame variables appear here when connected to a GDB/LLDB debug backend.
      </p>
    </div>
  );
}

function CallStackPanel() {
  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs p-3 gap-2">
      <div className="font-semibold">Call Stack</div>
      <p className="text-[var(--yuzu-text-secondary)] leading-relaxed">
        No active debug session. Stack frames appear here when execution pauses at a breakpoint in a GDB/LLDB session.
      </p>
    </div>
  );
}

function WatchPanel() {
  const { watchExpressions, addWatchExpression, removeWatchExpression } = useIdeStore();
  const [expr, setExpr] = useState('');

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!expr.trim()) return;
          addWatchExpression(expr);
          setExpr('');
        }}
        className="p-2 border-b border-[var(--yuzu-border)] flex gap-1.5"
      >
        <input
          type="text"
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          placeholder="Add watch expression (e.g. arr[i])"
          aria-label="Watch expression"
          className="flex-1 px-2 py-1 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] font-mono"
        />
        <button type="submit" className="p-1.5 rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)]" aria-label="Add watch">
          <Plus className="w-3.5 h-3.5" />
        </button>
      </form>
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--yuzu-border)]">
        {watchExpressions.length === 0 ? (
          <div className="p-3 text-[var(--yuzu-text-secondary)]">No watch expressions added.</div>
        ) : (
          watchExpressions.map((w) => (
            <div key={w.id} className="px-3 py-1.5 flex items-center justify-between gap-2">
              <span className="font-mono truncate">{w.expr}</span>
              <span className="text-[11px] text-[var(--yuzu-text-secondary)]">(awaiting debugger)</span>
              <button
                type="button"
                aria-label={`Remove watch ${w.expr}`}
                onClick={() => removeWatchExpression(w.id)}
                className="p-1 text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-error)]"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function MemoryViewerPanel() {
  const [address, setAddress] = useState('0x7fffffffe000');
  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs p-3 gap-3">
      <div className="font-semibold">Memory Viewer</div>
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          aria-label="Memory address"
          className="flex-1 px-2 py-1 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] font-mono"
        />
      </div>
      <div className="p-3 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] text-[var(--yuzu-text-secondary)] leading-relaxed">
        Memory inspection at <span className="font-mono text-[var(--yuzu-text-primary)]">{address}</span> is unavailable until a live GDB/LLDB debug session is attached.
      </div>
    </div>
  );
}

function ExecutionTimePanel() {
  const { executionHistory } = useIdeStore();
  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs">
      <div className="px-3 py-2 border-b border-[var(--yuzu-border)] font-semibold">
        Execution Time Log
      </div>
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--yuzu-border)]">
        {executionHistory.length === 0 ? (
          <div className="p-3 text-[var(--yuzu-text-secondary)]">Run your program to record actual execution timings.</div>
        ) : (
          executionHistory.map((ex) => (
            <div key={ex.id} className="px-3 py-2 flex items-center justify-between gap-2 tabular-nums">
              <div className="min-w-0">
                <div className="font-medium truncate">
                  {ex.mainFile} · {ex.compilerUsed}
                </div>
                <div className="text-[11px] text-[var(--yuzu-text-secondary)]">
                  {ex.standard.toUpperCase()} · -{ex.optimization} · {new Date(ex.timestamp).toLocaleTimeString()}
                </div>
              </div>
              <div className="font-mono font-semibold text-right shrink-0">
                {ex.ok ? `${ex.executionTimeMs} ms` : 'Unavailable'}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function ClipboardPanel() {
  const { clipboardHistory, insertSnippetText, clearClipboardHistory } = useIdeStore();
  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs">
      <div className="px-3 py-2 border-b border-[var(--yuzu-border)] flex items-center justify-between">
        <span className="font-semibold">Clipboard History</span>
        <button
          type="button"
          onClick={clearClipboardHistory}
          className="px-2 py-0.5 rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
        >
          Clear
        </button>
      </div>
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--yuzu-border)]">
        {clipboardHistory.length === 0 ? (
          <div className="p-3 text-[var(--yuzu-text-secondary)]">
            Copy text inside the CodeMirror editor (Ctrl+C) to store entries locally here.
          </div>
        ) : (
          clipboardHistory.map((item) => (
            <div key={item.id} className="p-2.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--yuzu-text-secondary)]">
                <span>{item.sourceFile || 'Editor'}</span>
                <button
                  type="button"
                  onClick={() => insertSnippetText(item.text)}
                  className="px-2 py-0.5 rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] font-medium"
                >
                  Insert
                </button>
              </div>
              <pre className="p-1.5 rounded bg-[var(--yuzu-bg-main)] border border-[var(--yuzu-border)] font-mono text-[11px] max-h-20 overflow-hidden">
                {item.text}
              </pre>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function ThemeEditorPanel() {
  const { settings, updateSettings } = useIdeStore();
  const presets = ['#A3D977', '#789E4F', '#6EA8FE', '#E5BD72', '#91C985'];

  return (
    <div className="h-full overflow-y-auto p-3.5 bg-[var(--yuzu-bg-panel)] text-xs flex flex-col gap-4">
      <div className="font-semibold border-b border-[var(--yuzu-border)] pb-2">Color Theme Editor</div>

      <label className="flex flex-col gap-1.5">
        <span className="text-[var(--yuzu-text-secondary)]">Theme Mode</span>
        <select
          value={settings.theme}
          onChange={(e) => updateSettings({ theme: e.target.value as ThemeMode })}
          className="px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
        >
          <option value="dark">Yuzu Dark (#17191F)</option>
          <option value="light">Yuzu Light (#F5F4EF)</option>
          <option value="system">Follow System Preference</option>
        </select>
      </label>

      <div className="flex flex-col gap-1.5">
        <span className="text-[var(--yuzu-text-secondary)]">Dark Theme Accent Color</span>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={settings.palette.darkAccent}
            onChange={(e) => updateSettings({ palette: { ...settings.palette, darkAccent: e.target.value } })}
            aria-label="Dark accent color"
          />
          {presets.map((c) => (
            <button
              key={`d-${c}`}
              type="button"
              onClick={() => updateSettings({ palette: { ...settings.palette, darkAccent: c } })}
              style={{ backgroundColor: c }}
              aria-label={`Set dark accent ${c}`}
              className="w-5 h-5 rounded border border-[var(--yuzu-border)]"
            />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[var(--yuzu-text-secondary)]">Light Theme Accent Color</span>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={settings.palette.lightAccent}
            onChange={(e) => updateSettings({ palette: { ...settings.palette, lightAccent: e.target.value } })}
            aria-label="Light accent color"
          />
          {presets.map((c) => (
            <button
              key={`l-${c}`}
              type="button"
              onClick={() => updateSettings({ palette: { ...settings.palette, lightAccent: c } })}
              style={{ backgroundColor: c }}
              aria-label={`Set light accent ${c}`}
              className="w-5 h-5 rounded border border-[var(--yuzu-border)]"
            />
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={() => updateSettings({ palette: { ...settings.palette, darkAccent: '#A3D977', lightAccent: '#789E4F' } })}
        className="self-start px-3 py-1.5 rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
      >
        Reset Default Yuzu Palette
      </button>
    </div>
  );
}

function ShortcutsPanel() {
  const { shortcuts, updateShortcut, resetShortcuts } = useIdeStore();
  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs">
      <div className="px-3 py-2 border-b border-[var(--yuzu-border)] flex items-center justify-between">
        <span className="font-semibold">Keyboard Shortcuts</span>
        <button
          type="button"
          onClick={resetShortcuts}
          className="flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--yuzu-border)]">
        {shortcuts.map((sc) => (
          <div key={sc.id} className="px-3 py-2 flex items-center justify-between gap-2">
            <div>
              <div className="font-medium">{sc.label}</div>
              <div className="text-[11px] font-mono text-[var(--yuzu-text-secondary)]">{sc.commandId}</div>
            </div>
            <input
              type="text"
              value={sc.keys}
              onChange={(e) => updateShortcut(sc.id, e.target.value)}
              aria-label={`Shortcut for ${sc.label}`}
              className="w-32 px-2 py-1 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] font-mono text-center"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function SettingsPanel() {
  const {
    settings,
    layouts,
    activeLayoutId,
    updateSettings,
    selectLayout,
    saveCurrentLayoutAs,
    renameLayout,
    deleteLayout,
    duplicateLayout,
    resetLayoutToDefault,
    importLayoutJson,
    showToast,
  } = useIdeStore();

  const [search, setSearch] = useState('');
  const [storageInfo, setStorageInfo] = useState<{ usedBytes: number; quotaBytes: number } | null>(null);
  const [newLayoutName, setNewLayoutName] = useState('');

  useEffect(() => {
    estimateStorageUsage().then(setStorageInfo);
  }, []);

  const q = search.toLowerCase();
  const matchSec = (keywords: string) => !q || keywords.toLowerCase().includes(q);

  const handleExportAllData = async () => {
    const json = await exportAllDataBundle();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yuzucode-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Full application backup exported.', 'success');
  };

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] text-xs">
      <div className="p-2.5 border-b border-[var(--yuzu-border)]">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search settings (editor, layout, theme, storage, testing)..."
          aria-label="Search settings"
          className="w-full px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
        />
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {matchSec('appearance theme activity bar icons density') && (
          <section className="space-y-3 pb-4 border-b border-[var(--yuzu-border)]">
            <h3 className="text-sm font-semibold">Appearance</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-[var(--yuzu-text-secondary)]">Theme</span>
                <select
                  value={settings.theme}
                  onChange={(e) => updateSettings({ theme: e.target.value as ThemeMode })}
                  className="px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
                >
                  <option value="dark">Yuzu Dark</option>
                  <option value="light">Yuzu Light</option>
                  <option value="system">System</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[var(--yuzu-text-secondary)]">Activity Bar Visibility</span>
                <div className="flex items-center gap-4 pt-1">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={settings.showActivityBar}
                      onChange={(e) => updateSettings({ showActivityBar: e.target.checked })}
                    />
                    <span>Show Bar</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={settings.showActivityBarLabels}
                      onChange={(e) => updateSettings({ showActivityBarLabels: e.target.checked })}
                    />
                    <span>Show Labels</span>
                  </label>
                </div>
              </label>
            </div>
          </section>
        )}

        {matchSec('editor font size tab wrap autosave format line numbers') && (
          <section className="space-y-3 pb-4 border-b border-[var(--yuzu-border)]">
            <h3 className="text-sm font-semibold">Code Editor</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-[var(--yuzu-text-secondary)]">Font Size (px)</span>
                <input
                  type="number"
                  min={10}
                  max={24}
                  value={settings.editor.fontSize}
                  onChange={(e) => updateSettings({ editor: { ...settings.editor, fontSize: Number(e.target.value) || 14 } })}
                  className="px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[var(--yuzu-text-secondary)]">Tab Size</span>
                <input
                  type="number"
                  min={2}
                  max={8}
                  value={settings.editor.tabSize}
                  onChange={(e) => updateSettings({ editor: { ...settings.editor, tabSize: Number(e.target.value) || 2 } })}
                  className="px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[var(--yuzu-text-secondary)]">Line Height</span>
                <input
                  type="number"
                  step="0.05"
                  min={1.1}
                  max={2.2}
                  value={settings.editor.lineHeight}
                  onChange={(e) => updateSettings({ editor: { ...settings.editor, lineHeight: Number(e.target.value) || 1.55 } })}
                  className="px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] tabular-nums"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={settings.editor.wordWrap}
                  onChange={(e) => updateSettings({ editor: { ...settings.editor, wordWrap: e.target.checked } })}
                />
                <span>Word Wrap</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={settings.editor.lineNumbers}
                  onChange={(e) => updateSettings({ editor: { ...settings.editor, lineNumbers: e.target.checked } })}
                />
                <span>Line Numbers</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={settings.editor.autoSave}
                  onChange={(e) => updateSettings({ editor: { ...settings.editor, autoSave: e.target.checked } })}
                />
                <span>Auto Save</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={settings.editor.autoFormatOnSave}
                  onChange={(e) => updateSettings({ editor: { ...settings.editor, autoFormatOnSave: e.target.checked } })}
                />
                <span>Auto Format on Save</span>
              </label>
            </div>
          </section>
        )}

        {matchSec('layout docking workspace export import reset') && (
          <section className="space-y-3 pb-4 border-b border-[var(--yuzu-border)]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Layouts &amp; Docking</h3>
              <button
                type="button"
                onClick={resetLayoutToDefault}
                className="px-2.5 py-1 rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
              >
                Reset Default
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newLayoutName}
                onChange={(e) => setNewLayoutName(e.target.value)}
                placeholder="New layout name..."
                className="flex-1 px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newLayoutName.trim()) return;
                  await saveCurrentLayoutAs(newLayoutName);
                  setNewLayoutName('');
                }}
                className="px-3 py-1.5 rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] font-medium"
              >
                Save Current
              </button>
              <label className="px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] cursor-pointer hover:bg-[var(--yuzu-bg-elevated)]">
                Import JSON
                <input
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      await importLayoutJson(await f.text());
                      showToast('Layout imported.', 'success');
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Invalid layout JSON.', 'error');
                    }
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            <div className="border border-[var(--yuzu-border)] rounded divide-y divide-[var(--yuzu-border)]">
              {layouts.map((l) => (
                <div key={l.id} className="px-3 py-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => selectLayout(l.id)}
                      className={`font-medium truncate ${l.id === activeLayoutId ? 'text-[var(--yuzu-accent)]' : ''}`}
                    >
                      {l.name} {l.id === activeLayoutId ? '(Active)' : ''}
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => duplicateLayout(l.id)}
                      className="px-2 py-0.5 rounded border border-[var(--yuzu-border)]"
                    >
                      Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob([JSON.stringify(l, null, 2)], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${l.name.toLowerCase().replace(/\s+/g, '-')}-layout.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="px-2 py-0.5 rounded border border-[var(--yuzu-border)]"
                    >
                      Export
                    </button>
                    {!l.builtIn && (
                      <>
                        <button
                          type="button"
                          onClick={() => renameLayout(l.id, `${l.name} *`)}
                          className="px-2 py-0.5 rounded border border-[var(--yuzu-border)]"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteLayout(l.id)}
                          className="p-1 text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-error)]"
                          aria-label={`Delete layout ${l.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {matchSec('testing comparison float tolerance history retention') && (
          <section className="space-y-3 pb-4 border-b border-[var(--yuzu-border)]">
            <h3 className="text-sm font-semibold">Testing &amp; History</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-[var(--yuzu-text-secondary)]">Default Comparison Mode</span>
                <select
                  value={settings.comparisonMode}
                  onChange={(e) => updateSettings({ comparisonMode: e.target.value as ComparisonMode })}
                  className="px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
                >
                  <option value="exact">Exact match</option>
                  <option value="ignore-trailing">Ignore trailing whitespace</option>
                  <option value="ignore-leading-trailing">Ignore leading &amp; trailing whitespace</option>
                  <option value="ignore-repeated-whitespace">Ignore repeated whitespace</option>
                  <option value="ignore-line-endings">Ignore line endings</option>
                  <option value="float-tolerance">Floating-point tolerance</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[var(--yuzu-text-secondary)]">History Retention Limit</span>
                <input
                  type="number"
                  min={5}
                  max={200}
                  value={settings.historyRetentionCount}
                  onChange={(e) => updateSettings({ historyRetentionCount: Number(e.target.value) || 40 })}
                  className="px-2.5 py-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] tabular-nums"
                />
              </label>
            </div>
          </section>
        )}

        {matchSec('storage backup export import indexeddb') && (
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">Local Storage &amp; Backup</h3>
            <p className="text-[var(--yuzu-text-secondary)] leading-relaxed">
              IndexedDB Usage:{' '}
              <span className="font-mono text-[var(--yuzu-text-primary)] tabular-nums">
                {storageInfo ? `${(storageInfo.usedBytes / 1024).toFixed(1)} KB` : 'Browser-managed'}
              </span>
              . Clearing browser data removes local workspaces; export backups regularly.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportAllData}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export All Data (JSON)</span>
              </button>

              <label className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Import All Data (JSON)</span>
                <input
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      await importAllDataBundle(await f.text());
                      window.location.reload();
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Invalid backup file.', 'error');
                    }
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
