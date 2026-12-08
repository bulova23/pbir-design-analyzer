import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const security = await import('./validate-security.mjs');
const severities = ['info', 'low', 'moderate', 'high', 'critical'];
const cleanAudit = () => ({ auditReportVersion: 2, vulnerabilities: {}, metadata: { vulnerabilities: { info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0 } } });
const project = 'service-dotnet/tests/Tests.csproj';
const cleanNuget = (framework = 'net10.0-windows') => ({ version: 1, parameters: `--vulnerable --include-transitive --framework ${framework}`, sources: ['https://api.nuget.org/v3/index.json'], projects: [{ path: project }] });
const policy = () => ({ schemaVersion: 'security-baseline/v1', policy: { directHighOrCritical: 'fail-unless-approved-exception', transitiveHighOrCritical: 'baseline-required', baselineOwner: 'release-owner', baselineExpiry: '2026-12-31', secretScan: 'fail-on-detection', staticAnalysis: 'fail-on-error' }, approvedExceptions: [] });
function finding(severity = 'high') {
  const audit = cleanAudit();
  audit.vulnerabilities.example = { name: 'example', severity, isDirect: false, via: [{ source: 1, name: 'example', dependency: 'example', severity, title: 'example issue', url: 'https://github.com/advisories/GHSA-xxxx-xxxx-xxxx', range: '<2' }], nodes: ['node_modules/example'] };
  audit.metadata.vulnerabilities[severity] = 1;
  audit.metadata.vulnerabilities.total = 1;
  return audit;
}
function approval(ecosystem = 'npm') {
  return { package: 'example', ecosystem, project: ecosystem === 'npm' ? 'vscode-extension' : project, versions: ['1.0.0'], severity: 'high', scope: ecosystem === 'npm' ? 'transitive-dev-tooling' : 'transitive-test-runtime', owner: 'release-owner', reason: 'Bounded existing approval', expires: '2026-12-31' };
}
function evaluate(overrides = {}) {
  assert.equal(typeof security.evaluateSecurity, 'function', 'testable policy evaluator must exist');
  const reports = overrides.nugetReports ?? [{ project, framework: 'net10.0-windows', report: cleanNuget() }];
  const rpc = 'service-dotnet/RpcHost/RpcHost.csproj';
  return security.evaluateSecurity({ npmAudit: cleanAudit(), nugetReports: [{ project, framework: 'net10.0-windows', report: cleanNuget() }], policy: policy(), today: '2026-12-08', runtimePackages: [], npmPackages: { 'node_modules/example': { version: '1.0.0', dev: true } }, ...overrides, nugetReports: [...reports, { project: rpc, framework: 'net10.0', report: { ...cleanNuget('net10.0'), projects: [{ path: rpc }] } }] }).failures;
}
function nugetFinding() {
  const report = cleanNuget();
  report.projects[0].frameworks = [{ framework: 'net10.0-windows', transitivePackages: [{ id: 'example', resolvedVersion: '1.0.0', vulnerabilities: [{ severity: 'High', advisoryurl: 'https://github.com/advisories/example' }] }] }];
  return report;
}

test('valid scanner reports pass', () => assert.deepEqual(evaluate(), []));
for (const severity of severities) test(`unapproved ${severity} findings are classified`, () => {
  assert.equal(evaluate({ npmAudit: finding(severity) }).length > 0, ['high', 'critical'].includes(severity));
});
for (const [name, value] of [['error JSON', { error: {} }], ['missing fields', {}], ['null', null], ['wrong version', { ...cleanAudit(), auditReportVersion: 3 }], ['missing metadata', { auditReportVersion: 2, vulnerabilities: {} }], ['invalid severity', finding('other')], ['missing nodes', { ...finding(), vulnerabilities: { example: { severity: 'high' } } }], ['inconsistent counts', { ...finding(), metadata: cleanAudit().metadata }]]) {
  test(`rejects npm ${name}`, () => assert.ok(evaluate({ npmAudit: value }).length));
}
for (const ecosystem of ['npm', 'nuget']) for (const [today, rejected] of [['2026-12-30', false], ['2026-12-31', false], ['2027-01-01', true]]) {
  test(`${ecosystem} approval uses inclusive UTC date ${today}`, () => {
    const p = policy(); p.approvedExceptions = [approval(ecosystem)];
    const options = ecosystem === 'npm' ? { npmAudit: finding() } : { nugetReports: [{ project, framework: 'net10.0-windows', report: nugetFinding() }] };
    assert.equal(evaluate({ ...options, policy: p, today }).length > 0, rejected);
  });
}
for (const field of ['ecosystem', 'project', 'scope', 'versions', 'severity']) test(`mismatched ${field} cannot approve a finding`, () => {
  const p = policy(); const a = approval(); a[field] = field === 'versions' ? ['2.0.0'] : field === 'severity' ? 'critical' : 'wrong'; p.approvedExceptions = [a];
  assert.ok(evaluate({ policy: p, npmAudit: finding() }).length);
});
test('high approval cannot cover critical', () => {
  const p = policy(); p.approvedExceptions = [approval()]; assert.ok(evaluate({ policy: p, npmAudit: finding('critical') }).length);
});
test('runtime package cannot use dev-only approval', () => {
  const p = policy(); p.approvedExceptions = [approval()]; assert.ok(evaluate({ policy: p, npmAudit: finding(), npmPackages: { 'node_modules/example': { version: '1.0.0' } } }).length);
});
for (const [name, mutate] of [
  ['invalid date', p => p.approvedExceptions[0].expires = '2026-02-30'],
  ['empty owner', p => p.approvedExceptions[0].owner = ''],
  ['empty reason', p => p.approvedExceptions[0].reason = ''],
  ['duplicate approval', p => p.approvedExceptions.push({ ...p.approvedExceptions[0] })],
  ['unknown policy', p => p.policy.secretScan = 'ignore'],
  ['expired record without finding', p => p.approvedExceptions[0].expires = '2026-01-01'],
  ['expired baseline with later record', p => { p.policy.baselineExpiry = '2026-01-01'; p.approvedExceptions[0].expires = '2026-12-31'; }],
]) test(`rejects policy ${name}`, () => {
  const p = policy(); p.approvedExceptions = [approval()]; mutate(p); assert.ok(evaluate({ policy: p }).length);
});
for (const [name, report] of [['missing projects', { version: 1 }], ['error logs', { ...cleanNuget(), logs: [{ level: 'error', message: 'unavailable' }] }], ['wrong project', { ...cleanNuget(), projects: [{ path: 'other.csproj' }] }], ['wrong framework', { ...cleanNuget(), projects: [{ path: project, frameworks: [{ framework: 'net9.0' }] }] }], ['malformed packages', { ...cleanNuget(), projects: [{ path: project, frameworks: [{ framework: 'net10.0-windows', transitivePackages: 'invalid' }] }] }]]) {
  test(`rejects NuGet ${name}`, () => assert.ok(evaluate({ nugetReports: [{ project, framework: 'net10.0-windows', report }] }).length));
}
test('rejects an unexpected vulnerable NuGet package', () => assert.ok(evaluate({ nugetReports: [{ project, framework: 'net10.0-windows', report: nugetFinding() }] }).length));

function runProbe(npmResult = {}, dotnetResult = {}, testPolicy = policy(), runtimeResult = {}, blockEvidence = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pbir-security-runner-'));
  fs.mkdirSync(path.join(root, 'config')); fs.mkdirSync(path.join(root, 'vscode-extension'));
  fs.writeFileSync(path.join(root, 'config/security-baseline.json'), JSON.stringify(testPolicy));
  fs.writeFileSync(path.join(root, 'vscode-extension/package-lock.json'), JSON.stringify({ lockfileVersion: 3, packages: { 'node_modules/example': { version: '1.0.0', dev: true }, 'node_modules/other': { version: '1.0.0', dev: true } } }));
  if (blockEvidence) fs.writeFileSync(path.join(root, '.security-evidence'), 'blocked');
  const messages = [];
  const calls = [];
  const code = security.runSecurity({ root, today: '2026-12-08', log: { log: message => messages.push(message), error: message => messages.push(message) }, runScanner(command, args, options) {
    calls.push({ command, args, options });
    if (command === process.execPath) return { status: 0, stdout: JSON.stringify({ counts: { extension: 1, 'analyzer-config': 1, 'analyzer-score': 1, 'design-studio': 1 }, runtimePackages: ['node_modules/other'] }), ...runtimeResult };
    const npm = command.startsWith('npm');
    const report = npm ? cleanAudit() : { ...cleanNuget(args[args.indexOf('--framework') + 1]), projects: [{ path: args[1] }] };
    return { status: 0, stdout: JSON.stringify(report), ...npm ? npmResult : dotnetResult };
  } });
  const evidencePath = path.join(root, '.security-evidence/dependency-policy.json');
  const evidence = fs.existsSync(evidencePath) ? JSON.parse(fs.readFileSync(evidencePath, 'utf8')) : null;
  return { code, messages: messages.join('\n'), calls, evidence };
}
test('scanner runner covers both projects and the full npm graph', () => {
  const result = runProbe(); assert.equal(result.code, 0);
  assert.equal(result.calls.length, 3);
  assert.deepEqual(result.calls[0].args, ['audit', '--audit-level=high', '--json', '--include=dev', '--include=optional', '--include=peer']);
  assert.deepEqual(result.calls.slice(1).map(call => call.args[1]), [project, 'service-dotnet/RpcHost/RpcHost.csproj']);
});
for (const [name, result] of [
  ['error JSON', { status: 1, stdout: '{"error":{"code":"E503"}}' }], ['invalid JSON', { stdout: 'invalid' }],
  ['empty JSON', { stdout: '{}' }], ['unexpected status', { status: 2 }], ['spawn error', { error: { code: 'ENOENT' } }],
  ['signal', { signal: 'SIGTERM' }], ['timeout', { error: { code: 'ETIMEDOUT' } }], ['output truncation', { error: { code: 'ENOBUFS' } }],
]) test(`runner rejects npm ${name} without printing success`, () => {
  const r = runProbe(result); assert.equal(r.code, 1); assert.doesNotMatch(r.messages, /Security policy passed/);
});
test('runner rejects NuGet process failure', () => assert.equal(runProbe({}, { status: 1 }).code, 1));
test('valid npm exit 1 is evaluated rather than treated as scanner error', () => {
  const a = finding();
  const result = runProbe({ status: 1, stdout: JSON.stringify(a) });
  assert.equal(result.code, 1); assert.match(result.messages, /requires remediation/);
});

test('evaluator rejects missing production NuGet coverage', () => {
  const result = security.evaluateSecurity({ npmAudit: cleanAudit(), npmPackages: {}, nugetReports: [{ project, framework: 'net10.0-windows', report: cleanNuget() }], policy: policy(), today: '2026-12-08' });
  assert.ok(result.failures.length);
});
test('CLI fails when its lockfile cannot be read, including temporary path aliases', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pbir-security-cli-'));
  fs.mkdirSync(path.join(root, 'scripts')); fs.mkdirSync(path.join(root, 'config'));
  fs.copyFileSync(new URL('./validate-security.mjs', import.meta.url), path.join(root, 'scripts/validate-security.mjs'));
  fs.writeFileSync(path.join(root, 'config/security-baseline.json'), JSON.stringify(policy()));
  const result = spawnSync(process.execPath, [path.join(root, 'scripts/validate-security.mjs')], { encoding: 'utf8' });
  assert.equal(result.status, 1); assert.match(result.stderr, /Security policy failed/);
});

test('a development approval requires affirmative bundle evidence', () => {
  const p = policy(); p.approvedExceptions = [approval()];
  assert.ok(evaluate({ policy: p, npmAudit: finding(), runtimePackages: undefined }).length);
  assert.ok(evaluate({ policy: p, npmAudit: finding(), runtimePackages: ['node_modules/example'] }).length);
  assert.deepEqual(evaluate({ policy: p, npmAudit: finding(), runtimePackages: [] }), []);
});
test('rejects a critical advisory hidden below a high aggregate', () => {
  const a = finding(); a.vulnerabilities.example.via[0].severity = 'critical';
  const p = policy(); p.approvedExceptions = [approval()];
  assert.ok(evaluate({ npmAudit: a, policy: p }).length);
});
test('rejects npm advisory references missing from the report', () => {
  const a = finding(); a.vulnerabilities.example.via = ['missing'];
  const p = policy(); p.approvedExceptions = [approval()];
  assert.ok(evaluate({ npmAudit: a, policy: p }).length);
});
test('an approved lockfile path cannot stand in for another npm package', () => {
  const a = finding(); a.vulnerabilities.example.nodes = ['node_modules/other'];
  const p = policy(); p.approvedExceptions = [approval()];
  assert.ok(evaluate({ npmAudit: a, policy: p, npmPackages: { 'node_modules/other': { version: '1.0.0', dev: true } } }).length);
});
for (const [name, mutate] of [
  ['missing framework request', r => r.parameters = '--vulnerable --include-transitive'],
  ['wrong framework request', r => r.parameters = '--vulnerable --include-transitive --framework net9.0'],
  ['empty present framework', r => r.projects[0].frameworks = [{ framework: 'net10.0-windows' }]],
  ['vulnerability feed warning', r => r.logs = [{ level: 'warning', message: 'NU1900: Error occurred while getting package vulnerability data' }]],
]) test(`NuGet fails closed for ${name}`, () => {
  const report = cleanNuget(); mutate(report);
  assert.ok(evaluate({ nugetReports: [{ project, framework: 'net10.0-windows', report }] }).length);
});
test('npm exit 1 without threshold findings is a scanner failure', () => {
  const r = runProbe({ status: 1 }); assert.equal(r.code, 1); assert.doesNotMatch(r.messages, /Security policy passed/);
});

test('runner retains bounded sanitized scanner evidence on success and failure', () => {
  const passed = runProbe();
  assert.equal(passed.evidence?.status, 'passed');
  assert.equal(passed.evidence?.nuget.length, 2);
  const failed = runProbe({ status: 2, stdout: 'https://user:secret@registry.example/' });
  assert.equal(failed.evidence?.status, 'failed');
  assert.doesNotMatch(JSON.stringify(failed.evidence), /secret|registry\.example/);
});

test('runner obtains fresh bundle evidence before applying a development exception', () => {
  const p = policy(); p.approvedExceptions = [approval()];
  const r = runProbe({ status: 1, stdout: JSON.stringify(finding()) }, {}, p);
  assert.equal(r.code, 0);
  assert.ok(r.calls.some(call => call.command === process.execPath && call.args.includes('--inventory')));
});
test('empty or failed runtime inventory cannot authorize an exception', () => {
  const p = policy(); p.approvedExceptions = [approval()];
  assert.equal(runProbe({ status: 1, stdout: JSON.stringify(finding()) }, {}, p, { stdout: '{"runtimePackages":[]}' }).code, 1);
  assert.equal(runProbe({ status: 1, stdout: JSON.stringify(finding()) }, {}, p, { status: 1 }).code, 1);
});

test('evidence write failure cannot print a success claim', () => {
  const r = runProbe({}, {}, policy(), {}, true);
  assert.equal(r.code, 1); assert.doesNotMatch(r.messages, /Security policy passed/);
});
