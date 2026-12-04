import React, { lazy, Suspense } from 'react';
import {
  Activity,
  AlertTriangle,
  Bookmark,
  Braces,
  Bug,
  ClipboardList,
  Clock,
  Code2,
  Cpu,
  FileCode,
  FileText,
  FolderTree,
  GitCompare,
  History,
  Keyboard,
  Layers,
  ListTree,
  Palette,
  PlaySquare,
  Search,
  Settings,
  StickyNote,
  Terminal,
  Wrench,
  Eye,
  FlaskConical,
} from 'lucide-react';
import type { PanelDefinition } from '../types/ide';

const CodeEditorPanel = lazy(() => import('./CodeEditorPanel'));
const CorePanels = lazy(() => import('../panels/CorePanels'));
const ProductivityPanels = lazy(() => import('../panels/ProductivityPanels'));
const DebugAndConfigPanels = lazy(() => import('../panels/DebugAndConfigPanels'));

export const PANEL_REGISTRY: PanelDefinition[] = [
  {
    id: 'editor',
    name: 'Code Editor',
    category: 'Core',
    defaultLocation: 'center',
    defaultSize: 60,
    minSize: { width: 280, height: 200 },
    allowMultiple: true,
    floatable: true,
    duplicatable: true,
    description: 'CodeMirror 6 C++ editor with tabs, diagnostics, and snippets.',
  },
  {
    id: 'explorer',
    name: 'File Explorer',
    category: 'Core',
    defaultLocation: 'left',
    defaultSize: 22,
    minSize: { width: 180, height: 180 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'Project tree with file/folder CRUD, drag-and-drop, and ZIP export.',
  },
  {
    id: 'symbols',
    name: 'Symbol Explorer',
    category: 'Core',
    defaultLocation: 'left',
    defaultSize: 22,
    minSize: { width: 180, height: 180 },
    allowMultiple: false,
    floatable: true,
    duplicatable: true,
    description: 'Workspace-wide C++ functions, structs, classes, and macros.',
  },
  {
    id: 'search',
    name: 'Search',
    category: 'Core',
    defaultLocation: 'left',
    defaultSize: 22,
    minSize: { width: 200, height: 180 },
    allowMultiple: false,
    floatable: true,
    duplicatable: true,
    description: 'Search and replace across all files in the active project.',
  },
  {
    id: 'problems',
    name: 'Problems',
    category: 'Core',
    defaultLocation: 'bottom',
    defaultSize: 30,
    minSize: { width: 240, height: 140 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'Compiler errors, warnings, and notes with jump-to-source navigation.',
  },
  {
    id: 'outline',
    name: 'Outline',
    category: 'Core',
    defaultLocation: 'left',
    defaultSize: 22,
    minSize: { width: 180, height: 160 },
    allowMultiple: false,
    floatable: true,
    duplicatable: true,
    description: 'Symbol outline of the currently active C++ source file.',
  },
  {
    id: 'output',
    name: 'Output',
    category: 'Core',
    defaultLocation: 'bottom',
    defaultSize: 30,
    minSize: { width: 240, height: 140 },
    allowMultiple: false,
    floatable: true,
    duplicatable: true,
    description: 'Program standard input, stdout, stderr, exit code, and compiler output.',
  },
  {
    id: 'terminal',
    name: 'Terminal',
    category: 'Core',
    defaultLocation: 'bottom',
    defaultSize: 30,
    minSize: { width: 240, height: 150 },
    allowMultiple: true,
    floatable: true,
    duplicatable: true,
    description: 'Scoped virtual project terminal with multi-tab command sessions.',
  },
  {
    id: 'compiler',
    name: 'Compiler',
    category: 'Core',
    defaultLocation: 'bottom',
    defaultSize: 30,
    minSize: { width: 240, height: 180 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'GCC/Clang selection, C++ standard, optimization, flags, and limits.',
  },
  {
    id: 'debugger',
    name: 'Debugger',
    category: 'Debug',
    defaultLocation: 'bottom',
    defaultSize: 30,
    minSize: { width: 240, height: 160 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'Breakpoints, stepping controls, and GDB/LLDB backend status.',
  },
  {
    id: 'variables',
    name: 'Variables',
    category: 'Debug',
    defaultLocation: 'left',
    defaultSize: 22,
    minSize: { width: 180, height: 160 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'Local and scope variables inspector during debug sessions.',
  },
  {
    id: 'callstack',
    name: 'Call Stack',
    category: 'Debug',
    defaultLocation: 'left',
    defaultSize: 22,
    minSize: { width: 180, height: 140 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'Active call stack frames during debug sessions.',
  },
  {
    id: 'watch',
    name: 'Watch',
    category: 'Debug',
    defaultLocation: 'left',
    defaultSize: 22,
    minSize: { width: 180, height: 140 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'Manage custom watch expressions for debugging.',
  },
  {
    id: 'memory',
    name: 'Memory Viewer',
    category: 'Debug',
    defaultLocation: 'right',
    defaultSize: 24,
    minSize: { width: 220, height: 160 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'Hex memory address inspector for debug-attached processes.',
  },
  {
    id: 'execution-time',
    name: 'Execution Time',
    category: 'Debug',
    defaultLocation: 'right',
    defaultSize: 24,
    minSize: { width: 200, height: 160 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'History of compile/run execution timings from recent runs.',
  },
  {
    id: 'snippets',
    name: 'Snippet Manager',
    category: 'Productivity',
    defaultLocation: 'right',
    defaultSize: 24,
    minSize: { width: 220, height: 180 },
    allowMultiple: false,
    floatable: true,
    duplicatable: true,
    description: 'Create, tag, favorite, import/export, and insert C++ snippets.',
  },
  {
    id: 'templates',
    name: 'Template Manager',
    category: 'Productivity',
    defaultLocation: 'right',
    defaultSize: 24,
    minSize: { width: 220, height: 180 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'Starter C++ file templates with preview and import/export.',
  },
  {
    id: 'test-cases',
    name: 'Test Cases',
    category: 'Productivity',
    defaultLocation: 'right',
    defaultSize: 24,
    minSize: { width: 220, height: 200 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'Create, group, enable/disable, and edit visible test cases.',
  },
  {
    id: 'test-runner',
    name: 'Test Runner',
    category: 'Productivity',
    defaultLocation: 'bottom',
    defaultSize: 32,
    minSize: { width: 260, height: 180 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'Execute test suites and inspect AC/WA/TLE/RE/CE verdicts.',
  },
  {
    id: 'diff-viewer',
    name: 'Diff Viewer',
    category: 'Productivity',
    defaultLocation: 'right',
    defaultSize: 32,
    minSize: { width: 260, height: 200 },
    allowMultiple: true,
    floatable: true,
    duplicatable: true,
    description: 'Side-by-side and unified output/file diff viewer.',
  },
  {
    id: 'history',
    name: 'History',
    category: 'Productivity',
    defaultLocation: 'right',
    defaultSize: 24,
    minSize: { width: 220, height: 180 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'Local code snapshots, compile logs, and test run history.',
  },
  {
    id: 'notes',
    name: 'Notes',
    category: 'Productivity',
    defaultLocation: 'right',
    defaultSize: 24,
    minSize: { width: 220, height: 180 },
    allowMultiple: false,
    floatable: true,
    duplicatable: true,
    description: 'Auto-saved project notes organized by folder.',
  },
  {
    id: 'markdown',
    name: 'Markdown Viewer',
    category: 'Productivity',
    defaultLocation: 'right',
    defaultSize: 28,
    minSize: { width: 240, height: 180 },
    allowMultiple: true,
    floatable: true,
    duplicatable: true,
    description: 'Safe rendered preview for Markdown files in your workspace.',
  },
  {
    id: 'json',
    name: 'JSON Viewer',
    category: 'Productivity',
    defaultLocation: 'right',
    defaultSize: 28,
    minSize: { width: 240, height: 180 },
    allowMultiple: true,
    floatable: true,
    duplicatable: true,
    description: 'Collapsible tree, validation, and pretty-printer for JSON.',
  },
  {
    id: 'scratchpad',
    name: 'Scratchpad',
    category: 'Productivity',
    defaultLocation: 'right',
    defaultSize: 24,
    minSize: { width: 200, height: 180 },
    allowMultiple: false,
    floatable: true,
    duplicatable: true,
    description: 'Lightweight temporary workspace independent of project files.',
  },
  {
    id: 'clipboard',
    name: 'Clipboard History',
    category: 'Productivity',
    defaultLocation: 'right',
    defaultSize: 22,
    minSize: { width: 200, height: 160 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'Explicit local copy history inside the IDE.',
  },
  {
    id: 'theme-editor',
    name: 'Color Theme Editor',
    category: 'Configuration',
    defaultLocation: 'right',
    defaultSize: 28,
    minSize: { width: 240, height: 220 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'Customize Dark/Light theme mode, accent colors, and UI density.',
  },
  {
    id: 'shortcuts',
    name: 'Keyboard Shortcut Editor',
    category: 'Configuration',
    defaultLocation: 'right',
    defaultSize: 28,
    minSize: { width: 260, height: 220 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'View, customize, and reset IDE keyboard shortcuts.',
  },
  {
    id: 'settings',
    name: 'Settings',
    category: 'Configuration',
    defaultLocation: 'center',
    defaultSize: 40,
    minSize: { width: 280, height: 240 },
    allowMultiple: false,
    floatable: true,
    duplicatable: false,
    description: 'Searchable IDE settings, storage backups, and layout management.',
  },
];

export function getPanelDefinition(panelId: string): PanelDefinition | undefined {
  return PANEL_REGISTRY.find((p) => p.id === panelId);
}

export function PanelIcon({ panelId, className = 'w-4 h-4' }: { panelId: string; className?: string }) {
  switch (panelId) {
    case 'editor':
      return <Code2 className={className} />;
    case 'explorer':
      return <FolderTree className={className} />;
    case 'symbols':
      return <Braces className={className} />;
    case 'search':
      return <Search className={className} />;
    case 'problems':
      return <AlertTriangle className={className} />;
    case 'outline':
      return <ListTree className={className} />;
    case 'output':
      return <PlaySquare className={className} />;
    case 'terminal':
      return <Terminal className={className} />;
    case 'compiler':
      return <Wrench className={className} />;
    case 'debugger':
      return <Bug className={className} />;
    case 'variables':
      return <Layers className={className} />;
    case 'callstack':
      return <Activity className={className} />;
    case 'watch':
      return <Eye className={className} />;
    case 'memory':
      return <Cpu className={className} />;
    case 'execution-time':
      return <Clock className={className} />;
    case 'snippets':
      return <Bookmark className={className} />;
    case 'templates':
      return <FileCode className={className} />;
    case 'test-cases':
      return <FlaskConical className={className} />;
    case 'test-runner':
      return <PlaySquare className={className} />;
    case 'diff-viewer':
      return <GitCompare className={className} />;
    case 'history':
      return <History className={className} />;
    case 'notes':
      return <StickyNote className={className} />;
    case 'markdown':
      return <FileText className={className} />;
    case 'json':
      return <Braces className={className} />;
    case 'scratchpad':
      return <FileText className={className} />;
    case 'clipboard':
      return <ClipboardList className={className} />;
    case 'theme-editor':
      return <Palette className={className} />;
    case 'shortcuts':
      return <Keyboard className={className} />;
    case 'settings':
      return <Settings className={className} />;
    default:
      return <Code2 className={className} />;
  }
}

const CORE_IDS = new Set(['explorer', 'symbols', 'search', 'problems', 'outline', 'output', 'terminal', 'compiler']);
const PRODUCTIVITY_IDS = new Set([
  'snippets',
  'templates',
  'test-cases',
  'test-runner',
  'diff-viewer',
  'history',
  'notes',
  'markdown',
  'json',
  'scratchpad',
]);
const DEBUG_CONFIG_IDS = new Set([
  'debugger',
  'variables',
  'callstack',
  'watch',
  'memory',
  'execution-time',
  'clipboard',
  'theme-editor',
  'shortcuts',
  'settings',
]);

export function PanelView({
  panelId,
  config,
}: {
  panelId: string;
  config?: Record<string, unknown>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center text-xs text-[var(--yuzu-text-secondary)]">
          Loading panel...
        </div>
      }
    >
      {panelId === 'editor' ? (
        <CodeEditorPanel groupId={typeof config?.groupId === 'string' ? config.groupId : 'group-1'} />
      ) : CORE_IDS.has(panelId) ? (
        <CorePanels panelId={panelId} />
      ) : PRODUCTIVITY_IDS.has(panelId) ? (
        <ProductivityPanels panelId={panelId} />
      ) : DEBUG_CONFIG_IDS.has(panelId) ? (
        <DebugAndConfigPanels panelId={panelId} />
      ) : (
        <div className="p-4 text-xs text-[var(--yuzu-text-secondary)]">Unknown panel: {panelId}</div>
      )}
    </Suspense>
  );
}
