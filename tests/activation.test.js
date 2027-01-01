const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const path = require('node:path');
const localRequire = createRequire(path.resolve('out/extension.js'));
const source = fs.readFileSync('out/extension.js', 'utf8');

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
