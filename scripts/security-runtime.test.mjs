import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const url = new URL('../vscode-extension/scripts/validate-runtime-dependencies.mjs', import.meta.url);
const runtime = fs.existsSync(url) ? await import(url) : {};

test('tooling cannot enter a runtime bundle even when nested', () => {
  assert.equal(typeof runtime.validateRuntimeInputs, 'function');
  assert.ok(runtime.validateRuntimeInputs(['node_modules/parent/node_modules/handlebars/lib/index.js'], {}).length);
});
test('runtime brace-expansion is checked against its own nested lock path', () => {
  assert.equal(typeof runtime.validateRuntimeInputs, 'function');
  assert.ok(runtime.validateRuntimeInputs(['node_modules/parent/node_modules/brace-expansion/index.js'], { 'node_modules/parent/node_modules/brace-expansion': { version: '2.1.0' } }).length);
  assert.deepEqual(runtime.validateRuntimeInputs(['node_modules/parent/node_modules/brace-expansion/index.js'], { 'node_modules/parent/node_modules/brace-expansion': { version: '2.1.8' } }), []);
});
test('missing runtime package metadata fails closed', () => {
  assert.equal(typeof runtime.validateRuntimeInputs, 'function');
  assert.ok(runtime.validateRuntimeInputs(['node_modules/brace-expansion/index.js'], {}).length);
});
for (const [name, oldVersion, fixedVersion] of [['cross-spawn','7.1.0','7.1.1'],['handlebars','4.7.9','4.7.10'],['browserslist','4.28.6','4.28.7'],['markdown-it','14.3.2','14.3.3'],['source-map-js','1.2.1','1.2.2'],['brace-expansion','2.1.0','2.1.7']]) {
  test(`dependency floor rejects vulnerable ${name} at any depth`, () => {
    assert.equal(typeof runtime.validateDependencyFloors, 'function');
    const key = `node_modules/parent/node_modules/${name}`;
    assert.ok(runtime.validateDependencyFloors({ [key]: { version: oldVersion } }).length);
    assert.deepEqual(runtime.validateDependencyFloors({ [key]: { version: fixedVersion } }), []);
  });
}

test('bundle evidence resolves the innermost installed package', () => {
  assert.equal(typeof runtime.runtimePackagePaths, 'function');
  const packages = { 'node_modules/parent': { version: '1.0.0' }, 'node_modules/parent/node_modules/child': { version: '2.0.0' } };
  assert.deepEqual(runtime.runtimePackagePaths(['node_modules/parent/node_modules/child/index.js'], packages), ['node_modules/parent/node_modules/child']);
});
test('unknown bundled package cannot become proof of development-only scope', () => {
  assert.equal(typeof runtime.runtimePackagePaths, 'function');
  assert.throws(() => runtime.runtimePackagePaths(['node_modules/unknown/index.js'], {}), /lockfile/);
});

test('Vite virtual CommonJS module ids retain their real package identity', () => {
  const modulePath = '\0' + fileURLToPath(new URL('../vscode-extension/node_modules/react/jsx-runtime.js', import.meta.url)) + '?commonjs-module';
  assert.deepEqual(runtime.runtimePackagePaths([modulePath], { 'node_modules/react': { version: '18.3.1' } }), ['node_modules/react']);
});
