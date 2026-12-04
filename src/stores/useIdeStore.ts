import { create } from 'zustand';
import type { IJsonModel } from 'flexlayout-react';
import {
  DEFAULT_COMPILER_OPTIONS,
  DEFAULT_SETTINGS,
  DEFAULT_SHORTCUTS,
  createBuiltInLayouts,
  createDefaultSnippets,
  createDefaultTemplates,
  getDb,
  loadInitialData,
  loadProjectWorkspace,
  parseProjectZip,
  saveAppState,
} from '../services/storage';
import {
  compileAndRunRemote,
  fetchCompilerCapabilities,
  type CompilerCapabilitiesResponse,
} from '../services/compilerClient';
import { compareOutputs, formatCppSourceSimple, validateLayoutModel } from '../utils/cppTools';
import type {
  ClipboardItem,
  CompilerOptions,
  DiagnosticItem,
  ExecutionResult,
  FloatingPanelState,
  HistoryEntry,
  IdeSettings,
  NoteItem,
  ProjectMeta,
  ProjectNode,
  SavedLayout,
  ShortcutBinding,
  SnippetItem,
  TemplateItem,
  TestCaseItem,
  TestVerdict,
} from '../types/ide';

function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

let activeRunAbortController: AbortController | null = null;

export interface EditorGroupState {
  openFiles: string[];
  activeFile: string | null;
}

export interface BreakpointItem {
  id: string;
  filePath: string;
  line: number;
  condition: string;
  enabled: boolean;
}

export interface WatchItem {
  id: string;
  expr: string;
}

interface LayoutSnapshot {
  model: IJsonModel;
  floatingPanels: FloatingPanelState[];
}

export interface IdeState {
  initialized: boolean;
  screen: 'start' | 'workspace';
  projects: ProjectMeta[];
  currentProject: ProjectMeta | null;
  nodes: ProjectNode[];
  editorGroups: Record<string, EditorGroupState>;
  activeGroupId: string;
  dirtyFiles: Record<string, boolean>;
  cursorPosition: { line: number; column: number };
  pendingJump: { filePath: string; line: number; column: number; nonce: number } | null;
  pendingSnippetInsert: { text: string; nonce: number } | null;

  layouts: SavedLayout[];
  activeLayoutId: string;
  currentModelJson: IJsonModel;
  floatingPanels: FloatingPanelState[];
  layoutHistory: LayoutSnapshot[];
  layoutHistoryIndex: number;
  pendingDockAction: { type: 'open' | 'duplicate' | 'split-editor'; panelId: string; title?: string; nonce: number } | null;

  compilerOptions: CompilerOptions;
  compilerCapabilities: CompilerCapabilitiesResponse | null;
  isRunning: boolean;
  stdinInput: string;
  lastExecution: ExecutionResult | null;
  executionHistory: ExecutionResult[];
  diagnostics: DiagnosticItem[];

  snippets: SnippetItem[];
  templates: TemplateItem[];
  testCases: TestCaseItem[];
  runningTests: boolean;
  selectedDiffPair: { title: string; expected: string; actual: string } | null;
  notes: NoteItem[];
  history: HistoryEntry[];
  scratchpad: string;
  clipboardHistory: ClipboardItem[];
  settings: IdeSettings;
  shortcuts: ShortcutBinding[];

  breakpoints: BreakpointItem[];
  watchExpressions: WatchItem[];

  commandPaletteOpen: boolean;
  quickOpenOpen: boolean;
  toast: { text: string; kind: 'info' | 'success' | 'error' } | null;

  initApp: () => Promise<void>;
  refreshCompilerCapabilities: () => Promise<void>;
  showToast: (text: string, kind?: 'info' | 'success' | 'error') => void;
  clearToast: () => void;

  // Project actions
  createProject: (name: string, description: string, starterTemplateId?: string) => Promise<void>;
  openProject: (projectId: string) => Promise<void>;
  closeProject: () => void;
  deleteProject: (projectId: string) => Promise<void>;
  importZipProject: (file: File) => Promise<void>;
  importFolderFiles: (projectName: string, items: Array<{ path: string; content: string }>) => Promise<void>;
  setMainFile: (filePath: string) => Promise<void>;

  // File Explorer & Editor actions
  createFile: (filePath: string, content?: string) => Promise<void>;
  createFolder: (folderPath: string) => Promise<void>;
  renameNode: (oldPath: string, newName: string) => Promise<void>;
  deleteNode: (targetPath: string) => Promise<void>;
  duplicateFile: (filePath: string) => Promise<void>;
  moveNode: (sourcePath: string, targetFolderPath: string) => Promise<void>;
  openFileInEditor: (filePath: string, groupId?: string) => void;
  closeTabInGroup: (filePath: string, groupId?: string) => void;
  reorderTabsInGroup: (groupId: string, nextOpenFiles: string[]) => void;
  setActiveGroup: (groupId: string) => void;
  updateFileContent: (filePath: string, content: string) => void;
  saveFile: (filePath: string, createHistorySnapshot?: boolean) => Promise<void>;
  saveAllFiles: () => Promise<void>;
  setCursorPosition: (line: number, column: number) => void;
  jumpToLocation: (filePath: string, line: number, column?: number) => void;
  insertSnippetText: (text: string) => void;

  // Docking & Layout actions
  openOrFocusPanel: (panelId: string, title?: string) => void;
  duplicatePanel: (panelId: string, title?: string) => void;
  splitEditorGroup: () => void;
  commitLayoutChange: (modelJson: IJsonModel, recordHistory?: boolean) => void;
  undoLayout: () => void;
  redoLayout: () => void;
  floatPanel: (panelId: string, title: string) => void;
  updateFloatingPanel: (instanceId: string, patch: Partial<FloatingPanelState>) => void;
  focusFloatingPanel: (instanceId: string) => void;
  closeFloatingPanel: (instanceId: string) => void;
  dockFloatingPanelBack: (instanceId: string) => void;
  selectLayout: (layoutId: string) => Promise<void>;
  saveCurrentLayoutAs: (name: string) => Promise<void>;
  renameLayout: (layoutId: string, name: string) => Promise<void>;
  deleteLayout: (layoutId: string) => Promise<void>;
  duplicateLayout: (layoutId: string) => Promise<void>;
  resetLayoutToDefault: () => Promise<void>;
  importLayoutJson: (rawJson: string) => Promise<void>;

  // Execution & Compiler
  updateCompilerOptions: (patch: Partial<CompilerOptions>) => void;
  setStdinInput: (stdin: string) => void;
  runProgram: (compileOnly?: boolean) => Promise<void>;
  stopProgram: () => void;
  clearExecutionOutput: () => void;
  clearDiagnostics: () => void;

  // Test Cases & Runner
  createTestCase: (tc: Omit<TestCaseItem, 'id' | 'projectId'>) => Promise<void>;
  updateTestCase: (id: string, patch: Partial<TestCaseItem>) => Promise<void>;
  deleteTestCase: (id: string) => Promise<void>;
  duplicateTestCase: (id: string) => Promise<void>;
  runTestCase: (id: string) => Promise<void>;
  runAllEnabledTests: () => Promise<void>;
  setSelectedDiffPair: (pair: { title: string; expected: string; actual: string } | null) => void;

  // Snippets, Templates, Notes, History, Scratchpad, Clipboard
  saveSnippet: (snippet: SnippetItem) => Promise<void>;
  deleteSnippet: (id: string) => Promise<void>;
  importSnippets: (items: SnippetItem[]) => Promise<void>;
  saveTemplate: (tpl: TemplateItem) => Promise<void>;
  deleteTemplate: (id: string) => Promise<void>;
  createFileFromTemplate: (tplId: string, targetPath: string) => Promise<void>;
  saveNote: (note: NoteItem) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  restoreHistoryEntry: (entryId: string) => Promise<void>;
  cleanupHistory: () => Promise<void>;
  setScratchpad: (text: string) => void;
  addClipboardItem: (text: string, sourceFile?: string) => void;
  clearClipboardHistory: () => void;

  // Settings, Shortcuts, Debugger UI state, Palettes
  updateSettings: (patch: Partial<IdeSettings>) => void;
  updateShortcut: (id: string, keys: string) => void;
  resetShortcuts: () => void;
  toggleBreakpoint: (filePath: string, line: number) => void;
  removeBreakpoint: (id: string) => void;
  addWatchExpression: (expr: string) => void;
  removeWatchExpression: (id: string) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setQuickOpenOpen: (open: boolean) => void;
}

function applyThemeToDocument(settings: IdeSettings) {
  if (typeof document === 'undefined') return;
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
  const resolvedDark = settings.theme === 'dark' || (settings.theme === 'system' && prefersDark);
  const root = document.documentElement;
  root.classList.toggle('dark', resolvedDark);
  root.style.setProperty('--yuzu-accent', resolvedDark ? settings.palette.darkAccent : settings.palette.lightAccent);
}

export const useIdeStore = create<IdeState>((set, get) => ({
  initialized: false,
  screen: 'start',
  projects: [],
  currentProject: null,
  nodes: [],
  editorGroups: { 'group-1': { openFiles: [], activeFile: null } },
  activeGroupId: 'group-1',
  dirtyFiles: {},
  cursorPosition: { line: 1, column: 1 },
  pendingJump: null,
  pendingSnippetInsert: null,

  layouts: createBuiltInLayouts(),
  activeLayoutId: 'layout-default',
  currentModelJson: createBuiltInLayouts()[0].model,
  floatingPanels: [],
  layoutHistory: [{ model: createBuiltInLayouts()[0].model, floatingPanels: [] }],
  layoutHistoryIndex: 0,
  pendingDockAction: null,

  compilerOptions: DEFAULT_COMPILER_OPTIONS,
  compilerCapabilities: null,
  isRunning: false,
  stdinInput: '',
  lastExecution: null,
  executionHistory: [],
  diagnostics: [],

  snippets: createDefaultSnippets(),
  templates: createDefaultTemplates(),
  testCases: [],
  runningTests: false,
  selectedDiffPair: null,
  notes: [],
  history: [],
  scratchpad: '',
  clipboardHistory: [],
  settings: DEFAULT_SETTINGS,
  shortcuts: DEFAULT_SHORTCUTS,

  breakpoints: [],
  watchExpressions: [],

  commandPaletteOpen: false,
  quickOpenOpen: false,
  toast: null,

  initApp: async () => {
    if (get().initialized) return;
    try {
      const data = await loadInitialData();
      const activeLayout = data.layouts.find((l) => l.id === data.activeLayoutId) || data.layouts[0];
      const safeModel = validateLayoutModel(activeLayout?.model)
        ? activeLayout.model
        : createBuiltInLayouts()[0].model;
      applyThemeToDocument(data.settings);

      set({
        initialized: true,
        projects: data.projects,
        layouts: data.layouts,
        activeLayoutId: activeLayout?.id || 'layout-default',
        currentModelJson: safeModel,
        floatingPanels: activeLayout?.floatingPanels || [],
        layoutHistory: [{ model: safeModel, floatingPanels: activeLayout?.floatingPanels || [] }],
        layoutHistoryIndex: 0,
        snippets: data.snippets,
        templates: data.templates,
        settings: data.settings,
        shortcuts: data.shortcuts,
        scratchpad: data.scratchpad,
        clipboardHistory: data.clipboardHistory,
        compilerOptions: data.compilerOptions,
      });

      get().refreshCompilerCapabilities();

      // Only skip Start Screen when ?autostart=1 is explicitly provided for automated checks
      if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1') {
        if (data.projects.length > 0) {
          await get().openProject(data.projects[0].id);
        } else {
          await get().createProject('QuickStart C++', 'Starter C++20 workspace', 'tpl-hello');
        }
      }
    } catch (err) {
      console.error('Initialization failed:', err);
      set({ initialized: true });
      get().showToast('Local IndexedDB initialization warning: using in-memory session.', 'error');
    }
  },

  refreshCompilerCapabilities: async () => {
    const caps = await fetchCompilerCapabilities();
    set({ compilerCapabilities: caps });
  },

  showToast: (text, kind = 'info') => {
    set({ toast: { text, kind } });
    setTimeout(() => {
      if (get().toast?.text === text) {
        set({ toast: null });
      }
    }, 3600);
  },

  clearToast: () => set({ toast: null }),

  createProject: async (name, description, starterTemplateId = 'tpl-hello') => {
    const cleanName = name.trim() || 'Untitled C++ Project';
    const now = Date.now();
    const projectId = uid('proj');
    const tpl = get().templates.find((t) => t.id === starterTemplateId) || get().templates[0];
    const mainFilename = tpl?.defaultFilename || 'main.cpp';

    const meta: ProjectMeta = {
      id: projectId,
      name: cleanName,
      description: description.trim() || 'C++ workspace',
      mainFile: mainFilename,
      createdAt: now,
      updatedAt: now,
      lastOpenedAt: now,
    };

    const initialFiles: ProjectNode[] = [
      {
        id: uid('file'),
        projectId,
        name: mainFilename,
        path: mainFilename,
        parentPath: '',
        type: 'file',
        content:
          tpl?.content ||
          `#include <iostream>\n\nint main() {\n  std::cout << "Hello from YuzuCode!\\n";\n  return 0;\n}\n`,
        updatedAt: now,
      },
      {
        id: uid('file'),
        projectId,
        name: 'README.md',
        path: 'README.md',
        parentPath: '',
        type: 'file',
        content: `# ${cleanName}\n\n${meta.description}\n`,
        updatedAt: now,
      },
    ];

    const starterTest: TestCaseItem = {
      id: uid('tc'),
      projectId,
      name: 'Sample Case 1',
      group: 'Samples',
      input: 'YuzuCode\n',
      expectedOutput: starterTemplateId === 'tpl-cp' ? '' : 'Hello, YuzuCode!\n',
      enabled: true,
    };

    const starterNote: NoteItem = {
      id: uid('note'),
      projectId,
      title: 'Project Notes',
      folder: 'General',
      content: `Notes for ${cleanName}\n- Main file: ${mainFilename}\n`,
      updatedAt: now,
    };

    const db = await getDb();
    await db.put('projects', meta);
    for (const node of initialFiles) await db.put('files', node);
    await db.put('testCases', starterTest);
    await db.put('notes', starterNote);

    set((state) => ({
      projects: [meta, ...state.projects],
    }));

    await get().openProject(projectId);
  },

  openProject: async (projectId) => {
    const db = await getDb();
    const project = (await db.get('projects', projectId)) as ProjectMeta | undefined;
    if (!project) {
      get().showToast('Project not found in local storage.', 'error');
      return;
    }

    const updatedMeta: ProjectMeta = { ...project, lastOpenedAt: Date.now() };
    await db.put('projects', updatedMeta);

    const ws = await loadProjectWorkspace(projectId);
    const defaultFile =
      ws.files.find((f) => f.type === 'file' && f.path === updatedMeta.mainFile)?.path ||
      ws.files.find((f) => f.type === 'file')?.path ||
      null;

    const layoutTarget = get().settings.restoreLastLayout
      ? get().layouts.find((l) => l.id === get().activeLayoutId) || get().layouts[0]
      : get().layouts[0];
    const safeModel = validateLayoutModel(layoutTarget?.model)
      ? layoutTarget.model
      : createBuiltInLayouts()[0].model;

    set((state) => ({
      screen: 'workspace',
      currentProject: updatedMeta,
      projects: [updatedMeta, ...state.projects.filter((p) => p.id !== projectId)],
      nodes: ws.files,
      testCases: ws.testCases,
      notes: ws.notes,
      history: ws.history,
      editorGroups: {
        'group-1': {
          openFiles: defaultFile ? [defaultFile] : [],
          activeFile: defaultFile,
        },
      },
      activeGroupId: 'group-1',
      dirtyFiles: {},
      diagnostics: [],
      lastExecution: null,
      currentModelJson: safeModel,
      floatingPanels: layoutTarget?.floatingPanels || [],
      layoutHistory: [{ model: safeModel, floatingPanels: layoutTarget?.floatingPanels || [] }],
      layoutHistoryIndex: 0,
    }));
  },

  closeProject: () => {
    set({
      screen: 'start',
      currentProject: null,
      nodes: [],
      diagnostics: [],
      lastExecution: null,
    });
  },

  deleteProject: async (projectId) => {
    const db = await getDb();
    await db.delete('projects', projectId);
    const ws = await loadProjectWorkspace(projectId);
    const txFiles = db.transaction('files', 'readwrite');
    await Promise.all(ws.files.map((f) => txFiles.store.delete(f.id)));
    await txFiles.done;
    const txTc = db.transaction('testCases', 'readwrite');
    await Promise.all(ws.testCases.map((t) => txTc.store.delete(t.id)));
    await txTc.done;
    const txNotes = db.transaction('notes', 'readwrite');
    await Promise.all(ws.notes.map((n) => txNotes.store.delete(n.id)));
    await txNotes.done;
    const txHist = db.transaction('history', 'readwrite');
    await Promise.all(ws.history.map((h) => txHist.store.delete(h.id)));
    await txHist.done;

    set((state) => ({
      projects: state.projects.filter((p) => p.id !== projectId),
    }));
    get().showToast('Project deleted from local browser storage.', 'info');
  },

  importZipProject: async (file) => {
    const parsed = await parseProjectZip(file);
    const now = Date.now();
    const projectId = uid('proj');
    const meta: ProjectMeta = {
      id: projectId,
      name: parsed.name,
      description: parsed.description,
      mainFile: parsed.mainFile,
      createdAt: now,
      updatedAt: now,
      lastOpenedAt: now,
    };

    const folderSet = new Set<string>();
    const nodes: ProjectNode[] = [];
    for (const item of parsed.files) {
      const parts = item.path.split('/');
      for (let i = 1; i < parts.length; i++) {
        folderSet.add(parts.slice(0, i).join('/'));
      }
      if (item.type === 'folder') {
        folderSet.add(item.path);
      } else {
        const parentPath = parts.slice(0, -1).join('/');
        nodes.push({
          id: uid('file'),
          projectId,
          name: parts[parts.length - 1],
          path: item.path,
          parentPath,
          type: 'file',
          content: item.content,
          updatedAt: now,
        });
      }
    }

    for (const folderPath of folderSet) {
      const parts = folderPath.split('/');
      nodes.push({
        id: uid('dir'),
        projectId,
        name: parts[parts.length - 1],
        path: folderPath,
        parentPath: parts.slice(0, -1).join('/'),
        type: 'folder',
        content: '',
        updatedAt: now,
      });
    }

    const db = await getDb();
    await db.put('projects', meta);
    const tx = db.transaction('files', 'readwrite');
    await Promise.all(nodes.map((n) => tx.store.put(n)));
    await tx.done;

    set((state) => ({ projects: [meta, ...state.projects] }));
    await get().openProject(projectId);
    get().showToast(`Imported "${meta.name}" (${nodes.filter((n) => n.type === 'file').length} files).`, 'success');
  },

  importFolderFiles: async (projectName, items) => {
    const now = Date.now();
    const projectId = uid('proj');
    const firstCpp = items.find((i) => /\.(cpp|cc|cxx)$/.test(i.path))?.path || items[0]?.path || 'main.cpp';
    const meta: ProjectMeta = {
      id: projectId,
      name: projectName || 'Local Folder Project',
      description: 'Imported from local folder',
      mainFile: firstCpp,
      createdAt: now,
      updatedAt: now,
      lastOpenedAt: now,
    };
    const folderSet = new Set<string>();
    const nodes: ProjectNode[] = [];
    for (const item of items) {
      const cleanPath = item.path.replace(/\\/g, '/').replace(/^\/+/, '');
      const parts = cleanPath.split('/');
      for (let i = 1; i < parts.length; i++) {
        folderSet.add(parts.slice(0, i).join('/'));
      }
      nodes.push({
        id: uid('file'),
        projectId,
        name: parts[parts.length - 1],
        path: cleanPath,
        parentPath: parts.slice(0, -1).join('/'),
        type: 'file',
        content: item.content,
        updatedAt: now,
      });
    }
    for (const folderPath of folderSet) {
      const parts = folderPath.split('/');
      nodes.push({
        id: uid('dir'),
        projectId,
        name: parts[parts.length - 1],
        path: folderPath,
        parentPath: parts.slice(0, -1).join('/'),
        type: 'folder',
        content: '',
        updatedAt: now,
      });
    }
    const db = await getDb();
    await db.put('projects', meta);
    const tx = db.transaction('files', 'readwrite');
    await Promise.all(nodes.map((n) => tx.store.put(n)));
    await tx.done;
    set((state) => ({ projects: [meta, ...state.projects] }));
    await get().openProject(projectId);
  },

  setMainFile: async (filePath) => {
    const proj = get().currentProject;
    if (!proj) return;
    const updated = { ...proj, mainFile: filePath, updatedAt: Date.now() };
    const db = await getDb();
    await db.put('projects', updated);
    set((state) => ({
      currentProject: updated,
      projects: state.projects.map((p) => (p.id === updated.id ? updated : p)),
    }));
    get().showToast(`Main entrypoint set to ${filePath}`, 'info');
  },

  createFile: async (filePath, content = '') => {
    const proj = get().currentProject;
    if (!proj) return;
    const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalized || get().nodes.some((n) => n.path === normalized)) {
      get().showToast(`File "${normalized}" already exists or is invalid.`, 'error');
      return;
    }
    const parts = normalized.split('/');
    const parentPath = parts.slice(0, -1).join('/');
    const now = Date.now();
    const newNode: ProjectNode = {
      id: uid('file'),
      projectId: proj.id,
      name: parts[parts.length - 1],
      path: normalized,
      parentPath,
      type: 'file',
      content,
      updatedAt: now,
    };
    const db = await getDb();
    await db.put('files', newNode);
    set((state) => ({ nodes: [...state.nodes, newNode] }));
    get().openFileInEditor(normalized);
  },

  createFolder: async (folderPath) => {
    const proj = get().currentProject;
    if (!proj) return;
    const normalized = folderPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!normalized || get().nodes.some((n) => n.path === normalized)) return;
    const parts = normalized.split('/');
    const newFolder: ProjectNode = {
      id: uid('dir'),
      projectId: proj.id,
      name: parts[parts.length - 1],
      path: normalized,
      parentPath: parts.slice(0, -1).join('/'),
      type: 'folder',
      content: '',
      updatedAt: Date.now(),
    };
    const db = await getDb();
    await db.put('files', newFolder);
    set((state) => ({ nodes: [...state.nodes, newFolder] }));
  },

  renameNode: async (oldPath, newName) => {
    const cleanName = newName.trim().replace(/[\\/]/g, '');
    if (!cleanName) return;
    const target = get().nodes.find((n) => n.path === oldPath);
    if (!target) return;
    const newPath = target.parentPath ? `${target.parentPath}/${cleanName}` : cleanName;
    if (get().nodes.some((n) => n.path === newPath)) {
      get().showToast(`"${newPath}" already exists.`, 'error');
      return;
    }
    const db = await getDb();
    const nextNodes = get().nodes.map((node) => {
      if (node.path === oldPath) {
        return { ...node, name: cleanName, path: newPath, updatedAt: Date.now() };
      }
      if (target.type === 'folder' && node.path.startsWith(`${oldPath}/`)) {
        const suffix = node.path.slice(oldPath.length);
        const updatedPath = `${newPath}${suffix}`;
        const updatedParent = updatedPath.split('/').slice(0, -1).join('/');
        return { ...node, path: updatedPath, parentPath: updatedParent, updatedAt: Date.now() };
      }
      return node;
    });
    const tx = db.transaction('files', 'readwrite');
    await Promise.all(nextNodes.map((n) => tx.store.put(n)));
    await tx.done;

    set((state) => {
      const nextGroups = { ...state.editorGroups };
      for (const gid of Object.keys(nextGroups)) {
        const g = nextGroups[gid];
        nextGroups[gid] = {
          openFiles: g.openFiles.map((f) => (f === oldPath ? newPath : target.type === 'folder' && f.startsWith(`${oldPath}/`) ? `${newPath}${f.slice(oldPath.length)}` : f)),
          activeFile:
            g.activeFile === oldPath
              ? newPath
              : target.type === 'folder' && g.activeFile?.startsWith(`${oldPath}/`)
              ? `${newPath}${g.activeFile.slice(oldPath.length)}`
              : g.activeFile,
        };
      }
      return { nodes: nextNodes, editorGroups: nextGroups };
    });
  },

  deleteNode: async (targetPath) => {
    const target = get().nodes.find((n) => n.path === targetPath);
    if (!target) return;
    const removed = get().nodes.filter(
      (n) => n.path === targetPath || (target.type === 'folder' && n.path.startsWith(`${targetPath}/`))
    );
    const db = await getDb();
    const tx = db.transaction('files', 'readwrite');
    await Promise.all(removed.map((n) => tx.store.delete(n.id)));
    await tx.done;

    const removedPaths = new Set(removed.map((r) => r.path));
    set((state) => {
      const nextGroups = { ...state.editorGroups };
      for (const gid of Object.keys(nextGroups)) {
        const g = nextGroups[gid];
        const remaining = g.openFiles.filter((f) => !removedPaths.has(f));
        nextGroups[gid] = {
          openFiles: remaining,
          activeFile: g.activeFile && removedPaths.has(g.activeFile) ? remaining[0] || null : g.activeFile,
        };
      }
      return {
        nodes: state.nodes.filter((n) => !removedPaths.has(n.path)),
        editorGroups: nextGroups,
      };
    });
  },

  duplicateFile: async (filePath) => {
    const node = get().nodes.find((n) => n.type === 'file' && n.path === filePath);
    if (!node) return;
    const dotIdx = node.name.lastIndexOf('.');
    const base = dotIdx > 0 ? node.name.slice(0, dotIdx) : node.name;
    const ext = dotIdx > 0 ? node.name.slice(dotIdx) : '';
    let copyIdx = 1;
    let candidateName = `${base}_copy${ext}`;
    let candidatePath = node.parentPath ? `${node.parentPath}/${candidateName}` : candidateName;
    while (get().nodes.some((n) => n.path === candidatePath)) {
      copyIdx++;
      candidateName = `${base}_copy${copyIdx}${ext}`;
      candidatePath = node.parentPath ? `${node.parentPath}/${candidateName}` : candidateName;
    }
    await get().createFile(candidatePath, node.content);
  },

  moveNode: async (sourcePath, targetFolderPath) => {
    const source = get().nodes.find((n) => n.path === sourcePath);
    if (!source) return;
    if (source.type === 'folder' && (targetFolderPath === sourcePath || targetFolderPath.startsWith(`${sourcePath}/`))) {
      return;
    }
    const newPath = targetFolderPath ? `${targetFolderPath}/${source.name}` : source.name;
    if (newPath === sourcePath || get().nodes.some((n) => n.path === newPath)) return;

    const db = await getDb();
    const nextNodes = get().nodes.map((node) => {
      if (node.path === sourcePath) {
        return { ...node, path: newPath, parentPath: targetFolderPath, updatedAt: Date.now() };
      }
      if (source.type === 'folder' && node.path.startsWith(`${sourcePath}/`)) {
        const updatedPath = `${newPath}${node.path.slice(sourcePath.length)}`;
        return {
          ...node,
          path: updatedPath,
          parentPath: updatedPath.split('/').slice(0, -1).join('/'),
          updatedAt: Date.now(),
        };
      }
      return node;
    });

    const tx = db.transaction('files', 'readwrite');
    await Promise.all(nextNodes.map((n) => tx.store.put(n)));
    await tx.done;

    set((state) => {
      const nextGroups = { ...state.editorGroups };
      for (const gid of Object.keys(nextGroups)) {
        const g = nextGroups[gid];
        nextGroups[gid] = {
          openFiles: g.openFiles.map((f) => (f === sourcePath ? newPath : f)),
          activeFile: g.activeFile === sourcePath ? newPath : g.activeFile,
        };
      }
      return { nodes: nextNodes, editorGroups: nextGroups };
    });
  },

  openFileInEditor: (filePath, groupId) => {
    const gid = groupId || get().activeGroupId || 'group-1';
    set((state) => {
      const existing = state.editorGroups[gid] || { openFiles: [], activeFile: null };
      const openFiles = existing.openFiles.includes(filePath)
        ? existing.openFiles
        : [...existing.openFiles, filePath];
      return {
        activeGroupId: gid,
        editorGroups: {
          ...state.editorGroups,
          [gid]: { openFiles, activeFile: filePath },
        },
      };
    });
  },

  closeTabInGroup: (filePath, groupId) => {
    const gid = groupId || get().activeGroupId;
    set((state) => {
      const g = state.editorGroups[gid];
      if (!g) return state;
      const idx = g.openFiles.indexOf(filePath);
      const nextOpen = g.openFiles.filter((f) => f !== filePath);
      const nextActive =
        g.activeFile === filePath ? nextOpen[Math.min(idx, nextOpen.length - 1)] || null : g.activeFile;
      return {
        editorGroups: {
          ...state.editorGroups,
          [gid]: { openFiles: nextOpen, activeFile: nextActive },
        },
      };
    });
  },

  reorderTabsInGroup: (groupId, nextOpenFiles) => {
    set((state) => {
      const g = state.editorGroups[groupId];
      if (!g) return state;
      return {
        editorGroups: {
          ...state.editorGroups,
          [groupId]: { ...g, openFiles: nextOpenFiles },
        },
      };
    });
  },

  setActiveGroup: (groupId) => set({ activeGroupId: groupId }),

  updateFileContent: (filePath, content) => {
    set((state) => ({
      nodes: state.nodes.map((n) =>
        n.type === 'file' && n.path === filePath ? { ...n, content, updatedAt: Date.now() } : n
      ),
      dirtyFiles: { ...state.dirtyFiles, [filePath]: true },
    }));
    if (get().settings.editor.autoSave) {
      get().saveFile(filePath, false);
    }
  },

  saveFile: async (filePath, createHistorySnapshot = true) => {
    const node = get().nodes.find((n) => n.type === 'file' && n.path === filePath);
    const proj = get().currentProject;
    if (!node || !proj) return;

    let finalNode = node;
    if (get().settings.editor.autoFormatOnSave && /\.(cpp|cc|cxx|h|hpp)$/.test(filePath)) {
      const formatted = formatCppSourceSimple(node.content, get().settings.editor.tabSize);
      if (formatted !== node.content) {
        finalNode = { ...node, content: formatted, updatedAt: Date.now() };
        set((state) => ({
          nodes: state.nodes.map((n) => (n.id === finalNode.id ? finalNode : n)),
        }));
      }
    }

    const db = await getDb();
    await db.put('files', finalNode);
    set((state) => {
      const nextDirty = { ...state.dirtyFiles };
      delete nextDirty[filePath];
      return { dirtyFiles: nextDirty };
    });

    if (createHistorySnapshot) {
      const entry: HistoryEntry = {
        id: uid('hist'),
        projectId: proj.id,
        kind: 'snapshot',
        label: `Saved ${filePath}`,
        filePath,
        codeSnapshot: finalNode.content,
        summary: `${finalNode.content.split('\n').length} lines`,
        timestamp: Date.now(),
      };
      await db.put('history', entry);
      set((state) => ({ history: [entry, ...state.history] }));
      await get().cleanupHistory();
    }
  },

  saveAllFiles: async () => {
    const dirtyPaths = Object.keys(get().dirtyFiles);
    for (const p of dirtyPaths) {
      await get().saveFile(p, true);
    }
    get().showToast('All files saved locally.', 'success');
  },

  setCursorPosition: (line, column) => set({ cursorPosition: { line, column } }),

  jumpToLocation: (filePath, line, column = 1) => {
    const cleanPath = filePath.replace(/^\.\//, '');
    const match = get().nodes.find((n) => n.type === 'file' && (n.path === cleanPath || n.name === cleanPath));
    const targetPath = match ? match.path : get().currentProject?.mainFile || cleanPath;
    get().openFileInEditor(targetPath);
    set({ pendingJump: { filePath: targetPath, line, column, nonce: Date.now() } });
  },

  insertSnippetText: (text) => {
    set({ pendingSnippetInsert: { text, nonce: Date.now() } });
  },

  openOrFocusPanel: (panelId, title) => {
    // If panel is floating, un-minimize and focus it
    const floating = get().floatingPanels.find((f) => f.panelId === panelId);
    if (floating) {
      get().updateFloatingPanel(floating.instanceId, { minimized: false });
      get().focusFloatingPanel(floating.instanceId);
      return;
    }
    set({ pendingDockAction: { type: 'open', panelId, title, nonce: Date.now() } });
  },

  duplicatePanel: (panelId, title) => {
    set({ pendingDockAction: { type: 'duplicate', panelId, title, nonce: Date.now() } });
  },

  splitEditorGroup: () => {
    const nextGroupId = `group-${Object.keys(get().editorGroups).length + 1}`;
    const currentActive = get().editorGroups[get().activeGroupId]?.activeFile || null;
    set((state) => ({
      editorGroups: {
        ...state.editorGroups,
        [nextGroupId]: {
          openFiles: currentActive ? [currentActive] : [],
          activeFile: currentActive,
        },
      },
      pendingDockAction: { type: 'split-editor', panelId: 'editor', title: `Code Editor (${nextGroupId})`, nonce: Date.now() },
    }));
  },

  commitLayoutChange: (modelJson, recordHistory = true) => {
    const prev = get().currentModelJson;
    const prevStr = JSON.stringify(prev);
    const nextStr = JSON.stringify(modelJson);
    if (prevStr === nextStr) return;

    set((state) => {
      let nextHistory = state.layoutHistory;
      let nextIndex = state.layoutHistoryIndex;
      if (recordHistory) {
        nextHistory = state.layoutHistory.slice(0, state.layoutHistoryIndex + 1);
        nextHistory.push({ model: modelJson, floatingPanels: state.floatingPanels });
        if (nextHistory.length > 35) nextHistory = nextHistory.slice(nextHistory.length - 35);
        nextIndex = nextHistory.length - 1;
      }
      return {
        currentModelJson: modelJson,
        layoutHistory: nextHistory,
        layoutHistoryIndex: nextIndex,
      };
    });

    // Persist active custom layout automatically
    const activeId = get().activeLayoutId;
    const activeLayout = get().layouts.find((l) => l.id === activeId);
    if (activeLayout) {
      const updated: SavedLayout = {
        ...activeLayout,
        model: modelJson,
        floatingPanels: get().floatingPanels,
        updatedAt: Date.now(),
      };
      getDb().then((db) => db.put('layouts', updated));
      set((state) => ({
        layouts: state.layouts.map((l) => (l.id === activeId ? updated : l)),
      }));
    }
  },

  undoLayout: () => {
    const { layoutHistoryIndex, layoutHistory } = get();
    if (layoutHistoryIndex <= 0) return;
    const nextIndex = layoutHistoryIndex - 1;
    const snap = layoutHistory[nextIndex];
    set({
      layoutHistoryIndex: nextIndex,
      currentModelJson: snap.model,
      floatingPanels: snap.floatingPanels,
    });
  },

  redoLayout: () => {
    const { layoutHistoryIndex, layoutHistory } = get();
    if (layoutHistoryIndex >= layoutHistory.length - 1) return;
    const nextIndex = layoutHistoryIndex + 1;
    const snap = layoutHistory[nextIndex];
    set({
      layoutHistoryIndex: nextIndex,
      currentModelJson: snap.model,
      floatingPanels: snap.floatingPanels,
    });
  },

  floatPanel: (panelId, title) => {
    const maxZ = get().floatingPanels.reduce((m, p) => Math.max(m, p.zIndex), 40);
    const offset = (get().floatingPanels.length % 5) * 28;
    const instance: FloatingPanelState = {
      instanceId: uid('float'),
      panelId,
      title,
      x: 160 + offset,
      y: 96 + offset,
      width: 520,
      height: 380,
      minimized: false,
      maximized: false,
      zIndex: maxZ + 1,
    };
    set((state) => ({
      floatingPanels: [...state.floatingPanels, instance],
    }));
  },

  updateFloatingPanel: (instanceId, patch) => {
    set((state) => ({
      floatingPanels: state.floatingPanels.map((p) => (p.instanceId === instanceId ? { ...p, ...patch } : p)),
    }));
  },

  focusFloatingPanel: (instanceId) => {
    const maxZ = get().floatingPanels.reduce((m, p) => Math.max(m, p.zIndex), 40);
    set((state) => ({
      floatingPanels: state.floatingPanels.map((p) => (p.instanceId === instanceId ? { ...p, zIndex: maxZ + 1 } : p)),
    }));
  },

  closeFloatingPanel: (instanceId) => {
    set((state) => ({
      floatingPanels: state.floatingPanels.filter((p) => p.instanceId !== instanceId),
    }));
  },

  dockFloatingPanelBack: (instanceId) => {
    const panel = get().floatingPanels.find((p) => p.instanceId === instanceId);
    if (!panel) return;
    set((state) => ({
      floatingPanels: state.floatingPanels.filter((p) => p.instanceId !== instanceId),
      pendingDockAction: { type: 'open', panelId: panel.panelId, title: panel.title, nonce: Date.now() },
    }));
  },

  selectLayout: async (layoutId) => {
    const target = get().layouts.find((l) => l.id === layoutId);
    if (!target) return;
    const safeModel = validateLayoutModel(target.model) ? target.model : createBuiltInLayouts()[0].model;
    await saveAppState('activeLayoutId', layoutId);
    set((state) => ({
      activeLayoutId: layoutId,
      currentModelJson: safeModel,
      floatingPanels: target.floatingPanels || [],
      layoutHistory: [...state.layoutHistory.slice(0, state.layoutHistoryIndex + 1), { model: safeModel, floatingPanels: target.floatingPanels || [] }],
      layoutHistoryIndex: state.layoutHistoryIndex + 1,
    }));
    get().showToast(`Switched to "${target.name}" layout.`, 'info');
  },

  saveCurrentLayoutAs: async (name) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const newLayout: SavedLayout = {
      id: uid('layout'),
      name: cleanName,
      builtIn: false,
      model: get().currentModelJson,
      floatingPanels: get().floatingPanels,
      updatedAt: Date.now(),
    };
    const db = await getDb();
    await db.put('layouts', newLayout);
    await saveAppState('activeLayoutId', newLayout.id);
    set((state) => ({
      layouts: [...state.layouts, newLayout],
      activeLayoutId: newLayout.id,
    }));
    get().showToast(`Saved layout "${cleanName}".`, 'success');
  },

  renameLayout: async (layoutId, name) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const target = get().layouts.find((l) => l.id === layoutId);
    if (!target) return;
    const updated = { ...target, name: cleanName, updatedAt: Date.now() };
    const db = await getDb();
    await db.put('layouts', updated);
    set((state) => ({
      layouts: state.layouts.map((l) => (l.id === layoutId ? updated : l)),
    }));
  },

  deleteLayout: async (layoutId) => {
    const target = get().layouts.find((l) => l.id === layoutId);
    if (!target || target.builtIn) return;
    const db = await getDb();
    await db.delete('layouts', layoutId);
    const remaining = get().layouts.filter((l) => l.id !== layoutId);
    set({ layouts: remaining });
    if (get().activeLayoutId === layoutId && remaining[0]) {
      await get().selectLayout(remaining[0].id);
    }
  },

  duplicateLayout: async (layoutId) => {
    const target = get().layouts.find((l) => l.id === layoutId);
    if (!target) return;
    const copy: SavedLayout = {
      id: uid('layout'),
      name: `${target.name} Copy`,
      builtIn: false,
      model: JSON.parse(JSON.stringify(target.model)),
      floatingPanels: JSON.parse(JSON.stringify(target.floatingPanels || [])),
      updatedAt: Date.now(),
    };
    const db = await getDb();
    await db.put('layouts', copy);
    set((state) => ({ layouts: [...state.layouts, copy] }));
  },

  resetLayoutToDefault: async () => {
    const freshBuiltIns = createBuiltInLayouts();
    const defaultLayout = freshBuiltIns[0];
    const db = await getDb();
    await db.put('layouts', defaultLayout);
    await saveAppState('activeLayoutId', defaultLayout.id);
    set((state) => ({
      layouts: state.layouts.map((l) => (l.id === defaultLayout.id ? defaultLayout : l)),
      activeLayoutId: defaultLayout.id,
      currentModelJson: defaultLayout.model,
      floatingPanels: [],
      layoutHistory: [{ model: defaultLayout.model, floatingPanels: [] }],
      layoutHistoryIndex: 0,
    }));
    get().showToast('Workspace layout reset to Default.', 'info');
  },

  importLayoutJson: async (rawJson) => {
    const parsed = JSON.parse(rawJson) as Partial<SavedLayout>;
    if (!validateLayoutModel(parsed.model)) {
      throw new Error('Invalid layout JSON: missing valid FlexLayout model structure.');
    }
    const newLayout: SavedLayout = {
      id: uid('layout'),
      name: parsed.name || 'Imported Layout',
      builtIn: false,
      model: parsed.model,
      floatingPanels: Array.isArray(parsed.floatingPanels) ? parsed.floatingPanels : [],
      updatedAt: Date.now(),
    };
    const db = await getDb();
    await db.put('layouts', newLayout);
    set((state) => ({ layouts: [...state.layouts, newLayout] }));
    await get().selectLayout(newLayout.id);
  },

  updateCompilerOptions: (patch) => {
    const next = { ...get().compilerOptions, ...patch };
    set({ compilerOptions: next });
    saveAppState('compilerOptions', next);
  },

  setStdinInput: (stdin) => set({ stdinInput: stdin }),

  runProgram: async (compileOnly = false) => {
    const proj = get().currentProject;
    if (!proj) return;
    if (get().isRunning) return;

    const sourceFiles = get()
      .nodes.filter((n) => n.type === 'file' && /\.(cpp|cc|cxx|h|hpp|c)$/i.test(n.path))
      .map((n) => ({ name: n.path, content: n.content }));

    if (sourceFiles.length === 0) {
      get().showToast('No C++ source files found in this project.', 'error');
      return;
    }

    if (activeRunAbortController) activeRunAbortController.abort();
    activeRunAbortController = new AbortController();

    set({ isRunning: true });
    const opts = get().compilerOptions;
    const mainFile = sourceFiles.some((f) => f.name === proj.mainFile) ? proj.mainFile : sourceFiles[0].name;

    try {
      const res = await compileAndRunRemote(
        {
          options: opts,
          mainFile,
          files: sourceFiles,
          stdin: compileOnly ? '' : get().stdinInput,
        },
        activeRunAbortController.signal
      );

      if (!res.ok) {
        const failExec: ExecutionResult = {
          id: uid('exec'),
          timestamp: Date.now(),
          ok: false,
          compilerUsed: opts.compiler,
          standard: opts.standard,
          optimization: opts.optimization,
          mainFile,
          compileCode: -1,
          compileStdout: '',
          compileStderr: '',
          runCode: null,
          runSignal: null,
          stdout: '',
          stderr: '',
          executionTimeMs: 0,
          timedOut: false,
          errorMessage: res.error || 'Compiler service unavailable.',
          diagnostics: [],
        };
        set((state) => ({
          isRunning: false,
          lastExecution: failExec,
          executionHistory: [failExec, ...state.executionHistory].slice(0, 30),
        }));
        get().openOrFocusPanel('output', 'Output');
        return;
      }

      const diagnostics: DiagnosticItem[] = (res.diagnostics || []).map((d, i) => ({
        ...d,
        id: `diag-${Date.now()}-${i}`,
      }));

      const exec: ExecutionResult = {
        id: uid('exec'),
        timestamp: Date.now(),
        ok: true,
        compilerUsed: res.compilerUsed || opts.compiler,
        standard: opts.standard,
        optimization: opts.optimization,
        mainFile,
        compileCode: res.compile?.code ?? 0,
        compileStdout: res.compile?.stdout || '',
        compileStderr: res.compile?.stderr || '',
        runCode: compileOnly ? null : res.run?.code ?? null,
        runSignal: compileOnly ? null : res.run?.signal ?? null,
        stdout: compileOnly ? '' : res.run?.stdout || '',
        stderr: compileOnly ? '' : res.run?.stderr || '',
        executionTimeMs: res.executionTimeMs || 0,
        timedOut: Boolean(res.run?.timedOut),
        diagnostics,
      };

      const db = await getDb();
      const histEntry: HistoryEntry = {
        id: uid('hist'),
        projectId: proj.id,
        kind: 'compile',
        label: compileOnly ? `Build (${opts.compiler} ${opts.standard})` : `Run (${opts.compiler} ${opts.standard})`,
        filePath: mainFile,
        summary:
          exec.compileCode !== 0
            ? `Compile Error (${diagnostics.filter((d) => d.severity === 'error').length} errors)`
            : compileOnly
            ? `Compiled in ${exec.executionTimeMs} ms`
            : `Exit ${exec.runCode ?? 0} in ${exec.executionTimeMs} ms`,
        timestamp: Date.now(),
      };
      await db.put('history', histEntry);

      set((state) => ({
        isRunning: false,
        lastExecution: exec,
        executionHistory: [exec, ...state.executionHistory].slice(0, 30),
        diagnostics,
        history: [histEntry, ...state.history],
      }));

      if (diagnostics.some((d) => d.severity === 'error')) {
        get().openOrFocusPanel('problems', 'Problems');
      } else {
        get().openOrFocusPanel('output', 'Output');
      }
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError';
      set({ isRunning: false });
      get().showToast(aborted ? 'Execution stopped by user.' : 'Execution request failed.', aborted ? 'info' : 'error');
    } finally {
      activeRunAbortController = null;
    }
  },

  stopProgram: () => {
    if (activeRunAbortController) {
      activeRunAbortController.abort();
      activeRunAbortController = null;
    }
    set({ isRunning: false, runningTests: false });
  },

  clearExecutionOutput: () => set({ lastExecution: null }),
  clearDiagnostics: () => set({ diagnostics: [] }),

  createTestCase: async (tc) => {
    const proj = get().currentProject;
    if (!proj) return;
    const item: TestCaseItem = { ...tc, id: uid('tc'), projectId: proj.id };
    const db = await getDb();
    await db.put('testCases', item);
    set((state) => ({ testCases: [...state.testCases, item] }));
  },

  updateTestCase: async (id, patch) => {
    const existing = get().testCases.find((t) => t.id === id);
    if (!existing) return;
    const updated = { ...existing, ...patch };
    const db = await getDb();
    await db.put('testCases', updated);
    set((state) => ({
      testCases: state.testCases.map((t) => (t.id === id ? updated : t)),
    }));
  },

  deleteTestCase: async (id) => {
    const db = await getDb();
    await db.delete('testCases', id);
    set((state) => ({ testCases: state.testCases.filter((t) => t.id !== id) }));
  },

  duplicateTestCase: async (id) => {
    const existing = get().testCases.find((t) => t.id === id);
    if (!existing) return;
    await get().createTestCase({
      name: `${existing.name} (Copy)`,
      group: existing.group,
      input: existing.input,
      expectedOutput: existing.expectedOutput,
      enabled: existing.enabled,
    });
  },

  runTestCase: async (id) => {
    const tc = get().testCases.find((t) => t.id === id);
    const proj = get().currentProject;
    if (!tc || !proj) return;
    const sourceFiles = get()
      .nodes.filter((n) => n.type === 'file' && /\.(cpp|cc|cxx|h|hpp|c)$/i.test(n.path))
      .map((n) => ({ name: n.path, content: n.content }));
    if (sourceFiles.length === 0) return;

    const opts = get().compilerOptions;
    const mainFile = sourceFiles.some((f) => f.name === proj.mainFile) ? proj.mainFile : sourceFiles[0].name;

    set({ runningTests: true });
    try {
      const res = await compileAndRunRemote({
        options: opts,
        mainFile,
        files: sourceFiles,
        stdin: tc.input,
      });

      let verdict: TestVerdict = 'RE';
      let actual = '';
      let errOut = '';

      if (!res.ok) {
        verdict = 'RE';
        errOut = res.error || 'Compiler service unavailable.';
      } else if ((res.compile?.code ?? 0) !== 0) {
        verdict = 'CE';
        errOut = res.compile?.stderr || 'Compilation failed';
      } else if (res.run?.timedOut) {
        verdict = 'TLE';
        actual = res.run.stdout || '';
        errOut = res.run.stderr || 'Time Limit Exceeded';
      } else if ((res.run?.code ?? 0) !== 0) {
        verdict = 'RE';
        actual = res.run?.stdout || '';
        errOut = res.run?.stderr || `Exited with code ${res.run?.code}`;
      } else {
        actual = res.run?.stdout || '';
        errOut = res.run?.stderr || '';
        const passed = compareOutputs(
          tc.expectedOutput,
          actual,
          get().settings.comparisonMode,
          get().settings.floatTolerance
        );
        verdict = passed ? 'AC' : 'WA';
      }

      await get().updateTestCase(id, {
        lastVerdict: verdict,
        lastActualOutput: actual,
        lastErrorOutput: errOut,
        lastTimeMs: res.executionTimeMs || 0,
      });
    } finally {
      set({ runningTests: false });
    }
  },

  runAllEnabledTests: async () => {
    const enabled = get().testCases.filter((t) => t.enabled);
    if (enabled.length === 0) {
      get().showToast('No enabled test cases to run.', 'info');
      return;
    }
    set({ runningTests: true });
    try {
      for (const tc of enabled) {
        await get().runTestCase(tc.id);
      }
      const proj = get().currentProject;
      if (proj) {
        const refreshed = get().testCases.filter((t) => t.enabled);
        const passedCount = refreshed.filter((t) => t.lastVerdict === 'AC').length;
        const entry: HistoryEntry = {
          id: uid('hist'),
          projectId: proj.id,
          kind: 'test-run',
          label: `Test Suite (${passedCount}/${refreshed.length} AC)`,
          summary: `${passedCount} passed, ${refreshed.length - passedCount} failed`,
          timestamp: Date.now(),
        };
        const db = await getDb();
        await db.put('history', entry);
        set((state) => ({ history: [entry, ...state.history] }));
      }
      get().openOrFocusPanel('test-runner', 'Test Runner');
    } finally {
      set({ runningTests: false });
    }
  },

  setSelectedDiffPair: (pair) => set({ selectedDiffPair: pair }),

  saveSnippet: async (snippet) => {
    const db = await getDb();
    await db.put('snippets', snippet);
    set((state) => {
      const exists = state.snippets.some((s) => s.id === snippet.id);
      return {
        snippets: exists
          ? state.snippets.map((s) => (s.id === snippet.id ? snippet : s))
          : [snippet, ...state.snippets],
      };
    });
  },

  deleteSnippet: async (id) => {
    const db = await getDb();
    await db.delete('snippets', id);
    set((state) => ({ snippets: state.snippets.filter((s) => s.id !== id) }));
  },

  importSnippets: async (items) => {
    const db = await getDb();
    const tx = db.transaction('snippets', 'readwrite');
    await Promise.all(items.map((item) => tx.store.put(item)));
    await tx.done;
    const all = (await db.getAll('snippets')) as SnippetItem[];
    set({ snippets: all });
  },

  saveTemplate: async (tpl) => {
    const db = await getDb();
    await db.put('templates', tpl);
    set((state) => {
      const exists = state.templates.some((t) => t.id === tpl.id);
      return {
        templates: exists
          ? state.templates.map((t) => (t.id === tpl.id ? tpl : t))
          : [tpl, ...state.templates],
      };
    });
  },

  deleteTemplate: async (id) => {
    const db = await getDb();
    await db.delete('templates', id);
    set((state) => ({ templates: state.templates.filter((t) => t.id !== id) }));
  },

  createFileFromTemplate: async (tplId, targetPath) => {
    const tpl = get().templates.find((t) => t.id === tplId);
    if (!tpl) return;
    await get().createFile(targetPath || tpl.defaultFilename, tpl.content);
  },

  saveNote: async (note) => {
    const db = await getDb();
    await db.put('notes', note);
    set((state) => {
      const exists = state.notes.some((n) => n.id === note.id);
      return {
        notes: exists ? state.notes.map((n) => (n.id === note.id ? note : n)) : [note, ...state.notes],
      };
    });
  },

  deleteNote: async (id) => {
    const db = await getDb();
    await db.delete('notes', id);
    set((state) => ({ notes: state.notes.filter((n) => n.id !== id) }));
  },

  restoreHistoryEntry: async (entryId) => {
    const entry = get().history.find((h) => h.id === entryId);
    if (!entry || !entry.filePath || entry.codeSnapshot === undefined) return;
    get().updateFileContent(entry.filePath, entry.codeSnapshot);
    await get().saveFile(entry.filePath, false);
    get().openFileInEditor(entry.filePath);
    get().showToast(`Restored ${entry.filePath} from history.`, 'success');
  },

  cleanupHistory: async () => {
    const limit = Math.max(5, get().settings.historyRetentionCount);
    const current = get().history;
    if (current.length <= limit) return;
    const toKeep = current.slice(0, limit);
    const toRemove = current.slice(limit);
    const db = await getDb();
    const tx = db.transaction('history', 'readwrite');
    await Promise.all(toRemove.map((h) => tx.store.delete(h.id)));
    await tx.done;
    set({ history: toKeep });
  },

  setScratchpad: (text) => {
    set({ scratchpad: text });
    saveAppState('scratchpad', text);
  },

  addClipboardItem: (text, sourceFile) => {
    if (!text.trim()) return;
    const item: ClipboardItem = { id: uid('clip'), text, copiedAt: Date.now(), sourceFile };
    const next = [item, ...get().clipboardHistory.filter((c) => c.text !== text)].slice(0, 30);
    set({ clipboardHistory: next });
    saveAppState('clipboard', next);
  },

  clearClipboardHistory: () => {
    set({ clipboardHistory: [] });
    saveAppState('clipboard', []);
  },

  updateSettings: (patch) => {
    const prev = get().settings;
    const next: IdeSettings = {
      ...prev,
      ...patch,
      editor: { ...prev.editor, ...(patch.editor || {}) },
      palette: { ...prev.palette, ...(patch.palette || {}) },
    };
    applyThemeToDocument(next);
    set({ settings: next });
    saveAppState('settings', next);
  },

  updateShortcut: (id, keys) => {
    const next = get().shortcuts.map((s) => (s.id === id ? { ...s, keys } : s));
    set({ shortcuts: next });
    saveAppState('shortcuts', next);
  },

  resetShortcuts: () => {
    set({ shortcuts: DEFAULT_SHORTCUTS });
    saveAppState('shortcuts', DEFAULT_SHORTCUTS);
  },

  toggleBreakpoint: (filePath, line) => {
    const existing = get().breakpoints.find((b) => b.filePath === filePath && b.line === line);
    if (existing) {
      set((state) => ({ breakpoints: state.breakpoints.filter((b) => b.id !== existing.id) }));
    } else {
      set((state) => ({
        breakpoints: [...state.breakpoints, { id: uid('bp'), filePath, line, condition: '', enabled: true }],
      }));
    }
  },

  removeBreakpoint: (id) => {
    set((state) => ({ breakpoints: state.breakpoints.filter((b) => b.id !== id) }));
  },

  addWatchExpression: (expr) => {
    const clean = expr.trim();
    if (!clean) return;
    set((state) => ({ watchExpressions: [...state.watchExpressions, { id: uid('watch'), expr: clean }] }));
  },

  removeWatchExpression: (id) => {
    set((state) => ({ watchExpressions: state.watchExpressions.filter((w) => w.id !== id) }));
  },

  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setQuickOpenOpen: (open) => set({ quickOpenOpen: open }),
}));
