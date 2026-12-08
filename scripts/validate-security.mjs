import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
const levels = ['info', 'low', 'moderate', 'high', 'critical'];
const projects = [
  { project: 'service-dotnet/tests/Tests.csproj', framework: 'net10.0-windows' },
  { project: 'service-dotnet/RpcHost/RpcHost.csproj', framework: 'net10.0' },
];
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function validatePolicy(policy, today) {
  if (!validDate(today)) throw new Error('Invalid evaluation date');
  if (policy?.schemaVersion !== 'security-baseline/v1' || !Array.isArray(policy.approvedExceptions)) throw new Error('Invalid security baseline schema');
  const required = { directHighOrCritical: 'fail-unless-approved-exception', transitiveHighOrCritical: 'baseline-required', secretScan: 'fail-on-detection', staticAnalysis: 'fail-on-error' };
  if (!isObject(policy.policy) || Object.entries(required).some(([key, value]) => policy.policy[key] !== value)
    || !nonempty(policy.policy.baselineOwner) || !validDate(policy.policy.baselineExpiry)) throw new Error('Invalid security policy');
  if (policy.policy.baselineExpiry < today) throw new Error('Security baseline expired');
  const identities = new Set();
  for (const entry of policy.approvedExceptions) {
    if (!isObject(entry) || !['npm', 'nuget'].includes(entry.ecosystem)
      || !['high', 'critical'].includes(entry.severity)
      || !['package', 'project', 'scope', 'owner', 'reason'].every(key => nonempty(entry[key]))
      || !Array.isArray(entry.versions) || entry.versions.length === 0 || !entry.versions.every(nonempty)
      || !validDate(entry.expires) || entry.expires > policy.policy.baselineExpiry) throw new Error('Invalid security exception');
    if (entry.expires < today) throw new Error(`Expired security exception: ${entry.package}`);
    const scopes = entry.ecosystem === 'npm' ? ['dev-only', 'transitive-dev-tooling', 'runtime'] : ['transitive-test-runtime', 'runtime'];
    if (!scopes.includes(entry.scope) || (entry.ecosystem === 'npm' && entry.project !== 'vscode-extension')
      || (entry.ecosystem === 'nuget' && !projects.some(item => item.project === entry.project))) throw new Error(`Invalid exception scope: ${entry.package}`);
    const identity = `${entry.ecosystem}:${entry.project}:${entry.package.toLowerCase()}`;
    if (identities.has(identity)) throw new Error(`Duplicate security exception: ${entry.package}`);
    identities.add(identity);
  }
}

function npmFindings(audit, packages) {
  if (audit?.auditReportVersion !== 2 || audit.error || !isObject(audit.vulnerabilities) || !isObject(audit.metadata?.vulnerabilities)) throw new Error('Invalid npm audit report');
  const counts = Object.fromEntries(levels.map(level => [level, 0]));
  const findings = [];
  for (const [name, item] of Object.entries(audit.vulnerabilities)) {
    if (!isObject(item) || item.name !== name || !levels.includes(item.severity) || typeof item.isDirect !== 'boolean'
      || !Array.isArray(item.via) || !Array.isArray(item.nodes) || item.nodes.length === 0 || !item.nodes.every(nonempty)) throw new Error(`Invalid npm finding: ${name}`);
    for (const advisory of item.via) {
      const severity = typeof advisory === 'string' ? audit.vulnerabilities[advisory]?.severity : advisory?.severity;
      if (!levels.includes(severity) || levels.indexOf(severity) > levels.indexOf(item.severity)
        || (typeof advisory !== 'string' && (!isObject(advisory) || !Number.isInteger(advisory.source)
          || advisory.dependency !== name || !nonempty(advisory.url) || !nonempty(advisory.title) || !nonempty(advisory.range)))) throw new Error(`Invalid npm advisory: ${name}`);
    }
    if (item.via.length === 0) throw new Error(`Missing npm advisories: ${name}`);
    counts[item.severity]++;
    for (const node of item.nodes) {
      if (!node.startsWith('node_modules/') || node.includes('\\') || node.split('/').includes('..') || node.split('node_modules/').at(-1) !== name) throw new Error(`npm finding package identity mismatch: ${name}`);
      const pkg = packages[node];
      if (!isObject(pkg) || !nonempty(pkg.version)) throw new Error(`npm finding missing lockfile package: ${name}`);
      findings.push({ ecosystem: 'npm', project: 'vscode-extension', package: name, severity: item.severity, version: pkg.version, node, dev: pkg.dev === true, direct: item.isDirect });
    }
  }
  const metadata = audit.metadata.vulnerabilities;
  if (levels.some(level => metadata[level] !== counts[level]) || metadata.total !== Object.keys(audit.vulnerabilities).length) throw new Error('Inconsistent npm audit counts');
  return findings;
}

function nugetFindings(reports, root) {
  if (!Array.isArray(reports) || reports.length !== projects.length) throw new Error('Missing NuGet reports');
  const findings = [];
  const seen = new Set();
  for (const { project, framework, report } of reports) {
    const identity = `${project}:${framework}`;
    if (seen.has(identity) || !projects.some(item => item.project === project && item.framework === framework)) throw new Error('Unexpected NuGet scan target');
    seen.add(identity);
    if (report?.version !== 1 || !nonempty(report.parameters) || !report.parameters.includes('--vulnerable') || !report.parameters.includes('--include-transitive')
      || !Array.isArray(report.sources) || report.sources.length === 0 || !report.sources.every(nonempty)
      || report.parameters.split(/\s+/).filter(token => token === '--framework').length !== 1
      || report.parameters.split(/\s+/)[report.parameters.split(/\s+/).indexOf('--framework') + 1] !== framework
      || !Array.isArray(report.projects) || report.projects.length !== 1
      || (report.logs !== undefined && (!Array.isArray(report.logs) || report.logs.some(log => !isObject(log) || !['information', 'info'].includes(log.level?.toLowerCase()))))) throw new Error(`Invalid NuGet report: ${project}`);
    const item = report.projects[0];
    if (!nonempty(item?.path) || path.resolve(root, item.path) !== path.resolve(root, project)) throw new Error(`NuGet report project mismatch: ${project}`);
    // dotnet deliberately omits frameworks when --vulnerable finds nothing.
    if (item.frameworks === undefined) continue;
    if (!Array.isArray(item.frameworks) || item.frameworks.length !== 1 || item.frameworks[0].framework !== framework) throw new Error(`NuGet framework mismatch: ${project}`);
    const target = item.frameworks[0];
    if (!['topLevelPackages', 'transitivePackages'].some(key => Array.isArray(target[key]) && target[key].length > 0)) throw new Error(`Incomplete NuGet framework: ${project}`);
    for (const kind of ['topLevelPackages', 'transitivePackages']) {
      if (target[kind] === undefined) continue;
      if (!Array.isArray(target[kind])) throw new Error(`Invalid NuGet packages: ${project}`);
      for (const pkg of target[kind]) {
        if (!nonempty(pkg.id) || !nonempty(pkg.resolvedVersion) || !Array.isArray(pkg.vulnerabilities) || pkg.vulnerabilities.length === 0) throw new Error(`Invalid NuGet finding: ${project}`);
        for (const vulnerability of pkg.vulnerabilities) {
          const severity = vulnerability.severity?.toLowerCase();
          if (!levels.includes(severity) || !nonempty(vulnerability.advisoryurl)) throw new Error(`Invalid NuGet vulnerability: ${pkg.id}`);
          findings.push({ ecosystem: 'nuget', project, package: pkg.id, severity, version: pkg.resolvedVersion, transitive: kind === 'transitivePackages' });
        }
      }
    }
  }
  return findings;
}

/** Pure evaluation seam. Scanner/JSON failures never become an empty finding set. */
export function evaluateSecurity({ npmAudit, nugetReports, policy, today, npmPackages, runtimePackages, root = repositoryRoot }) {
  const failures = [];
  try {
    validatePolicy(policy, today);
    if (!isObject(npmPackages)) throw new Error('Missing npm lockfile packages');
    const findings = [...npmFindings(npmAudit, npmPackages), ...nugetFindings(nugetReports, root)];
    for (const finding of findings.filter(item => ['high', 'critical'].includes(item.severity))) {
      const approved = policy.approvedExceptions.find(entry => entry.ecosystem === finding.ecosystem
        && entry.project === finding.project && entry.package.toLowerCase() === finding.package.toLowerCase()
        && entry.severity === finding.severity && entry.versions.includes(finding.version)
        && (entry.ecosystem === 'npm'
          ? entry.scope === 'runtime' || (finding.dev && Array.isArray(runtimePackages) && !runtimePackages.includes(finding.node) && (entry.scope === 'dev-only' || !finding.direct))
          : entry.scope === 'runtime' || (finding.project === 'service-dotnet/tests/Tests.csproj' && finding.transitive)));
      if (!approved) failures.push(`${finding.ecosystem} ${finding.severity} vulnerability requires remediation or approved exception: ${finding.package}@${finding.version} (${finding.project})`);
    }
  } catch (error) {
    failures.push(error.message);
  }
  return { failures };
}

function scanJson(runScanner, command, args, cwd, allowedStatuses) {
  const result = runScanner(command, args, { cwd, encoding: 'utf8', timeout: 120_000, maxBuffer: 16 * 1024 * 1024, windowsHide: true, shell: process.platform === 'win32' && command === 'npm.cmd' });
  if (!result || result.error || result.signal || !allowedStatuses.includes(result.status)) throw new Error(`${command} scanner failed${result?.error?.code ? ` (${result.error.code})` : ''}`);
  try { return { report: JSON.parse(result.stdout), status: result.status }; } catch { throw new Error(`${command} scanner returned invalid JSON`); }
}

// Keep only public package/advisory identity, never raw sources, logs or scanner errors.
const advisoryUrls = values => [...new Set(values.filter(value => typeof value === 'string' && /^https:\/\/github\.com\/advisories\/GHSA-[a-z0-9-]+$/.test(value)))];
function summarizeNpm(audit, packages) {
  return Object.entries(audit?.vulnerabilities ?? {}).slice(0, 1000).map(([name, item]) => ({
    package: String(name).slice(0, 214), severity: levels.includes(item?.severity) ? item.severity : 'invalid',
    versions: Array.isArray(item?.nodes) ? [...new Set(item.nodes.map(node => packages[node]?.version).filter(nonempty))] : [],
    advisories: advisoryUrls(Array.isArray(item?.via) ? item.via.map(entry => entry?.url) : []),
  }));
}
function summarizeNuget({ project, framework, report }) {
  const findings = [];
  for (const item of report?.projects ?? []) for (const target of item.frameworks ?? []) {
    for (const key of ['topLevelPackages', 'transitivePackages']) for (const pkg of target[key] ?? []) {
      findings.push({ package: String(pkg.id).slice(0, 214), version: String(pkg.resolvedVersion).slice(0, 64),
        advisories: advisoryUrls((pkg.vulnerabilities ?? []).map(entry => entry.advisoryurl)) });
    }
  }
  return { project, framework, findings: findings.slice(0, 1000) };
}

/** Injected subprocess/time boundaries are for deterministic tests, never CLI bypass flags. */
export function runSecurity({ runScanner = spawnSync, today = new Date().toISOString().slice(0, 10), root = repositoryRoot, log = console } = {}) {
  const evidence = { schemaVersion: 'security-evidence/v1', date: today, status: 'failed', npm: [], nuget: [] };
  const finish = code => {
    evidence.status = code === 0 ? 'passed' : 'failed';
    try {
      const directory = path.join(root, '.security-evidence');
      fs.mkdirSync(directory, { recursive: true });
      const text = JSON.stringify(evidence, null, 2);
      if (Buffer.byteLength(text) > 2 * 1024 * 1024) throw new Error('Evidence exceeds size limit');
      fs.writeFileSync(path.join(directory, 'dependency-policy.json'), `${text}\n`);
    } catch { log.error('Security evidence could not be retained'); return 1; }
    return code;
  };
  try {
    const policy = JSON.parse(fs.readFileSync(path.join(root, 'config/security-baseline.json'), 'utf8'));
    const lock = JSON.parse(fs.readFileSync(path.join(root, 'vscode-extension/package-lock.json'), 'utf8'));
    if (lock.lockfileVersion !== 3 || !isObject(lock.packages)) throw new Error('Invalid npm lockfile');
    validatePolicy(policy, today);
    const npmScan = scanJson(runScanner, process.platform === 'win32' ? 'npm.cmd' : 'npm', ['audit', '--audit-level=high', '--json', '--include=dev', '--include=optional', '--include=peer'], path.join(root, 'vscode-extension'), [0, 1]);
    const npmAudit = npmScan.report;
    const hasThresholdFindings = npmAudit?.metadata?.vulnerabilities?.high > 0 || npmAudit?.metadata?.vulnerabilities?.critical > 0;
    if ((npmScan.status === 1) !== hasThresholdFindings) throw new Error('npm scanner exit status contradicts threshold findings');
    const nugetReports = projects.map(({ project, framework }) => ({ project, framework, report: scanJson(runScanner, 'dotnet', ['list', project, 'package', '--vulnerable', '--include-transitive', '--framework', framework, '--format', 'json'], root, [0]).report }));
    evidence.npm = summarizeNpm(npmAudit, lock.packages);
    evidence.nuget = nugetReports.map(summarizeNuget);
    let runtimePackages;
    if (policy.approvedExceptions.some(entry => entry.ecosystem === 'npm' && entry.scope !== 'runtime')) {
      const evidence = scanJson(runScanner, process.execPath, [path.join(root, 'vscode-extension/scripts/validate-runtime-dependencies.mjs'), '--inventory'], path.join(root, 'vscode-extension'), [0]).report;
      if (!['extension', 'analyzer-config', 'analyzer-score', 'design-studio'].every(key => Number.isInteger(evidence.counts?.[key]) && evidence.counts[key] > 0)
        || !Array.isArray(evidence.runtimePackages) || evidence.runtimePackages.length === 0 || !evidence.runtimePackages.every(item => typeof item === 'string' && lock.packages[item])) throw new Error('Invalid runtime bundle evidence');
      runtimePackages = evidence.runtimePackages;
    }
    const { failures } = evaluateSecurity({ npmAudit, nugetReports, policy, today, npmPackages: lock.packages, runtimePackages, root });
    if (failures.length) { log.error(failures.join('\n')); return finish(1); }
    const code = finish(0);
    if (code === 0) log.log(`Security policy passed with ${Object.keys(npmAudit.vulnerabilities).length} npm findings classified; npm and NuGet exceptions enforced.`);
    return code;
  } catch (error) {
    // Do not print raw scanner output: it can contain registry credentials.
    log.error(`Security policy failed: ${error.message}`);
    return finish(1);
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = runSecurity();
