import { openDB, type IDBPDatabase } from 'idb';
import JSZip from 'jszip';
import type { IJsonModel } from 'flexlayout-react';
import type {
  ClipboardItem,
  CompilerOptions,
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
} from '../types/ide';

const DB_NAME = 'yuzucode-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase> | null = null;

export function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          db.createObjectStore('projects', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('files')) {
          const store = db.createObjectStore('files', { keyPath: 'id' });
          store.createIndex('by-project', 'projectId');
        }
        if (!db.objectStoreNames.contains('layouts')) {
          db.createObjectStore('layouts', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('snippets')) {
          db.createObjectStore('snippets', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('templates')) {
          db.createObjectStore('templates', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('testCases')) {
          const store = db.createObjectStore('testCases', { keyPath: 'id' });
          store.createIndex('by-project', 'projectId');
        }
        if (!db.objectStoreNames.contains('notes')) {
          const store = db.createObjectStore('notes', { keyPath: 'id' });
          store.createIndex('by-project', 'projectId');
        }
        if (!db.objectStoreNames.contains('history')) {
          const store = db.createObjectStore('history', { keyPath: 'id' });
          store.createIndex('by-project', 'projectId');
        }
        if (!db.objectStoreNames.contains('appState')) {
          db.createObjectStore('appState', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export const DEFAULT_SETTINGS: IdeSettings = {
  theme: 'dark',
  editor: {
    fontFamily: 'JetBrains Mono',
    fontSize: 14,
    lineHeight: 1.55,
    tabSize: 2,
    insertSpaces: true,
    wordWrap: false,
    lineNumbers: true,
    minimap: false,
    bracketGuides: true,
    highlightActiveLine: true,
    autoSave: true,
    autoFormatOnSave: false,
  },
  palette: {
    darkAccent: '#A3D977',
    lightAccent: '#789E4F',
    uiDensity: 'comfortable',
  },
  comparisonMode: 'ignore-trailing',
  floatTolerance: 1e-6,
  historyRetentionCount: 40,
  restoreLastLayout: true,
  showActivityBar: true,
  showActivityBarLabels: false,
  activityBarOrder: [
    { panelId: 'explorer', label: 'Explorer', visible: true },
    { panelId: 'search', label: 'Search', visible: true },
    { panelId: 'snippets', label: 'Snippets', visible: true },
    { panelId: 'test-cases', label: 'Tests', visible: true },
    { panelId: 'terminal', label: 'Terminal', visible: true },
    { panelId: 'settings', label: 'Settings', visible: true },
  ],
};

export const DEFAULT_COMPILER_OPTIONS: CompilerOptions = {
  compiler: 'gcc',
  standard: 'c++20',
  optimization: 'O2',
  customFlags: '',
  warnings: true,
  debugInfo: false,
  includePaths: '',
  timeoutMs: 3000,
  memoryLimitMb: 256,
};

export const DEFAULT_SHORTCUTS: ShortcutBinding[] = [
  { id: 'sc-save', commandId: 'file.save', label: 'Save Active File', keys: 'Ctrl+S' },
  { id: 'sc-save-as', commandId: 'file.exportZip', label: 'Export Project ZIP', keys: 'Ctrl+Shift+S' },
  { id: 'sc-open-proj', commandId: 'project.open', label: 'Open Project / Start Screen', keys: 'Ctrl+O' },
  { id: 'sc-new-file', commandId: 'file.new', label: 'New File', keys: 'Ctrl+N' },
  { id: 'sc-quick-open', commandId: 'view.quickOpen', label: 'Quick Open File', keys: 'Ctrl+P' },
  { id: 'sc-palette', commandId: 'view.commandPalette', label: 'Command Palette', keys: 'Ctrl+Shift+P' },
  { id: 'sc-run', commandId: 'run.execute', label: 'Compile & Run Program', keys: 'Ctrl+Enter' },
  { id: 'sc-build', commandId: 'run.build', label: 'Build Only', keys: 'Ctrl+Shift+B' },
  { id: 'sc-term', commandId: 'panel.toggle.terminal', label: 'Toggle Terminal', keys: 'Ctrl+`' },
  { id: 'sc-close-tab', commandId: 'editor.closeTab', label: 'Close Active Editor Tab', keys: 'Ctrl+W' },
  { id: 'sc-next-tab', commandId: 'editor.nextTab', label: 'Switch Editor Tab', keys: 'Ctrl+Tab' },
];

export function createBuiltInLayouts(): SavedLayout[] {
  const globalOpts: IJsonModel['global'] = {
    tabEnableFloat: false,
    tabSetEnableMaximize: true,
    tabSetEnableDrop: true,
    tabSetEnableDrag: true,
    tabSetEnableDivide: true,
    enableEdgeDock: true,
  };

  const defaultModel: IJsonModel = {
    global: globalOpts,
    layout: {
      type: 'row',
      weight: 100,
      children: [
        {
          type: 'tabset',
          id: 'left-dock',
          weight: 22,
          children: [
            { type: 'tab', id: 'tab-explorer', name: 'File Explorer', component: 'explorer' },
            { type: 'tab', id: 'tab-outline', name: 'Outline', component: 'outline' },
          ],
        },
        {
          type: 'row',
          weight: 56,
          children: [
            {
              type: 'tabset',
              id: 'editor-group-1',
              weight: 66,
              selected: 0,
              children: [
                { type: 'tab', id: 'tab-editor-1', name: 'Code Editor', component: 'editor', enableClose: false, config: { groupId: 'group-1' } },
              ],
            },
            {
              type: 'tabset',
              id: 'bottom-dock',
              weight: 34,
              children: [
                { type: 'tab', id: 'tab-output', name: 'Output', component: 'output' },
                { type: 'tab', id: 'tab-problems', name: 'Problems', component: 'problems' },
                { type: 'tab', id: 'tab-terminal', name: 'Terminal', component: 'terminal' },
                { type: 'tab', id: 'tab-test-runner', name: 'Test Runner', component: 'test-runner' },
                { type: 'tab', id: 'tab-compiler', name: 'Compiler', component: 'compiler' },
              ],
            },
          ],
        },
        {
          type: 'tabset',
          id: 'right-dock',
          weight: 22,
          children: [
            { type: 'tab', id: 'tab-test-cases', name: 'Test Cases', component: 'test-cases' },
            { type: 'tab', id: 'tab-snippets', name: 'Snippets', component: 'snippets' },
          ],
        },
      ],
    },
  };

  const codingModel: IJsonModel = {
    global: globalOpts,
    layout: {
      type: 'row',
      weight: 100,
      children: [
        {
          type: 'tabset',
          id: 'left-dock',
          weight: 20,
          children: [
            { type: 'tab', id: 'tab-explorer', name: 'File Explorer', component: 'explorer' },
            { type: 'tab', id: 'tab-symbols', name: 'Symbol Explorer', component: 'symbols' },
          ],
        },
        {
          type: 'row',
          weight: 80,
          children: [
            {
              type: 'tabset',
              id: 'editor-group-1',
              weight: 74,
              children: [
                { type: 'tab', id: 'tab-editor-1', name: 'Code Editor', component: 'editor', enableClose: false, config: { groupId: 'group-1' } },
              ],
            },
            {
              type: 'tabset',
              id: 'bottom-dock',
              weight: 26,
              children: [
                { type: 'tab', id: 'tab-output', name: 'Output', component: 'output' },
                { type: 'tab', id: 'tab-problems', name: 'Problems', component: 'problems' },
              ],
            },
          ],
        },
      ],
    },
  };

  const testingModel: IJsonModel = {
    global: globalOpts,
    layout: {
      type: 'row',
      weight: 100,
      children: [
        {
          type: 'tabset',
          id: 'editor-group-1',
          weight: 50,
          children: [
            { type: 'tab', id: 'tab-editor-1', name: 'Code Editor', component: 'editor', enableClose: false, config: { groupId: 'group-1' } },
          ],
        },
        {
          type: 'row',
          weight: 50,
          children: [
            {
              type: 'tabset',
              id: 'right-top-dock',
              weight: 50,
              children: [
                { type: 'tab', id: 'tab-test-cases', name: 'Test Cases', component: 'test-cases' },
                { type: 'tab', id: 'tab-test-runner', name: 'Test Runner', component: 'test-runner' },
              ],
            },
            {
              type: 'tabset',
              id: 'right-bottom-dock',
              weight: 50,
              children: [
                { type: 'tab', id: 'tab-diff-viewer', name: 'Diff Viewer', component: 'diff-viewer' },
                { type: 'tab', id: 'tab-output', name: 'Output', component: 'output' },
              ],
            },
          ],
        },
      ],
    },
  };

  const debuggingModel: IJsonModel = {
    global: globalOpts,
    layout: {
      type: 'row',
      weight: 100,
      children: [
        {
          type: 'tabset',
          id: 'left-dock',
          weight: 24,
          children: [
            { type: 'tab', id: 'tab-variables', name: 'Variables', component: 'variables' },
            { type: 'tab', id: 'tab-watch', name: 'Watch', component: 'watch' },
            { type: 'tab', id: 'tab-callstack', name: 'Call Stack', component: 'callstack' },
          ],
        },
        {
          type: 'row',
          weight: 52,
          children: [
            {
              type: 'tabset',
              id: 'editor-group-1',
              weight: 66,
              children: [
                { type: 'tab', id: 'tab-editor-1', name: 'Code Editor', component: 'editor', enableClose: false, config: { groupId: 'group-1' } },
              ],
            },
            {
              type: 'tabset',
              id: 'bottom-dock',
              weight: 34,
              children: [
                { type: 'tab', id: 'tab-debugger', name: 'Debugger', component: 'debugger' },
                { type: 'tab', id: 'tab-problems', name: 'Problems', component: 'problems' },
                { type: 'tab', id: 'tab-output', name: 'Output', component: 'output' },
              ],
            },
          ],
        },
        {
          type: 'tabset',
          id: 'right-dock',
          weight: 24,
          children: [
            { type: 'tab', id: 'tab-memory', name: 'Memory Viewer', component: 'memory' },
            { type: 'tab', id: 'tab-exec-time', name: 'Execution Time', component: 'execution-time' },
          ],
        },
      ],
    },
  };

  const now = Date.now();
  return [
    { id: 'layout-default', name: 'Default', builtIn: true, model: defaultModel, floatingPanels: [], updatedAt: now },
    { id: 'layout-coding', name: 'Coding', builtIn: true, model: codingModel, floatingPanels: [], updatedAt: now },
    { id: 'layout-testing', name: 'Testing', builtIn: true, model: testingModel, floatingPanels: [], updatedAt: now },
    { id: 'layout-debugging', name: 'Debugging', builtIn: true, model: debuggingModel, floatingPanels: [], updatedAt: now },
  ];
}

export function createDefaultSnippets(): SnippetItem[] {
  const now = Date.now();
  return [
    {
      id: 'snip-seg',
      prefix: 'seg',
      title: 'Segment Tree (Point Update / Range Sum)',
      category: 'Data Structures',
      tags: ['tree', 'range-query', 'competitive'],
      favorite: true,
      folder: 'Algorithms',
      description: 'Iterative 0-indexed segment tree supporting O(log n) updates and range sum queries.',
      body: `struct SegTree {
  int n;
  std::vector<long long> tree;
  explicit SegTree(int n) : n(n), tree(2 * n, 0) {}

  void update(int idx, long long val) {
    for (tree[idx += n] = val; idx > 1; idx >>= 1) {
      tree[idx >> 1] = tree[idx] + tree[idx ^ 1];
    }
  }

  long long query(int l, int r) const { // [l, r)
    long long res = 0;
    for (l += n, r += n; l < r; l >>= 1, r >>= 1) {
      if (l & 1) res += tree[l++];
      if (r & 1) res += tree[--r];
    }
    return res;
  }
};`,
      updatedAt: now,
    },
    {
      id: 'snip-fastio',
      prefix: 'fastio',
      title: 'Fast C++ Standard I/O',
      category: 'Core',
      tags: ['io', 'competitive'],
      favorite: true,
      folder: 'Core',
      description: 'Unties cin/cout from stdio for faster console throughput.',
      body: `std::ios::sync_with_stdio(false);
std::cin.tie(nullptr);`,
      updatedAt: now,
    },
    {
      id: 'snip-dsu',
      prefix: 'dsu',
      title: 'Disjoint Set Union (Union-Find)',
      category: 'Data Structures',
      tags: ['graph', 'union-find'],
      favorite: false,
      folder: 'Algorithms',
      description: 'Path compression + union by size.',
      body: `struct DSU {
  std::vector<int> parent, sz;
  explicit DSU(int n) : parent(n), sz(n, 1) {
    std::iota(parent.begin(), parent.end(), 0);
  }
  int find(int x) { return parent[x] == x ? x : parent[x] = find(parent[x]); }
  bool unite(int a, int b) {
    a = find(a); b = find(b);
    if (a == b) return false;
    if (sz[a] < sz[b]) std::swap(a, b);
    parent[b] = a;
    sz[a] += sz[b];
    return true;
  }
};`,
      updatedAt: now,
    },
    {
      id: 'snip-fori',
      prefix: 'fori',
      title: 'Indexed For Loop',
      category: 'Control Flow',
      tags: ['loop'],
      favorite: false,
      folder: 'Core',
      description: 'Standard 0-to-n loop.',
      body: `for (int i = 0; i < n; ++i) {
  
}`,
      updatedAt: now,
    },
  ];
}

export function createDefaultTemplates(): TemplateItem[] {
  const now = Date.now();
  return [
    {
      id: 'tpl-hello',
      name: 'Standard C++20 Main',
      category: 'General',
      description: 'Clean minimal C++20 program entrypoint.',
      defaultFilename: 'main.cpp',
      content: `#include <iostream>
#include <vector>
#include <string>

int main() {
  std::ios::sync_with_stdio(false);
  std::cin.tie(nullptr);

  std::string name;
  if (std::getline(std::cin, name) && !name.empty()) {
    std::cout << "Hello, " << name << "!\\n";
  } else {
    std::cout << "Hello from YuzuCode!\\n";
  }
  return 0;
}
`,
      updatedAt: now,
    },
    {
      id: 'tpl-cp',
      name: 'Competitive Programming Solver',
      category: 'Algorithms',
      description: 'Multi-testcase solve() template with common STL headers.',
      defaultFilename: 'main.cpp',
      content: `#include <algorithm>
#include <iostream>
#include <numeric>
#include <vector>

void solve() {
  int n;
  if (!(std::cin >> n)) return;
  long long sum = 0;
  for (int i = 0; i < n; ++i) {
    long long x;
    std::cin >> x;
    sum += x;
  }
  std::cout << sum << '\\n';
}

int main() {
  std::ios::sync_with_stdio(false);
  std::cin.tie(nullptr);
  int t = 1;
  if (std::cin >> t) {
    while (t--) solve();
  }
  return 0;
}
`,
      updatedAt: now,
    },
    {
      id: 'tpl-header',
      name: 'C++ Header Guard (.hpp)',
      category: 'Headers',
      description: 'Pragma-once header module template.',
      defaultFilename: 'module.hpp',
      content: `#pragma once

namespace app {

int add(int a, int b);

} // namespace app
`,
      updatedAt: now,
    },
    {
      id: 'tpl-cmake',
      name: 'CMakeLists.txt',
      category: 'Build',
      description: 'Starter CMake configuration for C++20.',
      defaultFilename: 'CMakeLists.txt',
      content: `cmake_minimum_required(VERSION 3.20)
project(YuzuProject LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(app main.cpp)
`,
      updatedAt: now,
    },
  ];
}

export async function loadInitialData() {
  const db = await getDb();
  const projects = (await db.getAll('projects')) as ProjectMeta[];
  let layouts = (await db.getAll('layouts')) as SavedLayout[];
  if (layouts.length === 0) {
    layouts = createBuiltInLayouts();
    const tx = db.transaction('layouts', 'readwrite');
    await Promise.all(layouts.map((l) => tx.store.put(l)));
    await tx.done;
  }

  let snippets = (await db.getAll('snippets')) as SnippetItem[];
  if (snippets.length === 0) {
    snippets = createDefaultSnippets();
    const tx = db.transaction('snippets', 'readwrite');
    await Promise.all(snippets.map((s) => tx.store.put(s)));
    await tx.done;
  }

  let templates = (await db.getAll('templates')) as TemplateItem[];
  if (templates.length === 0) {
    templates = createDefaultTemplates();
    const tx = db.transaction('templates', 'readwrite');
    await Promise.all(templates.map((t) => tx.store.put(t)));
    await tx.done;
  }

  const settingsRecord = await db.get('appState', 'settings');
  const shortcutsRecord = await db.get('appState', 'shortcuts');
  const activeLayoutRecord = await db.get('appState', 'activeLayoutId');
  const scratchpadRecord = await db.get('appState', 'scratchpad');
  const clipboardRecord = await db.get('appState', 'clipboard');
  const compilerRecord = await db.get('appState', 'compilerOptions');

  return {
    projects: projects.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt),
    layouts,
    snippets,
    templates,
    settings: (settingsRecord?.value as IdeSettings) || DEFAULT_SETTINGS,
    shortcuts: (shortcutsRecord?.value as ShortcutBinding[]) || DEFAULT_SHORTCUTS,
    activeLayoutId: (activeLayoutRecord?.value as string) || 'layout-default',
    scratchpad: (scratchpadRecord?.value as string) || '// Temporary scratchpad — independent of project files.\n',
    clipboardHistory: (clipboardRecord?.value as ClipboardItem[]) || [],
    compilerOptions: (compilerRecord?.value as CompilerOptions) || DEFAULT_COMPILER_OPTIONS,
  };
}

export async function saveAppState(key: string, value: unknown) {
  const db = await getDb();
  await db.put('appState', { key, value });
}

export async function loadProjectWorkspace(projectId: string) {
  const db = await getDb();
  const [files, testCases, notes, history] = await Promise.all([
    db.getAllFromIndex('files', 'by-project', projectId) as Promise<ProjectNode[]>,
    db.getAllFromIndex('testCases', 'by-project', projectId) as Promise<TestCaseItem[]>,
    db.getAllFromIndex('notes', 'by-project', projectId) as Promise<NoteItem[]>,
    db.getAllFromIndex('history', 'by-project', projectId) as Promise<HistoryEntry[]>,
  ]);
  return {
    files,
    testCases,
    notes,
    history: history.sort((a, b) => b.timestamp - a.timestamp),
  };
}

export async function exportProjectAsZip(project: ProjectMeta, nodes: ProjectNode[]): Promise<Blob> {
  const zip = new JSZip();
  zip.file(
    '.yuzucode.json',
    JSON.stringify(
      {
        version: 1,
        name: project.name,
        description: project.description,
        mainFile: project.mainFile,
      },
      null,
      2
    )
  );
  for (const node of nodes) {
    if (node.type === 'folder') {
      zip.folder(node.path);
    } else {
      zip.file(node.path, node.content);
    }
  }
  return zip.generateAsync({ type: 'blob' });
}

export async function parseProjectZip(file: File): Promise<{
  name: string;
  description: string;
  mainFile: string;
  files: Array<{ path: string; type: 'file' | 'folder'; content: string }>;
}> {
  const zip = await JSZip.loadAsync(file);
  let meta: { name?: string; description?: string; mainFile?: string } = {};
  const metaEntry = zip.file('.yuzucode.json');
  if (metaEntry) {
    try {
      meta = JSON.parse(await metaEntry.async('string'));
    } catch {
      // Ignore malformed optional metadata
    }
  }

  const entries: Array<{ path: string; type: 'file' | 'folder'; content: string }> = [];
  const promises: Promise<void>[] = [];

  zip.forEach((relPath, zipObj) => {
    const cleanPath = relPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!cleanPath || cleanPath === '.yuzucode.json' || cleanPath.includes('..')) return;
    if (zipObj.dir) {
      entries.push({ path: cleanPath, type: 'folder', content: '' });
    } else {
      promises.push(
        zipObj.async('string').then((content) => {
          entries.push({ path: cleanPath, type: 'file', content });
        })
      );
    }
  });

  await Promise.all(promises);
  const firstCpp = entries.find((e) => e.type === 'file' && /\.(cpp|cc|cxx)$/.test(e.path))?.path || entries.find((e) => e.type === 'file')?.path || 'main.cpp';
  return {
    name: meta.name || file.name.replace(/\.zip$/i, '') || 'Imported Project',
    description: meta.description || 'Imported from ZIP archive',
    mainFile: meta.mainFile || firstCpp,
    files: entries,
  };
}

export async function exportAllDataBundle(): Promise<string> {
  const db = await getDb();
  const [projects, files, layouts, snippets, templates, testCases, notes, history, appState] = await Promise.all([
    db.getAll('projects'),
    db.getAll('files'),
    db.getAll('layouts'),
    db.getAll('snippets'),
    db.getAll('templates'),
    db.getAll('testCases'),
    db.getAll('notes'),
    db.getAll('history'),
    db.getAll('appState'),
  ]);
  return JSON.stringify(
    {
      format: 'yuzucode-backup-v1',
      exportedAt: new Date().toISOString(),
      data: { projects, files, layouts, snippets, templates, testCases, notes, history, appState },
    },
    null,
    2
  );
}

export async function importAllDataBundle(rawJson: string): Promise<void> {
  const parsed = JSON.parse(rawJson) as {
    format?: string;
    data?: Record<string, unknown[]>;
  };
  if (parsed?.format !== 'yuzucode-backup-v1' || !parsed.data || typeof parsed.data !== 'object') {
    throw new Error('Invalid YuzuCode backup JSON format.');
  }
  const db = await getDb();
  const stores = ['projects', 'files', 'layouts', 'snippets', 'templates', 'testCases', 'notes', 'history', 'appState'] as const;
  for (const storeName of stores) {
    const items = parsed.data[storeName];
    if (!Array.isArray(items)) continue;
    const tx = db.transaction(storeName, 'readwrite');
    await tx.store.clear();
    for (const item of items) {
      await tx.store.put(item);
    }
    await tx.done;
  }
}

export async function estimateStorageUsage(): Promise<{ usedBytes: number; quotaBytes: number } | null> {
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    const est = await navigator.storage.estimate();
    return { usedBytes: est.usage || 0, quotaBytes: est.quota || 0 };
  }
  return null;
}
