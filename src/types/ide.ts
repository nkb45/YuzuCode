import type { IJsonModel } from 'flexlayout-react';

export type ThemeMode = 'dark' | 'light' | 'system';

export type CompilerKind = 'gcc' | 'clang';
export type CppStandard = 'c++11' | 'c++14' | 'c++17' | 'c++20' | 'c++23';
export type OptimizationLevel = 'O0' | 'O1' | 'O2' | 'O3';

export interface ProjectNode {
  id: string;
  projectId: string;
  name: string;
  path: string; // e.g. "src/main.cpp"
  parentPath: string; // "" for root, or "src"
  type: 'file' | 'folder';
  content: string;
  updatedAt: number;
}

export interface ProjectMeta {
  id: string;
  name: string;
  description: string;
  mainFile: string;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt: number;
}

export interface DiagnosticItem {
  id: string;
  file: string;
  line: number;
  column: number;
  severity: 'error' | 'warning' | 'note';
  message: string;
  raw?: string;
}

export interface CompilerOptions {
  compiler: CompilerKind;
  standard: CppStandard;
  optimization: OptimizationLevel;
  customFlags: string;
  warnings: boolean;
  debugInfo: boolean;
  includePaths: string;
  timeoutMs: number;
  memoryLimitMb: number;
}

export interface ExecutionResult {
  id: string;
  timestamp: number;
  ok: boolean;
  compilerUsed: string;
  standard: CppStandard;
  optimization: OptimizationLevel;
  mainFile: string;
  compileCode: number;
  compileStdout: string;
  compileStderr: string;
  runCode: number | null;
  runSignal: string | null;
  stdout: string;
  stderr: string;
  executionTimeMs: number;
  timedOut: boolean;
  errorMessage?: string;
  diagnostics: DiagnosticItem[];
}

export interface SnippetItem {
  id: string;
  prefix: string;
  title: string;
  category: string;
  tags: string[];
  favorite: boolean;
  folder: string;
  description: string;
  body: string;
  updatedAt: number;
}

export interface TemplateItem {
  id: string;
  name: string;
  category: string;
  description: string;
  defaultFilename: string;
  content: string;
  updatedAt: number;
}

export type ComparisonMode =
  | 'exact'
  | 'ignore-trailing'
  | 'ignore-leading-trailing'
  | 'ignore-repeated-whitespace'
  | 'ignore-line-endings'
  | 'float-tolerance';

export type TestVerdict = 'AC' | 'WA' | 'TLE' | 'RE' | 'CE' | 'PENDING' | 'SKIPPED';

export interface TestCaseItem {
  id: string;
  projectId: string;
  name: string;
  group: string;
  input: string;
  expectedOutput: string;
  enabled: boolean;
  lastVerdict?: TestVerdict;
  lastActualOutput?: string;
  lastErrorOutput?: string;
  lastTimeMs?: number;
}

export interface HistoryEntry {
  id: string;
  projectId: string;
  kind: 'snapshot' | 'compile' | 'test-run';
  label: string;
  filePath?: string;
  codeSnapshot?: string;
  summary: string;
  timestamp: number;
}

export interface NoteItem {
  id: string;
  projectId: string;
  title: string;
  folder: string;
  content: string;
  updatedAt: number;
}

export interface SavedLayout {
  id: string;
  name: string;
  builtIn?: boolean;
  model: IJsonModel;
  floatingPanels: FloatingPanelState[];
  updatedAt: number;
}

export interface FloatingPanelState {
  instanceId: string;
  panelId: string;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  minimized: boolean;
  maximized: boolean;
  zIndex: number;
}

export interface EditorSettings {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  tabSize: number;
  insertSpaces: boolean;
  wordWrap: boolean;
  lineNumbers: boolean;
  minimap: boolean;
  bracketGuides: boolean;
  highlightActiveLine: boolean;
  autoSave: boolean;
  autoFormatOnSave: boolean;
}

export interface ThemePaletteOverrides {
  darkAccent: string;
  lightAccent: string;
  uiDensity: 'compact' | 'comfortable';
}

export interface ShortcutBinding {
  id: string;
  commandId: string;
  label: string;
  keys: string; // e.g. "Ctrl+Enter"
}

export interface ActivityBarItemConfig {
  panelId: string;
  label: string;
  visible: boolean;
}

export interface IdeSettings {
  theme: ThemeMode;
  editor: EditorSettings;
  palette: ThemePaletteOverrides;
  comparisonMode: ComparisonMode;
  floatTolerance: number;
  historyRetentionCount: number;
  restoreLastLayout: boolean;
  showActivityBar: boolean;
  showActivityBarLabels: boolean;
  activityBarOrder: ActivityBarItemConfig[];
}

export interface ClipboardItem {
  id: string;
  text: string;
  copiedAt: number;
  sourceFile?: string;
}

export type PanelCategory = 'Core' | 'Debug' | 'Productivity' | 'Configuration';

export interface PanelDefinition {
  id: string;
  name: string;
  category: PanelCategory;
  defaultLocation: 'left' | 'right' | 'bottom' | 'center';
  defaultSize: number;
  minSize: { width: number; height: number };
  allowMultiple: boolean;
  floatable: boolean;
  duplicatable: boolean;
  description: string;
}

export interface CommandDefinition {
  id: string;
  title: string;
  category: string;
  shortcut?: string;
}
