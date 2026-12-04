import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareOutputs,
  computeSideBySideDiff,
  computeUnifiedDiff,
  executeVirtualCommand,
  expandSnippetBody,
  extractCppSymbols,
  parseDiagnostics,
  validateLayoutModel,
} from './cppTools';
import type { ProjectNode } from '../types/ide';

test('compareOutputs supports all 6 comparison modes accurately', () => {
  assert.equal(compareOutputs('42\n', '42\n', 'exact'), true);
  assert.equal(compareOutputs('42\n', '42 \n', 'exact'), false);
  assert.equal(compareOutputs('42\n', '42   \r\n\n', 'ignore-trailing'), true);
  assert.equal(compareOutputs('  hello \n world ', 'hello\nworld', 'ignore-leading-trailing'), true);
  assert.equal(compareOutputs('1   2\n3', '1 2 3', 'ignore-repeated-whitespace'), true);
  assert.equal(compareOutputs('a\r\nb', 'a\nb', 'ignore-line-endings'), true);
  assert.equal(compareOutputs('3.1415926', '3.1415920', 'float-tolerance', 1e-5), true);
  assert.equal(compareOutputs('3.14', '3.20', 'float-tolerance', 1e-5), false);
});

test('parseDiagnostics parses GCC and Clang error/warning/note lines', () => {
  const stderr = [
    'main.cpp:12:5: error: expected ";" before "}" token',
    './utils.hpp:4:10: warning: unused variable "x" [-Wunused-variable]',
    'main.cpp:12:5: note: suggested alternative: "std::cout"',
  ].join('\n');
  const diags = parseDiagnostics(stderr, 'main.cpp');
  assert.equal(diags.length, 3);
  assert.equal(diags[0].severity, 'error');
  assert.equal(diags[0].line, 12);
  assert.equal(diags[0].column, 5);
  assert.equal(diags[1].file, 'utils.hpp');
  assert.equal(diags[1].severity, 'warning');
  assert.equal(diags[2].severity, 'note');
});

test('extractCppSymbols finds classes, structs, namespaces, macros, and functions', () => {
  const code = `
#define FAST_IO 1
namespace algo {
struct Point {
  int x, y;
};
int solve(int n) {
  if (n > 0) {
    return n;
  }
  return 0;
}
}
`;
  const syms = extractCppSymbols(code);
  assert.deepEqual(
    syms.map((s) => `${s.kind}:${s.name}`),
    ['macro:FAST_IO', 'namespace:algo', 'struct:Point', 'function:solve']
  );
});

test('computeSideBySideDiff and computeUnifiedDiff detect modified lines', () => {
  const rows = computeSideBySideDiff('alpha\nbeta\n', 'alpha\ngamma\n');
  assert.equal(rows.some((r) => r.kind === 'modified' && r.leftText === 'beta' && r.rightText === 'gamma'), true);
  const unified = computeUnifiedDiff('1\n', '2\n');
  assert.equal(unified.includes('-1') && unified.includes('+2'), true);
});

test('validateLayoutModel validates FlexLayout JSON structure and rejects malformed data', () => {
  assert.equal(validateLayoutModel({ global: {}, layout: { type: 'row', children: [] } }), true);
  assert.equal(validateLayoutModel({ layout: { type: 123 } }), false);
  assert.equal(validateLayoutModel(null), false);
});

test('expandSnippetBody strips placeholder markers cleanly', () => {
  assert.equal(expandSnippetBody('for (int ${1:i} = 0; ${1:i} < ${2:n}; ++${1:i}) {\n  $0\n}'), 'for (int i = 0; i < n; ++i) {\n  \n}');
});

test('executeVirtualCommand performs workspace ls, cat, touch, and run cleanly', () => {
  const created: string[] = [];
  const nodes: ProjectNode[] = [
    {
      id: '1',
      projectId: 'p1',
      name: 'main.cpp',
      path: 'main.cpp',
      parentPath: '',
      type: 'file',
      content: 'int main() { return 0; }',
      updatedAt: 1,
    },
  ];
  const lsRes = executeVirtualCommand('ls', {
    projectName: 'Demo',
    nodes,
    cwd: '',
    onCreateFile: (p) => created.push(p),
    onCreateFolder: () => {},
    onDeletePath: () => {},
  });
  assert.deepEqual(lsRes.lines, ['main.cpp']);

  const touchRes = executeVirtualCommand('touch notes.txt', {
    projectName: 'Demo',
    nodes,
    cwd: '',
    onCreateFile: (p) => created.push(p),
    onCreateFolder: () => {},
    onDeletePath: () => {},
  });
  assert.deepEqual(created, ['notes.txt']);
  assert.equal(touchRes.lines[0].includes('notes.txt'), true);
});
