import React, { useEffect, useMemo, useRef } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentUnit,
  HighlightStyle,
  syntaxHighlighting,
} from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap, autocompletion, type CompletionContext } from '@codemirror/autocomplete';
import { searchKeymap, openSearchPanel } from '@codemirror/search';
import { linter, lintGutter, type Diagnostic as CmDiagnostic } from '@codemirror/lint';
import { cpp } from '@codemirror/lang-cpp';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { tags } from '@lezer/highlight';
import { Bug, Columns, FilePlus, Search, Sparkles, X } from 'lucide-react';
import { useIdeStore } from '../stores/useIdeStore';
import { expandSnippetBody, formatCppSourceSimple } from '../utils/cppTools';

const CPP_STD_COMPLETIONS = [
  { label: 'std::cout', type: 'variable', detail: 'ostream' },
  { label: 'std::cin', type: 'variable', detail: 'istream' },
  { label: 'std::cerr', type: 'variable', detail: 'ostream' },
  { label: 'std::endl', type: 'function', detail: 'flush newline' },
  { label: 'std::vector', type: 'class', detail: '<vector>' },
  { label: 'std::string', type: 'class', detail: '<string>' },
  { label: 'std::map', type: 'class', detail: '<map>' },
  { label: 'std::unordered_map', type: 'class', detail: '<unordered_map>' },
  { label: 'std::set', type: 'class', detail: '<set>' },
  { label: 'std::pair', type: 'class', detail: '<utility>' },
  { label: 'std::sort', type: 'function', detail: '<algorithm>' },
  { label: 'std::lower_bound', type: 'function', detail: '<algorithm>' },
  { label: 'std::accumulate', type: 'function', detail: '<numeric>' },
  { label: 'std::min', type: 'function', detail: '<algorithm>' },
  { label: 'std::max', type: 'function', detail: '<algorithm>' },
  { label: 'std::ios::sync_with_stdio(false);', type: 'snippet', detail: 'fast I/O' },
  { label: '#include <iostream>', type: 'keyword', detail: 'header' },
  { label: '#include <vector>', type: 'keyword', detail: 'header' },
  { label: '#include <algorithm>', type: 'keyword', detail: 'header' },
  { label: 'constexpr', type: 'keyword' },
  { label: 'nullptr', type: 'keyword' },
  { label: 'namespace', type: 'keyword' },
  { label: 'template <typename T>', type: 'keyword' },
];

const yuzuDarkHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#C792EA' },
  { tag: [tags.name, tags.deleted, tags.character, tags.macroName], color: '#E6E8EC' },
  { tag: [tags.function(tags.variableName), tags.labelName], color: '#82AAFF' },
  { tag: [tags.color, tags.constant(tags.name), tags.standard(tags.name)], color: '#F78C6C' },
  { tag: [tags.definition(tags.name), tags.separator], color: '#E6E8EC' },
  { tag: [tags.typeName, tags.className, tags.number, tags.changed, tags.annotation, tags.modifier, tags.self, tags.namespace], color: '#E5BD72' },
  { tag: [tags.operator, tags.operatorKeyword, tags.url, tags.escape, tags.regexp, tags.link, tags.special(tags.string)], color: '#89DDFF' },
  { tag: [tags.meta, tags.comment], color: '#6E7785', fontStyle: 'italic' },
  { tag: tags.string, color: '#A3D977' },
  { tag: tags.bool, color: '#F78C6C' },
]);

const yuzuLightHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#7A3E9D' },
  { tag: [tags.name, tags.deleted, tags.character, tags.macroName], color: '#292C26' },
  { tag: [tags.function(tags.variableName), tags.labelName], color: '#2B5B9E' },
  { tag: [tags.color, tags.constant(tags.name), tags.standard(tags.name)], color: '#B05A2B' },
  { tag: [tags.typeName, tags.className, tags.number, tags.annotation, tags.modifier, tags.namespace], color: '#9C6B14' },
  { tag: [tags.operator, tags.operatorKeyword], color: '#2E7D8B' },
  { tag: [tags.meta, tags.comment], color: '#74786F', fontStyle: 'italic' },
  { tag: tags.string, color: '#568B4C' },
]);

export default function CodeEditorPanel({ groupId = 'group-1' }: { groupId?: string }) {
  const {
    nodes,
    editorGroups,
    dirtyFiles,
    diagnostics,
    snippets,
    settings,
    cursorPosition,
    pendingJump,
    pendingSnippetInsert,
    breakpoints,
    openFileInEditor,
    closeTabInGroup,
    setActiveGroup,
    updateFileContent,
    saveFile,
    setCursorPosition,
    splitEditorGroup,
    addClipboardItem,
    toggleBreakpoint,
    createFile,
  } = useIdeStore();

  const group = editorGroups[groupId] || { openFiles: [], activeFile: null };
  const activeFilePath = group.activeFile;
  const activeNode = useMemo(
    () => nodes.find((n) => n.type === 'file' && n.path === activeFilePath) || null,
    [nodes, activeFilePath]
  );

  const editorHostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const themeCompartmentRef = useRef(new Compartment());
  const langCompartmentRef = useRef(new Compartment());
  const settingsCompartmentRef = useRef(new Compartment());
  const activeFileRef = useRef<string | null>(activeFilePath);
  activeFileRef.current = activeFilePath;

  const isDarkResolved = useMemo(() => {
    if (settings.theme === 'dark') return true;
    if (settings.theme === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
  }, [settings.theme]);

  const buildCmTheme = (dark: boolean) => [
    EditorView.theme(
      {
        '&': {
          height: '100%',
          backgroundColor: dark ? '#17191F' : '#FFFFFF',
          color: dark ? '#E6E8EC' : '#292C26',
          fontSize: `${settings.editor.fontSize}px`,
          fontFamily: `"${settings.editor.fontFamily}", "JetBrains Mono", monospace`,
        },
        '.cm-content': {
          lineHeight: String(settings.editor.lineHeight),
          padding: '8px 0',
          caretColor: dark ? '#A3D977' : '#789E4F',
        },
        '.cm-gutters': {
          backgroundColor: dark ? '#1E2128' : '#EFEEE8',
          color: dark ? '#6E7785' : '#74786F',
          borderRight: `1px solid ${dark ? '#353A43' : '#DDDCD4'}`,
        },
        '.cm-activeLine': {
          backgroundColor: dark ? 'rgba(48, 54, 64, 0.42)' : 'rgba(233, 232, 225, 0.55)',
        },
        '.cm-activeLineGutter': {
          backgroundColor: dark ? '#252932' : '#E9E8E1',
          color: dark ? '#E6E8EC' : '#292C26',
        },
        '.cm-selectionBackground, ::selection': {
          backgroundColor: dark ? 'rgba(163, 217, 119, 0.22) !important' : 'rgba(120, 158, 79, 0.22) !important',
        },
      },
      { dark }
    ),
    syntaxHighlighting(dark ? yuzuDarkHighlight : yuzuLightHighlight),
  ];

  const getLanguageExt = (filename: string) => {
    if (/\.json$/i.test(filename)) return json();
    if (/\.md$/i.test(filename)) return markdown();
    return cpp();
  };

  // Mount CodeMirror instance once per group panel
  useEffect(() => {
    if (!editorHostRef.current) return;

    const snippetCompletionSource = (context: CompletionContext) => {
      const word = context.matchBefore(/[\w:#]+/);
      if (!word || (word.from === word.to && !context.explicit)) return null;

      const userSnippets = useIdeStore.getState().snippets.map((s) => ({
        label: s.prefix,
        type: 'snippet',
        detail: s.title,
        info: s.description,
        apply: expandSnippetBody(s.body),
      }));

      return {
        from: word.from,
        options: [...userSnippets, ...CPP_STD_COMPLETIONS],
      };
    };

    const cmLinter = linter((view) => {
      const currentPath = activeFileRef.current;
      if (!currentPath) return [];
      const diags = useIdeStore.getState().diagnostics.filter(
        (d) => d.file === currentPath || currentPath.endsWith(`/${d.file}`) || d.file === currentPath.split('/').pop()
      );
      const doc = view.state.doc;
      const result: CmDiagnostic[] = [];
      for (const d of diags) {
        if (d.line < 1 || d.line > doc.lines) continue;
        const lineInfo = doc.line(d.line);
        const from = Math.min(lineInfo.to, lineInfo.from + Math.max(0, d.column - 1));
        const to = Math.min(lineInfo.to, Math.max(from + 1, lineInfo.to));
        result.push({
          from,
          to,
          severity: d.severity === 'warning' ? 'warning' : d.severity === 'note' ? 'info' : 'error',
          message: d.message,
        });
      }
      return result;
    });

    const state = EditorState.create({
      doc: activeNode?.content || '',
      extensions: [
        history(),
        foldGutter(),
        bracketMatching(),
        closeBrackets(),
        lintGutter(),
        cmLinter,
        autocompletion({ override: [snippetCompletionSource] }),
        keymap.of([
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          ...foldKeymap,
          indentWithTab,
        ]),
        themeCompartmentRef.current.of(buildCmTheme(isDarkResolved)),
        langCompartmentRef.current.of(getLanguageExt(activeFilePath || 'main.cpp')),
        settingsCompartmentRef.current.of([
          settings.editor.lineNumbers ? lineNumbers() : [],
          settings.editor.highlightActiveLine ? [highlightActiveLine(), highlightActiveLineGutter()] : [],
          settings.editor.wordWrap ? EditorView.lineWrapping : [],
          indentUnit.of(settings.editor.insertSpaces ? ' '.repeat(settings.editor.tabSize) : '\t'),
          EditorState.tabSize.of(settings.editor.tabSize),
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && activeFileRef.current) {
            updateFileContent(activeFileRef.current, update.state.doc.toString());
          }
          if (update.selectionSet) {
            const head = update.state.selection.main.head;
            const lineObj = update.state.doc.lineAt(head);
            setCursorPosition(lineObj.number, head - lineObj.from + 1);
          }
        }),
        EditorView.domEventHandlers({
          copy: (_e, view) => {
            const sel = view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to);
            if (sel) addClipboardItem(sel, activeFileRef.current || undefined);
          },
          focus: () => {
            setActiveGroup(groupId);
          },
        }),
      ],
    });

    const view = new EditorView({ state, parent: editorHostRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [groupId]);

  // Sync active file content into CodeMirror when switching tabs or restoring history
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !activeNode) return;
    const currentDoc = view.state.doc.toString();
    if (currentDoc !== activeNode.content) {
      view.dispatch({
        changes: { from: 0, to: currentDoc.length, insert: activeNode.content },
        effects: langCompartmentRef.current.reconfigure(getLanguageExt(activeNode.path)),
      });
    } else {
      view.dispatch({
        effects: langCompartmentRef.current.reconfigure(getLanguageExt(activeNode.path)),
      });
    }
  }, [activeFilePath, activeNode?.content]);

  // Reconfigure theme & editor settings live
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: [
        themeCompartmentRef.current.reconfigure(buildCmTheme(isDarkResolved)),
        settingsCompartmentRef.current.reconfigure([
          settings.editor.lineNumbers ? lineNumbers() : [],
          settings.editor.highlightActiveLine ? [highlightActiveLine(), highlightActiveLineGutter()] : [],
          settings.editor.wordWrap ? EditorView.lineWrapping : [],
          indentUnit.of(settings.editor.insertSpaces ? ' '.repeat(settings.editor.tabSize) : '\t'),
          EditorState.tabSize.of(settings.editor.tabSize),
        ]),
      ],
    });
  }, [isDarkResolved, settings.editor]);

  // Handle jump-to-location from Problems / Outline / Symbol Explorer
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !pendingJump || pendingJump.filePath !== activeFilePath) return;
    const doc = view.state.doc;
    const lineNum = Math.max(1, Math.min(doc.lines, pendingJump.line));
    const line = doc.line(lineNum);
    const pos = Math.min(line.to, line.from + Math.max(0, pendingJump.column - 1));
    view.dispatch({
      selection: { anchor: pos },
      effects: EditorView.scrollIntoView(pos, { y: 'center' }),
    });
    view.focus();
  }, [pendingJump, activeFilePath]);

  // Handle snippet insertion
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !pendingSnippetInsert || !activeFilePath) return;
    const sel = view.state.selection.main;
    view.dispatch({
      changes: { from: sel.from, to: sel.to, insert: pendingSnippetInsert.text },
      selection: { anchor: sel.from + pendingSnippetInsert.text.length },
    });
    view.focus();
  }, [pendingSnippetInsert]);

  const handleFormat = () => {
    if (!activeNode) return;
    const formatted = formatCppSourceSimple(activeNode.content, settings.editor.tabSize);
    updateFileContent(activeNode.path, formatted);
    saveFile(activeNode.path, true);
  };

  const hasBreakpointOnCurrentLine = Boolean(
    activeFilePath && breakpoints.some((b) => b.filePath === activeFilePath && b.line === cursorPosition.line)
  );

  return (
    <div className="h-full flex flex-col bg-[var(--yuzu-bg-panel)] overflow-hidden">
      {/* Editor Tab Strip */}
      <div className="h-8 border-b border-[var(--yuzu-border)] bg-[var(--yuzu-bg-secondary)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center overflow-x-auto h-full min-w-0">
          {group.openFiles.map((filePath) => {
            const isActive = filePath === activeFilePath;
            const isDirty = Boolean(dirtyFiles[filePath]);
            const name = filePath.split('/').pop() || filePath;
            return (
              <div
                key={filePath}
                className={`h-full flex items-center gap-1.5 px-3 border-r border-[var(--yuzu-border)] text-xs shrink-0 ${
                  isActive
                    ? 'bg-[var(--yuzu-bg-panel)] text-[var(--yuzu-text-primary)] font-medium shadow-[inset_0_2px_0_var(--yuzu-accent)]'
                    : 'text-[var(--yuzu-text-secondary)] hover:bg-[var(--yuzu-bg-elevated)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openFileInEditor(filePath, groupId)}
                  className="truncate max-w-[140px]"
                  title={filePath}
                >
                  {name}
                </button>
                {isDirty && <span className="text-[var(--yuzu-accent)]" title="Unsaved changes">•</span>}
                <button
                  type="button"
                  onClick={() => closeTabInGroup(filePath, groupId)}
                  aria-label={`Close ${name}`}
                  className="p-0.5 rounded hover:bg-[var(--yuzu-bg-elevated)] text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)]"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1 px-2 shrink-0">
          {activeFilePath && (
            <>
              <button
                type="button"
                title="Find / Replace in Editor (Ctrl+F)"
                aria-label="Find in Editor"
                onClick={() => viewRef.current && openSearchPanel(viewRef.current)}
                className="p-1 rounded hover:bg-[var(--yuzu-bg-elevated)] text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)]"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Format C++ Source"
                aria-label="Format C++ Source"
                onClick={handleFormat}
                className="p-1 rounded hover:bg-[var(--yuzu-bg-elevated)] text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)]"
              >
                <Sparkles className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Toggle Breakpoint at Current Line"
                aria-label="Toggle Breakpoint"
                onClick={() => toggleBreakpoint(activeFilePath, cursorPosition.line)}
                className={`p-1 rounded hover:bg-[var(--yuzu-bg-elevated)] ${
                  hasBreakpointOnCurrentLine ? 'text-[var(--yuzu-error)]' : 'text-[var(--yuzu-text-secondary)]'
                }`}
              >
                <Bug className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            title="Split Editor Right"
            aria-label="Split Editor Right"
            onClick={splitEditorGroup}
            className="p-1 rounded hover:bg-[var(--yuzu-bg-elevated)] text-[var(--yuzu-text-secondary)] hover:text-[var(--yuzu-text-primary)]"
          >
            <Columns className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Editor Surface or Empty State */}
      {activeNode ? (
        <div ref={editorHostRef} className="flex-1 min-h-0 overflow-hidden" data-testid={`codemirror-${groupId}`} />
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3 text-[var(--yuzu-text-secondary)]">
          <p className="text-sm font-medium text-[var(--yuzu-text-primary)]">No file open in this editor group</p>
          <p className="text-xs max-w-sm">
            Select a file from the File Explorer, press Ctrl+P to Quick Open, or create a new C++ source file.
          </p>
          <button
            type="button"
            onClick={() => createFile('untitled.cpp', '#include <iostream>\n\nint main() {\n  return 0;\n}\n')}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-[var(--yuzu-accent)] text-[var(--yuzu-accent-contrast)]"
          >
            <FilePlus className="w-3.5 h-3.5" />
            <span>New C++ File</span>
          </button>
        </div>
      )}
    </div>
  );
}
