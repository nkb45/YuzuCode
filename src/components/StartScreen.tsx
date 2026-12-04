import React, { useRef, useState } from 'react';
import {
  Code2,
  FolderOpen,
  FolderPlus,
  Moon,
  Plus,
  Settings,
  Sun,
  Monitor,
  Trash2,
  Upload,
  FileCode,
  ArrowRight,
  X,
} from 'lucide-react';
import { EN_STRINGS } from '../i18n/en';
import { useIdeStore } from '../stores/useIdeStore';
import type { ThemeMode } from '../types/ide';
import DebugAndConfigPanels from '../panels/DebugAndConfigPanels';

export default function StartScreen() {
  const {
    projects,
    templates,
    settings,
    createProject,
    openProject,
    deleteProject,
    importZipProject,
    importFolderFiles,
    updateSettings,
    showToast,
  } = useIdeStore();

  const [showNewModal, setShowNewModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [projName, setProjName] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [selectedTpl, setSelectedTpl] = useState(templates[0]?.id || 'tpl-hello');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const zipInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) {
      showToast('Please enter a project name.', 'error');
      return;
    }
    await createProject(projName, projDesc, selectedTpl);
    setShowNewModal(false);
    setProjName('');
    setProjDesc('');
  };

  const handleZipChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await importZipProject(file);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to import ZIP archive.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleFolderChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const items: Array<{ path: string; content: string }> = [];
      let rootFolderName = 'Local Folder';
      for (const file of Array.from(files)) {
        if (file.size > 512 * 1024) continue;
        const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        const segments = rel.split('/');
        if (segments.length > 1) {
          rootFolderName = segments[0];
          const trimmedPath = segments.slice(1).join('/');
          items.push({ path: trimmedPath, content: await file.text() });
        } else {
          items.push({ path: rel, content: await file.text() });
        }
      }
      if (items.length === 0) {
        showToast('No readable text files found in selected folder.', 'error');
        return;
      }
      await importFolderFiles(rootFolderName, items);
    } catch {
      showToast('Failed to read local folder.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const themeOptions: Array<{ id: ThemeMode; label: string; icon: React.ReactNode }> = [
    { id: 'dark', label: 'Dark', icon: <Moon className="w-3.5 h-3.5" /> },
    { id: 'light', label: 'Light', icon: <Sun className="w-3.5 h-3.5" /> },
    { id: 'system', label: 'System', icon: <Monitor className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--yuzu-bg-main)] text-[var(--yuzu-text-primary)]">
      {/* Minimal Top Utility Header */}
      <header className="h-14 px-6 border-b border-[var(--yuzu-border)] bg-[var(--yuzu-bg-secondary)] flex items-center justify-between gap-8 shrink-0">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="w-7 h-7 rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] flex items-center justify-center">
            <Code2 className="w-4 h-4" />
          </div>
          <span className="text-base font-semibold tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
            {EN_STRINGS.appName}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center p-0.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]" role="group" aria-label={EN_STRINGS.startScreen.themeLabel}>
            {themeOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateSettings({ theme: opt.id })}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap ${
                  settings.theme === opt.id
                    ? 'bg-[var(--yuzu-bg-panel)] text-[var(--yuzu-text-primary)]'
                    : 'text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)]'
                }`}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-panel)] hover:bg-[var(--yuzu-bg-elevated)] transition-colors whitespace-nowrap"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>{EN_STRINGS.startScreen.settings}</span>
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-12 flex flex-col gap-10">
        {/* Hero Intro */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[var(--yuzu-border)]">
          <div className="max-w-xl">
            <h1
              className="text-3xl font-semibold tracking-tight text-[var(--yuzu-text-primary)]"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              {EN_STRINGS.tagline}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--yuzu-text-secondary)]">
              {EN_STRINGS.startScreen.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{EN_STRINGS.startScreen.newProject}</span>
            </button>

            <button
              type="button"
              onClick={() => zipInputRef.current?.click()}
              className="flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-panel)] hover:bg-[var(--yuzu-bg-elevated)] transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>{EN_STRINGS.startScreen.importZip}</span>
            </button>

            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-panel)] hover:bg-[var(--yuzu-bg-elevated)] transition-colors whitespace-nowrap"
            >
              <FolderOpen className="w-4 h-4" />
              <span>{EN_STRINGS.startScreen.openFolder}</span>
            </button>
          </div>

          <input
            ref={zipInputRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={handleZipChange}
            aria-label="Import Project ZIP File"
          />
          <input
            ref={folderInputRef}
            type="file"
            className="hidden"
            onChange={handleFolderChange}
            aria-label="Open Local Folder"
            {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
          />
        </section>

        {/* Recent Projects */}
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--yuzu-text-primary)]">
              {EN_STRINGS.startScreen.recentProjects}
            </h2>
            <span className="text-xs text-[var(--yuzu-text-secondary)] tabular-nums">
              {projects.length} {projects.length === 1 ? 'workspace' : 'workspaces'}
            </span>
          </div>

          {projects.length === 0 ? (
            <div className="p-8 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-panel)] flex flex-col items-start gap-4">
              <div className="flex items-center gap-2.5 text-[var(--yuzu-text-secondary)]">
                <FolderPlus className="w-5 h-5" />
                <span className="text-sm font-medium text-[var(--yuzu-text-primary)]">No workspaces yet</span>
              </div>
              <p className="text-sm text-[var(--yuzu-text-secondary)] max-w-lg">
                {EN_STRINGS.startScreen.noRecentProjects}
              </p>
              <button
                type="button"
                onClick={() => setShowNewModal(true)}
                className="flex items-center gap-2 px-4 py-2 text-xs font-medium rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] hover:opacity-90 transition-opacity"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Project</span>
              </button>
            </div>
          ) : (
            <div className="border border-[var(--yuzu-border)] rounded bg-[var(--yuzu-bg-panel)] divide-y divide-[var(--yuzu-border)]">
              {projects.map((proj) => (
                <div
                  key={proj.id}
                  className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-[var(--yuzu-bg-elevated)] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => openProject(proj.id)}
                    className="flex-1 min-w-0 text-left flex items-center gap-3 group"
                  >
                    <FileCode className="w-4 h-4 text-[var(--yuzu-accent)] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-[var(--yuzu-text-primary)] truncate group-hover:underline">
                        {proj.name}
                      </div>
                      <div className="text-xs text-[var(--yuzu-text-secondary)] truncate flex items-center gap-2">
                        <span>{proj.mainFile}</span>
                        <span aria-hidden="true">·</span>
                        <span>{proj.description}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          Updated {new Date(proj.lastOpenedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openProject(proj.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-secondary)] hover:bg-[var(--yuzu-bg-main)] transition-colors whitespace-nowrap"
                    >
                      <span>{EN_STRINGS.startScreen.openProject}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>

                    {confirmDeleteId === proj.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteProject(proj.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 text-xs font-medium rounded bg-[var(--yuzu-error)] text-white"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-xs text-[var(--yuzu-text-secondary)]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(proj.id)}
                        aria-label={`Delete project ${proj.name}`}
                        className="p-1.5 rounded text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-error)] hover:bg-[var(--yuzu-bg-main)] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Local Storage & Backup Advisory */}
        <footer className="mt-auto pt-6 border-t border-[var(--yuzu-border)] text-xs text-[var(--yuzu-text-secondary)] leading-relaxed">
          {EN_STRINGS.startScreen.storageNotice}
        </footer>
      </main>

      {/* New Project Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Create New Project">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-panel)] p-6 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold" style={{ fontFamily: 'var(--font-display)' }}>
                {EN_STRINGS.startScreen.newProject}
              </h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                aria-label="Close new project dialog"
                className="p-1 text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="new-proj-name" className="text-xs font-medium text-[var(--yuzu-text-secondary)]">
                Project Name
              </label>
              <input
                id="new-proj-name"
                type="text"
                autoFocus
                required
                value={projName}
                onChange={(e) => setProjName(e.target.value)}
                placeholder="e.g. GraphAlgorithms"
                className="px-3 py-2 text-sm rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] text-[var(--yuzu-text-primary)] focus:outline-none focus:border-[var(--yuzu-accent)]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="new-proj-desc" className="text-xs font-medium text-[var(--yuzu-text-secondary)]">
                Description (Optional)
              </label>
              <input
                id="new-proj-desc"
                type="text"
                value={projDesc}
                onChange={(e) => setProjDesc(e.target.value)}
                placeholder="e.g. C++20 shortest path experiments"
                className="px-3 py-2 text-sm rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] text-[var(--yuzu-text-primary)] focus:outline-none focus:border-[var(--yuzu-accent)]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="new-proj-tpl" className="text-xs font-medium text-[var(--yuzu-text-secondary)]">
                Starter Template
              </label>
              <select
                id="new-proj-tpl"
                value={selectedTpl}
                onChange={(e) => setSelectedTpl(e.target.value)}
                className="px-3 py-2 text-sm rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] text-[var(--yuzu-text-primary)] focus:outline-none focus:border-[var(--yuzu-accent)]"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.defaultFilename})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="px-3.5 py-2 text-xs font-medium rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-secondary)] hover:bg-[var(--yuzu-bg-elevated)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] hover:opacity-90"
              >
                Create Project
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Start Screen Settings Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Settings">
          <div className="w-full max-w-3xl h-[80vh] rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-panel)] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--yuzu-border)] bg-[var(--yuzu-bg-secondary)] flex items-center justify-between">
              <h3 className="text-sm font-semibold">YuzuCode Settings</h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                aria-label="Close settings"
                className="p-1 text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              <DebugAndConfigPanels panelId="settings" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
