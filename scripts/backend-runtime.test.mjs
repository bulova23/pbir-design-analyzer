import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateBackendRuntime } from '../vscode-extension/scripts/backend-runtime-contract.mjs';
const target = { target: 'linux-x64', runtimeId: 'linux-x64', selfContained: false };
const config = () => ({ runtimeOptions: { tfm: 'net10.0', framework: { name: 'Microsoft.NETCore.App', version: '10.0.0' } } });
const deps = () => ({
  runtimeTarget: { name: '.NETCoreApp,Version=v10.0/linux-x64' },
  targets: { '.NETCoreApp,Version=v10.0/linux-x64': { 'ModelingLanguageServer/1.0.0': { runtime: { 'ModelingLanguageServer.dll': {} } } } },
  libraries: { 'ModelingLanguageServer/1.0.0': { type: 'project' } },
});
function bundledDeps(prefix = '') {
  const runtime = `${prefix}Microsoft.NETCore.App.Runtime.win-arm64/10.0.16`;
  return {
    runtimeTarget: { name: '.NETCoreApp,Version=v10.0/win-arm64' },
    targets: { '.NETCoreApp,Version=v10.0/win-arm64': {
      'ModelingLanguageServer/1.0.0': { runtime: { 'ModelingLanguageServer.dll': {} } },
      [runtime]: { runtime: { 'System.Private.CoreLib.dll': {} } },
    } },
    libraries: { 'ModelingLanguageServer/1.0.0': { type: 'project' }, [runtime]: { type: 'runtimepack' } },
  };
}
function validate(c = config(), d = deps(), t = target) {
  return validateBackendRuntime(c, d, t);
}
test('framework-dependent packages require .NET 10 and their declared RID', () => assert.doesNotThrow(() => validate()));
for (const [name, mutate] of [
  ['old target', c => c.runtimeOptions.tfm = 'net8.0'],
  ['old framework', c => c.runtimeOptions.framework.version = '8.0.34'],
  ['unexpected self-contained mode', c => { c.runtimeOptions.includedFrameworks = [c.runtimeOptions.framework]; delete c.runtimeOptions.framework; }],
]) test(`rejects ${name}`, () => { const c = config(); mutate(c); assert.throws(() => validate(c)); });
test('rejects wrong dependency RID even if the runtime config looks correct', () => {
  const d = deps(); d.runtimeTarget.name = '.NETCoreApp,Version=v10.0/win-x64'; assert.throws(() => validate(config(), d));
});
test('self-contained Windows ARM64 proves its bundled serviced runtime version', () => {
  const t = { target: 'win32-arm64', runtimeId: 'win-arm64', selfContained: true };
  const c = { runtimeOptions: { tfm: 'net10.0', includedFrameworks: [{ name: 'Microsoft.NETCore.App', version: '10.0.16' }] } };
  const d = bundledDeps();
  assert.doesNotThrow(() => validate(c,d,t));
  const mismatch = structuredClone(d); mismatch.libraries = { 'Microsoft.NETCore.App.Runtime.win-arm64/10.0.3': {} }; assert.throws(() => validate(c,mismatch,t));
  c.runtimeOptions.includedFrameworks[0].version = '10.0.3'; assert.throws(() => validate(c,mismatch,t));
});
test('self-contained target cannot declare a prerequisite-only framework', () => assert.throws(() => validate(config(), deps(), { ...target, selfContained: true })));

test('SDK 10 runtimepack library names prove the bundled runtime identity', () => {
  const t = { target: 'win32-arm64', runtimeId: 'win-arm64', selfContained: true };
  const c = { runtimeOptions: { tfm: 'net10.0', includedFrameworks: [{ name: 'Microsoft.NETCore.App', version: '10.0.16' }] } };
  const d = bundledDeps('runtimepack.');
  assert.doesNotThrow(() => validate(c,d,t));
  assert.throws(() => validate(config(), d, { ...t, selfContained: false }));
});

for (const [name, mutate] of [
  ['missing target graphs', d => delete d.targets],
  ['missing libraries', d => delete d.libraries],
  ['wrong selected graph', d => d.targets = { '.NETCoreApp,Version=v10.0/win-x64': { 'ModelingLanguageServer/1.0.0': {} } }],
]) test(`rejects incomplete deps metadata: ${name}`, () => {
  const d = deps();
  mutate(d); assert.throws(() => validate(config(),d));
});

test('dependency manifests must include the application library and executable assembly', () => {
  const d = deps(); delete d.libraries['ModelingLanguageServer/1.0.0']; assert.throws(() => validate(config(),d));
  const empty = deps(); empty.targets[empty.runtimeTarget.name]['ModelingLanguageServer/1.0.0'].runtime = {}; assert.throws(() => validate(config(),empty));
});
test('a runtime pack listed outside the selected target cannot prove bundling', () => {
  const d = bundledDeps('runtimepack.'); delete d.targets[d.runtimeTarget.name]['runtimepack.Microsoft.NETCore.App.Runtime.win-arm64/10.0.16'];
  const c = { runtimeOptions: { tfm: 'net10.0', includedFrameworks: [{ name: 'Microsoft.NETCore.App', version: '10.0.16' }] } };
  assert.throws(() => validate(c,d,{ runtimeId: 'win-arm64', selfContained: true }));
});
