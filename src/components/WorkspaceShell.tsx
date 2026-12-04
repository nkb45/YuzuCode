import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Actions,
  BorderNode,
  DockLocation,
  Layout,
  Model,
  TabNode,
  TabSetNode,
  type ITabSetRenderValues,
} from 'flexlayout-react';
import {
  Code2,
  CopyPlus,
  ExternalLink,
  Maximize2,
  Minimize2,
  Moon,
  Play,
  RotateCcw,
  Save,
  Search,
  Square,
  Sun,
  Undo2,
  Redo2,
  X,
  PanelLeftClose,
  Columns,
  Download,
} from 'lucide-react';
import { EN_STRINGS } from '../i18n/en';
import { exportProjectAsZip } from '../services/storage';
import { useIdeStore } from '../stores/useIdeStore';
import { PANEL_REGISTRY, PanelIcon, PanelView, getPanelDefinition } from './PanelRegistry';
import type { CppStandard, CompilerKind, FloatingPanelState } from '../types/ide';

interface MenuItem {
  label: string;
  shortcut?: string;
  action: () => void;
  dividerAfter?: boolean;
}

export default function WorkspaceShell() {
  const {
    currentProject,
    nodes,
    editorGroups,
    activeGroupId,
    cursorPosition,
    diagnostics,
    compilerOptions,
    compilerCapabilities,
    isRunning,
    layouts,
    activeLayoutId,
    currentModelJson,
    floatingPanels,
    layoutHistoryIndex,
    layoutHistory,
    pendingDockAction,
    settings,
    shortcuts,
    commandPaletteOpen,
    quickOpenOpen,
    toast,
    closeProject,
    saveAllFiles,
    createFile,
    openFileInEditor,
    closeTabInGroup,
    updateCompilerOptions,
    runProgram,
    stopProgram,
    commitLayoutChange,
    undoLayout,
    redoLayout,
    floatPanel,
    updateFloatingPanel,
    focusFloatingPanel,
    closeFloatingPanel,
    dockFloatingPanelBack,
    selectLayout,
    saveCurrentLayoutAs,
    resetLayoutToDefault,
    openOrFocusPanel,
    duplicatePanel,
    splitEditorGroup,
    updateSettings,
    setCommandPaletteOpen,
    setQuickOpenOpen,
    showToast,
  } = useIdeStore();

  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [saveLayoutModal, setSaveLayoutModal] = useState(false);
  const [newLayoutName, setNewLayoutName] = useState('');
  const [paletteQuery, setPaletteQuery] = useState('');
  const [quickOpenQuery, setQuickOpenQuery] = useState('');
  const [showAboutModal, setShowAboutModal] = useState(false);

  const layoutModelRef = useRef<Model>(Model.fromJson(currentModelJson));
  const layoutInstanceRef = useRef<React.ComponentRef<typeof Layout> | null>(null);
  const historyDebounceRef = useRef<number | null>(null);
  const lastModelSignatureRef = useRef<string>(JSON.stringify(currentModelJson));

  // Rehydrate FlexLayout Model when store switches layouts or resets/undoes
  const incomingSig = JSON.stringify(currentModelJson);
  if (incomingSig !== lastModelSignatureRef.current) {
    lastModelSignatureRef.current = incomingSig;
    layoutModelRef.current = Model.fromJson(currentModelJson);
  }

  // Handle pending dock actions (open panel, duplicate panel, split editor)
  useEffect(() => {
    if (!pendingDockAction) return;
    const model = layoutModelRef.current;
    const { type, panelId, title } = pendingDockAction;
    const def = getPanelDefinition(panelId);
    const displayName = title || def?.name || panelId;

    if (type === 'open') {
      let existingTabId: string | null = null;
      model.visitNodes((node) => {
        if (!existingTabId && node instanceof TabNode && node.getComponent() === panelId) {
          existingTabId = node.getId();
        }
      });
      if (existingTabId) {
        model.doAction(Actions.selectTab(existingTabId));
        return;
      }
    }

    // Find target tabset
    let targetTabsetId: string | null = null;
    if (type === 'split-editor') {
      model.visitNodes((node) => {
        if (!targetTabsetId && node instanceof TabSetNode) {
          const hasEditor = node.getChildren().some((c) => c instanceof TabNode && c.getComponent() === 'editor');
          if (hasEditor) targetTabsetId = node.getId();
        }
      });
    } else if (def) {
      const preferredId =
        def.defaultLocation === 'left'
          ? 'left-dock'
          : def.defaultLocation === 'right'
          ? 'right-dock'
          : def.defaultLocation === 'bottom'
          ? 'bottom-dock'
          : 'editor-group-1';
      if (model.getNodeById(preferredId)) {
        targetTabsetId = preferredId;
      }
    }

    if (!targetTabsetId) {
      const active = model.getActiveTabset();
      if (active) targetTabsetId = active.getId();
    }

    if (!targetTabsetId) {
      model.visitNodes((node) => {
        if (!targetTabsetId && node instanceof TabSetNode) targetTabsetId = node.getId();
      });
    }

    if (targetTabsetId) {
      const dockLoc = type === 'split-editor' ? DockLocation.RIGHT : DockLocation.CENTER;
      const newGroupKey = type === 'split-editor' ? `group-${Object.keys(editorGroups).length}` : undefined;
      model.doAction(
        Actions.addNode(
          {
            type: 'tab',
            name: displayName,
            component: panelId,
            config: newGroupKey ? { groupId: newGroupKey } : undefined,
          },
          targetTabsetId,
          dockLoc,
          -1,
          true
        )
      );
      const nextJson = model.toJson();
      lastModelSignatureRef.current = JSON.stringify(nextJson);
      commitLayoutChange(nextJson, true);
    }
  }, [pendingDockAction]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (ctrl && e.shiftKey && key === 'p') {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
        setPaletteQuery('');
        return;
      }
      if (ctrl && !e.shiftKey && key === 'p') {
        e.preventDefault();
        setQuickOpenOpen(!quickOpenOpen);
        setQuickOpenQuery('');
        return;
      }
      if (ctrl && key === 's' && !e.shiftKey) {
        e.preventDefault();
        saveAllFiles();
        return;
      }
      if (ctrl && e.shiftKey && key === 's') {
        e.preventDefault();
        handleExportZip();
        return;
      }
      if (ctrl && key === 'n' && !e.shiftKey) {
        e.preventDefault();
        const count = nodes.filter((n) => n.type === 'file').length + 1;
        createFile(`untitled_${count}.cpp`, '#include <iostream>\n\nint main() {\n  return 0;\n}\n');
        return;
      }
      if (ctrl && key === 'enter') {
        e.preventDefault();
        runProgram(false);
        return;
      }
      if (ctrl && e.shiftKey && key === 'b') {
        e.preventDefault();
        runProgram(true);
        return;
      }
      if (ctrl && e.key === '`') {
        e.preventDefault();
        openOrFocusPanel('terminal', 'Terminal');
        return;
      }
      if (ctrl && key === 'w') {
        const g = editorGroups[activeGroupId];
        if (g?.activeFile) {
          e.preventDefault();
          closeTabInGroup(g.activeFile, activeGroupId);
        }
      }
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setCommandPaletteOpen(false);
        setQuickOpenOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandPaletteOpen, quickOpenOpen, nodes, editorGroups, activeGroupId]);

  const handleExportZip = async () => {
    if (!currentProject) return;
    const blob = await exportProjectAsZip(currentProject, nodes);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentProject.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.zip`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Project exported as ZIP.', 'success');
  };

  const toggleTheme = () => {
    const next = settings.theme === 'dark' ? 'light' : 'dark';
    updateSettings({ theme: next });
  };

  const menus: Record<string, MenuItem[]> = {
    File: [
      {
        label: 'New C++ File',
        shortcut: 'Ctrl+N',
        action: () => {
          const idx = nodes.filter((n) => n.type === 'file').length + 1;
          createFile(`file_${idx}.cpp`, '#include <iostream>\n\nint main() {\n  return 0;\n}\n');
        },
      },
      { label: 'Save All Files', shortcut: 'Ctrl+S', action: () => saveAllFiles() },
      { label: 'Quick Open File', shortcut: 'Ctrl+P', action: () => setQuickOpenOpen(true), dividerAfter: true },
      { label: 'Export Project as ZIP', shortcut: 'Ctrl+Shift+S', action: () => handleExportZip() },
      { label: 'Close Project (Start Screen)', shortcut: 'Ctrl+O', action: () => closeProject() },
    ],
    Edit: [
      { label: 'Undo Layout Change', action: () => undoLayout() },
      { label: 'Redo Layout Change', action: () => redoLayout(), dividerAfter: true },
      { label: 'Find in Project', action: () => openOrFocusPanel('search', 'Search') },
      { label: 'Clipboard History', action: () => openOrFocusPanel('clipboard', 'Clipboard History') },
    ],
    Selection: [
      { label: 'Open Symbol Explorer', action: () => openOrFocusPanel('symbols', 'Symbol Explorer') },
      { label: 'Open File Outline', action: () => openOrFocusPanel('outline', 'Outline') },
    ],
    View: [
      { label: 'Command Palette', shortcut: 'Ctrl+Shift+P', action: () => setCommandPaletteOpen(true), dividerAfter: true },
      { label: 'File Explorer', action: () => openOrFocusPanel('explorer', 'File Explorer') },
      { label: 'Problems', action: () => openOrFocusPanel('problems', 'Problems') },
      { label: 'Output', action: () => openOrFocusPanel('output', 'Output') },
      { label: 'Terminal', shortcut: 'Ctrl+`', action: () => openOrFocusPanel('terminal', 'Terminal'), dividerAfter: true },
      {
        label: settings.showActivityBar ? 'Hide Activity Bar' : 'Show Activity Bar',
        action: () => updateSettings({ showActivityBar: !settings.showActivityBar }),
      },
      { label: 'Toggle Dark / Light Theme', action: () => toggleTheme() },
    ],
    Run: [
      { label: 'Compile & Run', shortcut: 'Ctrl+Enter', action: () => runProgram(false) },
      { label: 'Build Only', shortcut: 'Ctrl+Shift+B', action: () => runProgram(true) },
      { label: 'Stop Execution', action: () => stopProgram(), dividerAfter: true },
      { label: 'Compiler Settings', action: () => openOrFocusPanel('compiler', 'Compiler') },
      { label: 'Debugger', action: () => openOrFocusPanel('debugger', 'Debugger') },
    ],
    Tools: [
      { label: 'Snippet Manager', action: () => openOrFocusPanel('snippets', 'Snippet Manager') },
      { label: 'Template Manager', action: () => openOrFocusPanel('templates', 'Template Manager') },
      { label: 'Test Cases', action: () => openOrFocusPanel('test-cases', 'Test Cases') },
      { label: 'Test Runner', action: () => openOrFocusPanel('test-runner', 'Test Runner') },
      { label: 'Diff Viewer', action: () => openOrFocusPanel('diff-viewer', 'Diff Viewer'), dividerAfter: true },
      { label: 'Notes', action: () => openOrFocusPanel('notes', 'Notes') },
      { label: 'Markdown Viewer', action: () => openOrFocusPanel('markdown', 'Markdown Viewer') },
      { label: 'JSON Viewer', action: () => openOrFocusPanel('json', 'JSON Viewer') },
      { label: 'Scratchpad', action: () => openOrFocusPanel('scratchpad', 'Scratchpad'), dividerAfter: true },
      { label: 'Settings', action: () => openOrFocusPanel('settings', 'Settings') },
    ],
    Window: [
      { label: 'Split Editor Right', action: () => splitEditorGroup() },
      { label: 'Save Layout As...', action: () => setSaveLayoutModal(true) },
      { label: 'Reset Layout to Default', action: () => resetLayoutToDefault(), dividerAfter: true },
      ...layouts.map((l) => ({
        label: `Layout: ${l.name}${l.id === activeLayoutId ? ' (Active)' : ''}`,
        action: () => selectLayout(l.id),
      })),
    ],
    Help: [
      { label: 'Keyboard Shortcuts', action: () => openOrFocusPanel('shortcuts', 'Keyboard Shortcut Editor') },
      { label: 'Color Theme Editor', action: () => openOrFocusPanel('theme-editor', 'Color Theme Editor') },
      { label: 'About YuzuCode', action: () => setShowAboutModal(true) },
    ],
  };

  // Command palette items
  const allCommands = useMemo(() => {
    const panelCmds = PANEL_REGISTRY.map((p) => ({
      id: `panel.${p.id}`,
      category: 'Panels',
      title: `Open ${p.name}`,
      run: () => openOrFocusPanel(p.id, p.name),
    }));
    const layoutCmds = layouts.map((l) => ({
      id: `layout.${l.id}`,
      category: 'Layouts',
      title: `Switch to Layout: ${l.name}`,
      run: () => selectLayout(l.id),
    }));
    const actionCmds = [
      { id: 'run.exec', category: 'Run', title: 'Run Program (Ctrl+Enter)', run: () => runProgram(false) },
      { id: 'run.build', category: 'Run', title: 'Build Program (Ctrl+Shift+B)', run: () => runProgram(true) },
      { id: 'run.stop', category: 'Run', title: 'Stop Program', run: () => stopProgram() },
      { id: 'view.split', category: 'Editor', title: 'Split Editor Group', run: () => splitEditorGroup() },
      { id: 'view.theme', category: 'Theme', title: 'Toggle Dark / Light Theme', run: () => toggleTheme() },
      { id: 'layout.save', category: 'Layouts', title: 'Save Current Layout As...', run: () => setSaveLayoutModal(true) },
      { id: 'layout.reset', category: 'Layouts', title: 'Reset Layout to Default', run: () => resetLayoutToDefault() },
      { id: 'layout.undo', category: 'Layouts', title: 'Undo Layout Change', run: () => undoLayout() },
      { id: 'layout.redo', category: 'Layouts', title: 'Redo Layout Change', run: () => redoLayout() },
      { id: 'proj.export', category: 'Project', title: 'Export Project as ZIP', run: () => handleExportZip() },
      { id: 'proj.close', category: 'Project', title: 'Close Project (Return to Start Screen)', run: () => closeProject() },
    ];
    return [...actionCmds, ...panelCmds, ...layoutCmds];
  }, [layouts, settings.theme]);

  const filteredCommands = allCommands.filter(
    (c) =>
      c.title.toLowerCase().includes(paletteQuery.toLowerCase()) ||
      c.category.toLowerCase().includes(paletteQuery.toLowerCase())
  );

  const fileList = nodes.filter((n) => n.type === 'file');
  const filteredFiles = fileList.filter((f) => f.path.toLowerCase().includes(quickOpenQuery.toLowerCase()));

  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = diagnostics.filter((d) => d.severity === 'warning').length;

  const handleFlexModelChange = (model: Model) => {
    const json = model.toJson();
    lastModelSignatureRef.current = JSON.stringify(json);
    if (historyDebounceRef.current) window.clearTimeout(historyDebounceRef.current);
    historyDebounceRef.current = window.setTimeout(() => {
      commitLayoutChange(json, true);
    }, 350);
  };

  const renderTabSetButtons = (tabSetNode: TabSetNode | BorderNode, renderValues: ITabSetRenderValues) => {
    if (!(tabSetNode instanceof TabSetNode)) return;
    const selectedTab = tabSetNode.getSelectedNode();
    if (!(selectedTab instanceof TabNode)) return;
    const component = selectedTab.getComponent();
    if (!component) return;
    const def = getPanelDefinition(component);
    const title = selectedTab.getName();

    if (def?.duplicatable) {
      renderValues.buttons.push(
        <button
          key={`dup-${selectedTab.getId()}`}
          type="button"
          title={`Duplicate ${title}`}
          aria-label={`Duplicate ${title}`}
          onClick={(e) => {
            e.stopPropagation();
            duplicatePanel(component, title);
          }}
          className="p-1 rounded hover:bg-[var(--yuzu-bg-elevated)] text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)]"
        >
          <CopyPlus className="w-3.5 h-3.5" />
        </button>
      );
    }

    if (def?.floatable) {
      renderValues.buttons.push(
        <button
          key={`float-${selectedTab.getId()}`}
          type="button"
          title={`Float ${title}`}
          aria-label={`Float ${title}`}
          onClick={(e) => {
            e.stopPropagation();
            floatPanel(component, title);
            if (selectedTab.isEnableClose()) {
              layoutModelRef.current.doAction(Actions.deleteTab(selectedTab.getId()));
            }
          }}
          className="p-1 rounded hover:bg-[var(--yuzu-bg-elevated)] text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)]"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
      );
    }
  };

  const visibleActivityItems = settings.activityBarOrder.filter((item) => item.visible);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[var(--yuzu-bg-main)] text-[var(--yuzu-text-primary)] select-none">
      {/* Top Bar */}
      <header
        className="h-10 px-2.5 border-b border-[var(--yuzu-border)] bg-[var(--yuzu-bg-secondary)] flex items-center justify-between gap-4 shrink-0 relative z-30"
        onMouseLeave={() => setOpenMenu(null)}
      >
        {/* Left: Logo + Menus */}
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={closeProject}
            title="Return to Start Screen"
            className="flex items-center gap-1.5 px-2 py-1 rounded hover:bg-[var(--yuzu-bg-elevated)] whitespace-nowrap shrink-0"
          >
            <span className="w-5 h-5 rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] flex items-center justify-center">
              <Code2 className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-semibold tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
              {EN_STRINGS.appName}
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-0.5 ml-1" aria-label="Main Menu">
            {Object.keys(menus).map((menuName) => (
              <div key={menuName} className="relative">
                <button
                  type="button"
                  aria-label={`${menuName} menu`}
                  onClick={() => setOpenMenu(openMenu === menuName ? null : menuName)}
                  onMouseEnter={() => {
                    if (openMenu) setOpenMenu(menuName);
                  }}
                  className={`px-2 py-1 text-xs rounded transition-colors whitespace-nowrap ${
                    openMenu === menuName
                      ? 'bg-[var(--yuzu-bg-elevated)] text-[var(--yuzu-text-primary)]'
                      : 'text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)] hover:bg-[var(--yuzu-bg-elevated)]'
                  }`}
                >
                  {menuName}
                </button>
                {openMenu === menuName && (
                  <div className="absolute left-0 top-full mt-0.5 w-60 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-panel)] py-1 z-50 shadow-lg">
                    {menus[menuName].map((item) => (
                      <React.Fragment key={item.label}>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenu(null);
                            item.action();
                          }}
                          className="w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-2 text-[var(--yuzu-text-primary)] hover:bg-[var(--yuzu-bg-elevated)]"
                        >
                          <span className="truncate">{item.label}</span>
                          {item.shortcut && (
                            <span className="text-[11px] font-mono text-[var(--yuzu-text-secondary)] shrink-0">
                              {item.shortcut}
                            </span>
                          )}
                        </button>
                        {item.dividerAfter && <div className="my-1 border-t border-[var(--yuzu-border)]" />}
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </nav>
        </div>

        {/* Right: Run / Stop, Compiler Shortcut, Layout, Theme */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden lg:flex items-center gap-1 border border-[var(--yuzu-border)] rounded bg-[var(--yuzu-bg-main)] px-1.5 py-0.5">
            <select
              aria-label="Select compiler"
              value={compilerOptions.compiler}
              onChange={(e) => updateCompilerOptions({ compiler: e.target.value as CompilerKind })}
              className="bg-transparent text-xs text-[var(--yuzu-text-primary)] focus:outline-none py-0.5"
            >
              <option value="gcc">GCC</option>
              <option value="clang">Clang</option>
            </select>
            <span className="text-[var(--yuzu-border)]">|</span>
            <select
              aria-label="Select C++ standard"
              value={compilerOptions.standard}
              onChange={(e) => updateCompilerOptions({ standard: e.target.value as CppStandard })}
              className="bg-transparent text-xs text-[var(--yuzu-text-primary)] focus:outline-none py-0.5"
            >
              <option value="c++11">C++11</option>
              <option value="c++14">C++14</option>
              <option value="c++17">C++17</option>
              <option value="c++20">C++20</option>
              <option value="c++23">C++23</option>
            </select>
          </div>

          <button
            type="button"
            aria-label={isRunning ? 'Stop Program' : 'Run Program'}
            onClick={() => (isRunning ? stopProgram() : runProgram(false))}
            className={`flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded whitespace-nowrap transition-colors ${
              isRunning
                ? 'bg-[var(--yuzu-error)] text-white'
                : 'bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)] hover:opacity-90'
            }`}
          >
            {isRunning ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
            <span>{isRunning ? EN_STRINGS.actions.stop : EN_STRINGS.actions.run}</span>
          </button>

          <div className="hidden sm:flex items-center gap-1">
            <select
              aria-label="Active workspace layout"
              value={activeLayoutId}
              onChange={(e) => selectLayout(e.target.value)}
              className="px-2 py-1 text-xs rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] text-[var(--yuzu-text-primary)] focus:outline-none"
            >
              {layouts.map((l) => (
                <option key={l.id} value={l.id}>
                  Layout: {l.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={undoLayout}
              disabled={layoutHistoryIndex <= 0}
              title="Undo layout change"
              aria-label="Undo layout change"
              className="p-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)] disabled:opacity-40"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={redoLayout}
              disabled={layoutHistoryIndex >= layoutHistory.length - 1}
              title="Redo layout change"
              aria-label="Redo layout change"
              className="p-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)] disabled:opacity-40"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSaveLayoutModal(true)}
              title="Save current layout"
              aria-label="Save current layout"
              className="p-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)]"
            >
              <Save className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            title="Command Palette (Ctrl+Shift+P)"
            aria-label="Open Command Palette"
            className="p-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)]"
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            title="Toggle Dark / Light theme"
            aria-label="Toggle theme"
            className="p-1.5 rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)] text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)]"
          >
            {settings.theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* Main Body: Activity Bar + FlexLayout Docking Canvas */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {settings.showActivityBar && (
          <aside
            className="w-12 border-r border-[var(--yuzu-border)] bg-[var(--yuzu-bg-secondary)] flex flex-col items-center py-2 gap-1 shrink-0"
            aria-label="Activity Bar"
          >
            {visibleActivityItems.map((item) => (
              <button
                key={item.panelId}
                type="button"
                title={item.label}
                aria-label={`Open ${item.label}`}
                onClick={() => openOrFocusPanel(item.panelId, getPanelDefinition(item.panelId)?.name || item.label)}
                className="w-9 min-h-9 py-1.5 px-1 rounded flex flex-col items-center justify-center gap-0.5 text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)] hover:bg-[var(--yuzu-bg-elevated)] transition-colors"
              >
                <PanelIcon panelId={item.panelId} className="w-4 h-4" />
                {settings.showActivityBarLabels && (
                  <span className="text-[9px] leading-none truncate max-w-full">{item.label}</span>
                )}
              </button>
            ))}

            <div className="mt-auto flex flex-col items-center gap-1">
              <button
                type="button"
                title="Split Editor Right"
                aria-label="Split Editor Right"
                onClick={splitEditorGroup}
                className="w-9 h-9 rounded flex items-center justify-center text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)] hover:bg-[var(--yuzu-bg-elevated)]"
              >
                <Columns className="w-4 h-4" />
              </button>
              <button
                type="button"
                title="Hide Activity Bar"
                aria-label="Hide Activity Bar"
                onClick={() => updateSettings({ showActivityBar: false })}
                className="w-9 h-9 rounded flex items-center justify-center text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)] hover:bg-[var(--yuzu-bg-elevated)]"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>
          </aside>
        )}

        {/* FlexLayout Docking Surface */}
        <main className="flex-1 relative min-w-0 min-h-0" data-testid="docking-workspace">
          <Layout
            ref={layoutInstanceRef}
            model={layoutModelRef.current}
            factory={(node) => {
              const component = node.getComponent() || 'editor';
              const config = node.getConfig() as Record<string, unknown> | undefined;
              return <PanelView panelId={component} config={config} />;
            }}
            onModelChange={handleFlexModelChange}
            onRenderTabSet={renderTabSetButtons}
          />

          {/* In-Viewport Floating Windows Layer */}
          {floatingPanels.map((fp) => (
            <FloatingWindow
              key={fp.instanceId}
              panel={fp}
              onFocus={() => focusFloatingPanel(fp.instanceId)}
              onUpdate={(patch) => updateFloatingPanel(fp.instanceId, patch)}
              onClose={() => closeFloatingPanel(fp.instanceId)}
              onDockBack={() => dockFloatingPanelBack(fp.instanceId)}
            />
          ))}
        </main>
      </div>

      {/* Status Bar */}
      <footer className="h-6 px-3 border-t border-[var(--yuzu-border)] bg-[var(--yuzu-bg-secondary)] text-[11px] text-[var(--yuzu-text-secondary)] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-medium text-[var(--yuzu-text-primary)] truncate">
            {currentProject?.name || 'Workspace'}
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => openOrFocusPanel('compiler', 'Compiler')}
            className="hover:text-[var(--yuzu-text-primary)] whitespace-nowrap"
          >
            {compilerOptions.compiler.toUpperCase()} ({compilerOptions.standard.toUpperCase()} · -{compilerOptions.optimization})
            {compilerCapabilities && !compilerCapabilities.available ? ' [Offline]' : ''}
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => openOrFocusPanel('problems', 'Problems')}
            className="flex items-center gap-2 hover:text-[var(--yuzu-text-primary)] tabular-nums whitespace-nowrap"
          >
            <span className={errorCount > 0 ? 'text-[var(--yuzu-error)] font-medium' : ''}>
              {errorCount} {errorCount === 1 ? 'error' : 'errors'}
            </span>
            <span className={warningCount > 0 ? 'text-[var(--yuzu-warning)] font-medium' : ''}>
              {warningCount} {warningCount === 1 ? 'warning' : 'warnings'}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-3 tabular-nums shrink-0">
          <span>
            Ln {cursorPosition.line}, Col {cursorPosition.column}
          </span>
          <span>
            {settings.editor.insertSpaces ? 'Spaces' : 'Tab'}: {settings.editor.tabSize}
          </span>
          <span>UTF-8</span>
          {!settings.showActivityBar && (
            <button
              type="button"
              onClick={() => updateSettings({ showActivityBar: true })}
              className="underline hover:text-[var(--yuzu-text-primary)]"
            >
              Show Sidebar Icons
            </button>
          )}
        </div>
      </footer>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-9 right-4 z-50 px-3.5 py-2 rounded border text-xs font-medium shadow-md ${
            toast.kind === 'error'
              ? 'border-[var(--yuzu-error)] bg-[var(--yuzu-bg-panel)] text-[var(--yuzu-error)]'
              : toast.kind === 'success'
              ? 'border-[var(--yuzu-success)] bg-[var(--yuzu-bg-panel)] text-[var(--yuzu-success)]'
              : 'border-[var(--yuzu-border)] bg-[var(--yuzu-bg-panel)] text-[var(--yuzu-text-primary)]'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Command Palette Modal */}
      {commandPaletteOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center pt-16 p-4"
          onClick={() => setCommandPaletteOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Command Palette"
        >
          <div
            className="w-full max-w-xl rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-panel)] overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3 py-2 border-b border-[var(--yuzu-border)] flex items-center gap-2">
              <Search className="w-4 h-4 text-[var(--yuzu-text-secondary)]" />
              <input
                type="text"
                autoFocus
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="Type a command, panel, or layout..."
                className="flex-1 bg-transparent text-sm text-[var(--yuzu-text-primary)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(false)}
                aria-label="Close Command Palette"
                className="p-1 text-[var(--yuzu-text-secondary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-[var(--yuzu-border)]">
              {filteredCommands.length === 0 ? (
                <div className="p-4 text-xs text-[var(--yuzu-text-secondary)]">No matching commands.</div>
              ) : (
                filteredCommands.map((cmd) => (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => {
                      setCommandPaletteOpen(false);
                      cmd.run();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-3 hover:bg-[var(--yuzu-bg-elevated)]"
                  >
                    <span className="font-medium text-[var(--yuzu-text-primary)]">{cmd.title}</span>
                    <span className="text-[11px] text-[var(--yuzu-text-secondary)]">{cmd.category}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Quick Open Modal */}
      {quickOpenOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center pt-16 p-4"
          onClick={() => setQuickOpenOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Quick Open File"
        >
          <div
            className="w-full max-w-lg rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-panel)] overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3 py-2 border-b border-[var(--yuzu-border)] flex items-center gap-2">
              <Search className="w-4 h-4 text-[var(--yuzu-text-secondary)]" />
              <input
                type="text"
                autoFocus
                value={quickOpenQuery}
                onChange={(e) => setQuickOpenQuery(e.target.value)}
                placeholder="Open project file by path..."
                className="flex-1 bg-transparent text-sm text-[var(--yuzu-text-primary)] focus:outline-none"
              />
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-[var(--yuzu-border)]">
              {filteredFiles.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    openFileInEditor(f.path);
                    setQuickOpenOpen(false);
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs hover:bg-[var(--yuzu-bg-elevated)] font-mono"
                >
                  {f.path}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Save Layout Modal */}
      {saveLayoutModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Save Layout">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newLayoutName.trim()) return;
              await saveCurrentLayoutAs(newLayoutName);
              setNewLayoutName('');
              setSaveLayoutModal(false);
            }}
            className="w-full max-w-sm rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-panel)] p-5 flex flex-col gap-3"
          >
            <h3 className="text-sm font-semibold">Save Workspace Layout</h3>
            <input
              type="text"
              autoFocus
              required
              value={newLayoutName}
              onChange={(e) => setNewLayoutName(e.target.value)}
              placeholder="e.g. Dual Editor + Tests"
              className="px-3 py-2 text-xs rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-main)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSaveLayoutModal(false)}
                className="px-3 py-1.5 text-xs rounded border border-[var(--yuzu-border)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-medium rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)]"
              >
                Save Layout
              </button>
            </div>
          </form>
        </div>
      )}

      {/* About Modal */}
      {showAboutModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="About YuzuCode">
          <div className="w-full max-w-md rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-panel)] p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{EN_STRINGS.appName} v1.0</h3>
              <button type="button" onClick={() => setShowAboutModal(false)} aria-label="Close About">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--yuzu-text-secondary)] leading-relaxed">
              {EN_STRINGS.tagline} Local-first C++ IDE powered by CodeMirror 6, FlexLayout docking, IndexedDB persistence, and an isolated compiler service adapter.
            </p>
            <div className="flex items-center justify-between pt-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setShowAboutModal(false);
                  handleExportZip();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Backup Project ZIP</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAboutModal(false);
                  resetLayoutToDefault();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Layout</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FloatingWindow({
  panel,
  onFocus,
  onUpdate,
  onClose,
  onDockBack,
}: {
  panel: FloatingPanelState;
  onFocus: () => void;
  onUpdate: (patch: Partial<FloatingPanelState>) => void;
  onClose: () => void;
  onDockBack: () => void;
}) {
  const dragStartRef = useRef<{ mx: number; my: number; x: number; y: number } | null>(null);
  const resizeStartRef = useRef<{ mx: number; my: number; w: number; h: number } | null>(null);

  const startDrag = (e: React.MouseEvent) => {
    if (panel.maximized) return;
    onFocus();
    dragStartRef.current = { mx: e.clientX, my: e.clientY, x: panel.x, y: panel.y };
    const onMove = (ev: MouseEvent) => {
      if (!dragStartRef.current) return;
      onUpdate({
        x: Math.max(0, dragStartRef.current.x + (ev.clientX - dragStartRef.current.mx)),
        y: Math.max(0, dragStartRef.current.y + (ev.clientY - dragStartRef.current.my)),
      });
    };
    const onUp = () => {
      dragStartRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResize = (e: React.MouseEvent) => {
    e.stopPropagation();
    onFocus();
    resizeStartRef.current = { mx: e.clientX, my: e.clientY, w: panel.width, h: panel.height };
    const onMove = (ev: MouseEvent) => {
      if (!resizeStartRef.current) return;
      onUpdate({
        width: Math.max(260, resizeStartRef.current.w + (ev.clientX - resizeStartRef.current.mx)),
        height: Math.max(180, resizeStartRef.current.h + (ev.clientY - resizeStartRef.current.my)),
      });
    };
    const onUp = () => {
      resizeStartRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const style: React.CSSProperties = panel.maximized
    ? { left: 8, top: 8, right: 8, bottom: 8, zIndex: panel.zIndex }
    : {
        left: panel.x,
        top: panel.y,
        width: panel.width,
        height: panel.minimized ? 34 : panel.height,
        zIndex: panel.zIndex,
      };

  return (
    <div
      style={style}
      onMouseDown={onFocus}
      data-testid={`floating-panel-${panel.panelId}`}
      className="absolute rounded border border-[var(--yuzu-border)] bg-[var(--yuzu-bg-panel)] shadow-xl flex flex-col overflow-hidden"
    >
      <div
        onMouseDown={startDrag}
        className="h-8 px-2.5 border-b border-[var(--yuzu-border)] bg-[var(--yuzu-bg-secondary)] flex items-center justify-between gap-2 cursor-move shrink-0"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <PanelIcon panelId={panel.panelId} className="w-3.5 h-3.5 text-[var(--yuzu-accent)] shrink-0" />
          <span className="text-xs font-medium truncate">{panel.title}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0" onMouseDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            title="Dock back into workspace"
            onClick={onDockBack}
            className="px-1.5 py-0.5 text-[11px] rounded border border-[var(--yuzu-border)] hover:bg-[var(--yuzu-bg-elevated)]"
          >
            Dock
          </button>
          <button
            type="button"
            title={panel.minimized ? 'Restore' : 'Minimize'}
            aria-label={panel.minimized ? `Restore ${panel.title}` : `Minimize ${panel.title}`}
            onClick={() => onUpdate({ minimized: !panel.minimized })}
            className="p-1 rounded hover:bg-[var(--yuzu-bg-elevated)] text-[var(--yuzu-text-secondary)]"
          >
            <Minimize2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            title={panel.maximized ? 'Unmaximize' : 'Maximize'}
            aria-label={panel.maximized ? `Unmaximize ${panel.title}` : `Maximize ${panel.title}`}
            onClick={() => onUpdate({ maximized: !panel.maximized, minimized: false })}
            className="p-1 rounded hover:bg-[var(--yuzu-bg-elevated)] text-[var(--yuzu-text-secondary)]"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            title="Close floating window"
            aria-label={`Close ${panel.title}`}
            onClick={onClose}
            className="p-1 rounded hover:bg-[var(--yuzu-error)] hover:text-white text-[var(--yuzu-text-secondary)]"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {!panel.minimized && (
        <div className="flex-1 min-h-0 overflow-hidden">
          <PanelView panelId={panel.panelId} />
        </div>
      )}

      {!panel.minimized && !panel.maximized && (
        <div
          onMouseDown={startResize}
          title="Resize floating panel"
          className="absolute right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize"
          style={{
            background:
              'linear-gradient(135deg, transparent 50%, var(--yuzu-border) 50%)',
          }}
        />
      )}
    </div>
  );
}
