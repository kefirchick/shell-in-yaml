const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const path = require('node:path');
const localRequire = createRequire(path.resolve('out/extension.js'));
const source = fs.readFileSync('out/extension.js', 'utf8');

async function setup() {
  const exports = {}, events = {}, subscriptions = [];
  let provider, reads = 0, lines = 0;
  const grammar = { tokenizeLine: line => ({
    ruleStack: ++lines, tokens: [{ startIndex: 0, endIndex: line.length, scopes: ['support.function'] }]
  }) };
  const listen = name => fn => { events[name] = fn; return { dispose() {} }; };
  const api = {
    extensions: { getExtension: () => ({ extensionPath: '/' }) },
    Disposable: class { constructor(fn) { this.dispose = fn; } },
    SemanticTokensLegend: class {},
    SemanticTokensBuilder: class {
      tokens = [];
      push({ start, end }, type) { this.tokens.push([start, end, type]); }
      build() { return this.tokens; }
    },
    Range: class { constructor(start, end) { Object.assign(this, { start, end }); } },
    RelativePattern: class {},
    languages: {
      match: () => 1,
      registerDocumentRangeSemanticTokensProvider(_, value) { provider = value; return { dispose() {} }; }
    },
    workspace: {
      getConfiguration: (_, doc) => ({ get: key => doc.folder[key] }),
      getWorkspaceFolder: uri => uri.doc.folder,
      onDidChangeConfiguration: listen('config'), onDidChangeWorkspaceFolders: listen('folders'),
      onDidCloseTextDocument: listen('close'), onDidChangeTextDocument: listen('edit')
    }
  };
  vm.runInNewContext(source, { exports, require: name => {
    if (name === 'vscode') return api;
    if (name === './shell') return { loadShell: async () => grammar };
    return localRequire(name);
  } });
  await exports.activate({ subscriptions });
  function document(text = 'script: echo', folder = { uri: '/a' }) {
    const doc = { text, folder, version: 1, languageId: 'yaml',
      getText() { reads++; return this.text; }, offsetAt: x => x, positionAt: x => x };
    doc.uri = { doc, path: '/a/test.yml', toString() { return this.path; } };
    return doc;
  }
  const request = (doc, start = 0, end = doc.text.length, cancel = {}) =>
    provider.provideDocumentRangeSemanticTokens(doc, { start, end }, cancel);
  return { document, request, events, reads: () => reads, lines: () => lines,
    dispose: () => subscriptions.forEach(s => s.dispose()) };
}

test('Последовательные диапазоны требуют одного чтения и анализа', async () => {
  const { request, document, reads, lines } = await setup();
  const doc = document();
  assert.deepEqual(await request(doc, 0, 10), [[8, 10, 'function']]);
  assert.deepEqual(await request(doc, 9), [[9, 12, 'function']]);
  assert.equal(reads(), 1);
  assert.equal(lines(), 1);
});

test('Параллельные окна одной версии и полный ответ после отмены', async () => {
  const { document, request, reads } = await setup();
  const doc = document();
  const cancellation = {};
  const pending = request(doc, 0, 10, cancellation);
  cancellation.isCancellationRequested = true;
  assert.equal(await pending, undefined);
  assert.equal(await request(doc, 0, 12, cancellation), undefined);
  assert.equal(reads(), 1);
  assert.deepEqual(await Promise.all([request(doc, 0, 10), request(doc, 9)]),
    [[[8, 10, 'function']], [[9, 12, 'function']]]);
  assert.deepEqual(await request(doc), [[8, 12, 'function']]);
});

test('Старая версия не вытесняет новую', async () => {
  const { document, request, reads } = await setup();
  const doc = document();
  const stale = request(doc);
  doc.text = 'script: pwd';
  doc.version++;
  const current = request(doc);
  assert.equal(await stale, undefined);
  assert.deepEqual(await current, [[8, 11, 'function']]);
  assert.deepEqual(await request(doc), [[8, 11, 'function']]);
  assert.equal(reads(), 2);
});

test('Изменение контекста во время анализа отменяет выдачу', async () => {
  const { document, request, events, dispose } = await setup();
  const doc = document();
  for (const change of [() => events.folders(), () => events.close(doc),
    () => { doc.languageId = 'text'; }, () => {
      doc.folder.exclusions = [{ paths: ['script'] }];
      events.config({ affectsConfiguration: () => true });
    }]) {
    const stale = request(doc);
    change();
    assert.equal(await stale, undefined);
  }
  assert.deepEqual(await request(doc), []);
  doc.version++;
  const pending = request(doc);
  dispose();
  assert.equal(await pending, undefined);
});

test('Версия, закрытие и повторное открытие того же URI', async () => {
  const { document, request, events } = await setup();
  const doc = document();
  assert.deepEqual(await request(doc), [[8, 12, 'function']]);
  doc.text = '\nscript: echo';
  doc.version++;
  events.edit({ document: doc, contentChanges: [{}] });
  assert.deepEqual(await request(doc), [[9, 13, 'function']]);
  doc.folder.exclusions = [{ paths: ['script'] }];
  events.config({ affectsConfiguration: () => true });
  assert.deepEqual(await request(doc), []);
  events.close(doc);
  const reopened = document('script: pwd');
  reopened.version = doc.version;
  assert.deepEqual(await request(reopened), [[8, 11, 'function']]);
});

test('Правила и исключения зависят от папки и языка при одной версии', async () => {
  const { document, request, events } = await setup();
  const a = document('custom: echo'), b = document(a.text, { uri: '/b' });
  b.uri.path = '/b/test.yml';
  const rules = [{ files: ['*.yml'], paths: ['custom'], language: 'bash' }];
  a.folder.rules = rules;
  assert.equal((await request(a)).length, 1);
  assert.deepEqual(await request(b), []);
  a.folder = b.folder;
  events.folders();
  assert.deepEqual(await request(a), []);
  b.folder.rules = rules;
  assert.equal((await request(b)).length, 1);
  b.folder.exclusions = [{ languageIds: ['custom'] }];
  b.languageId = 'custom';
  assert.deepEqual(await request(b), []);
  b.languageId = 'yaml';
  assert.equal((await request(b)).length, 1);
  b.folder.rules = [];
  assert.deepEqual(await request(b), []);
});

for (const failure of ['missing', 'grammar', 'wasm', 'empty']) {
  test('Activation with an unavailable resource — ' + failure, async () => {
    const messages = [], logs = [];
    let registrations = 0, loads = 0;
    const exports = {};
    const api = {
      extensions: { getExtension: () => failure === 'missing' ? undefined : { extensionPath: '/installed' } },
      window: {
        createOutputChannel: () => ({ appendLine: s => logs.push(s), dispose() {} }),
        showWarningMessage: async s => { messages.push(s); }
      },
      languages: { registerDocumentRangeSemanticTokensProvider: () => { registrations++; } }
    };
    vm.runInNewContext(source, { exports, require: name => {
      if (name === 'vscode') return api;
      if (name === './shell') return { loadShell: async () => {
        loads++;
        if (failure === 'empty') return null;
        throw Error('unavailable ' + failure);
      } };
      return localRequire(name);
    } });
    const context = { subscriptions: [] };
    await exports.activate(context);
    assert.equal(registrations, 0);
    assert.equal(messages.length, 1);
    assert.equal(logs.length, 1);
    assert.equal(loads, failure === 'missing' ? 0 : 1);
    assert.match(messages[0], /reload the window/);
    assert(!logs[0].includes('echo'));
    context.subscriptions.forEach(d => d.dispose());
  });
}
