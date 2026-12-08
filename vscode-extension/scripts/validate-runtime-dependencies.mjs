import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { build as buildExtension } from 'esbuild';
import { build as buildWebview } from 'vite';
import { extensionBuildOptions } from './extension-build-options.mjs';
const require = createRequire(import.meta.url);
const semver = require('semver');
const root = fileURLToPath(new URL('..', import.meta.url));
const forbidden = ['cross-spawn', 'handlebars', 'browserslist', 'markdown-it', 'source-map-js'];
const floors = {
  'cross-spawn': '>=6.0.8 <7 || >=7.1.1',
  handlebars: '>=4.7.10',
  browserslist: '>=4.28.7',
  'markdown-it': '>=14.3.3 <15 || >=15.0.3',
  'source-map-js': '>=1.2.2',
  'brace-expansion': '>=2.1.7 <3 || >=5.0.12',
};

export function validateDependencyFloors(packages) {
  const failures = [];
  for (const [key, pkg] of Object.entries(packages)) {
    const name = key.split('node_modules/').at(-1);
    if (floors[name] && !semver.satisfies(pkg.version ?? '', floors[name])) failures.push(`Vulnerable dependency floor: ${key}@${pkg.version}`);
  }
  return failures;
}

function normalizeInput(input) {
  const realPath = input.replace(/^\0/, '');
  return (path.isAbsolute(realPath) ? path.relative(root, realPath) : realPath).replaceAll('\\', '/');
}

export function validateRuntimeInputs(inputs, packages) {
  const failures = [];
  for (const input of inputs) {
    const normalized = normalizeInput(input);
    for (const name of forbidden) {
      if (`/${normalized}`.includes(`/node_modules/${name}/`)) failures.push(`Tooling dependency in runtime bundle: ${name}`);
    }
    const match = normalized.match(/^(.*node_modules\/brace-expansion)\//);
    if (match && !semver.satisfies(packages[match[1]]?.version ?? '', floors['brace-expansion'])) failures.push(`Unpatched or unknown runtime dependency: ${match[1]}`);
  }
  return [...new Set(failures)];
}

export function runtimePackagePaths(inputs, packages) {
  const paths = Object.keys(packages).filter(key => key.startsWith('node_modules/')).sort((a, b) => b.length - a.length);
  const bundled = new Set();
  for (const input of inputs) {
    const normalized = normalizeInput(input);
    if (!normalized.includes('node_modules/')) continue;
    const key = paths.find(candidate => normalized.startsWith(`${candidate}/`));
    if (!key) throw new Error(`Runtime module absent from lockfile: ${normalized}`);
    bundled.add(key);
  }
  return [...bundled].sort();
}

export async function validateRuntimeDependencies({ inventory = false } = {}) {
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  const failures = validateDependencyFloors(lock.packages);
  const result = await buildExtension({ ...extensionBuildOptions, absWorkingDir: root, write: false, metafile: true, logLevel: 'silent' });
  failures.push(...validateRuntimeInputs(Object.keys(result.metafile.inputs), lock.packages));
  const allInputs = Object.keys(result.metafile.inputs);
  const counts = { extension: Object.keys(result.metafile.inputs).length };
  for (const name of ['analyzer-config', 'analyzer-score', 'design-studio']) {
    const output = await buildWebview({ configFile: path.join(root, `webview-src/vite.${name}.config.ts`), root, logLevel: 'silent', build: { write: false } });
    const bundles = Array.isArray(output) ? output : [output];
    const inputs = bundles.flatMap(bundle => bundle.output.flatMap(chunk => chunk.type === 'chunk' ? Object.keys(chunk.modules) : []));
    if (!inputs.length) throw new Error(`No webview module evidence: ${name}`);
    failures.push(...validateRuntimeInputs(inputs, lock.packages));
    allInputs.push(...inputs);
    counts[name] = inputs.length;
  }
  if (failures.length) throw new Error([...new Set(failures)].join('\n'));
  const runtimePackages = runtimePackagePaths(allInputs, lock.packages);
  for (const key of runtimePackages) {
    const installed = JSON.parse(fs.readFileSync(path.join(root, key, 'package.json'), 'utf8'));
    if (installed.version !== lock.packages[key].version) throw new Error(`Runtime package differs from lockfile: ${key}`);
  }
  console.log(inventory ? JSON.stringify({ counts, runtimePackages }) : `Security runtime dependency checks passed: ${JSON.stringify(counts)}`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  validateRuntimeDependencies({ inventory: process.argv.includes('--inventory') }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
