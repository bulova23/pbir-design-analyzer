// The .NET 10 migration deliberately raises the backend prerequisite, not the VS Code host target.
const isNet10Version = value => typeof value === 'string' && /^10\.0\.\d+$/.test(value);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const minimumBundledPatch = 16; // .NET 10.0.16 security servicing release, 2026-12-08.

export function validateBackendRuntime(runtimeConfig, deps, target) {
  const options = runtimeConfig?.runtimeOptions;
  const expectedTarget = `.NETCoreApp,Version=v10.0/${target.runtimeId}`;
  if (options?.tfm !== 'net10.0') throw new Error('Packaged backend target framework must be net10.0');
  if (deps?.runtimeTarget?.name !== expectedTarget) throw new Error(`Packaged backend dependencies must target ${expectedTarget}`);
  const graph = deps.targets?.[expectedTarget];
  const libraries = deps.libraries;
  if (!isObject(graph) || Object.keys(graph).length === 0 || !isObject(libraries)) throw new Error('Packaged backend dependencies have no matching target graph or libraries');
  const applications = Object.keys(libraries).filter(name => name.startsWith('ModelingLanguageServer/'));
  if (applications.length !== 1 || !isObject(graph[applications[0]]?.runtime?.['ModelingLanguageServer.dll'])) throw new Error('Packaged backend dependencies omit the application assembly');
  if (Object.keys(graph).some(name => !isObject(libraries[name]))) throw new Error('Packaged backend target references a missing library');
  const runtimeLibraries = Object.keys(libraries).filter(name => /^(?:runtimepack\.)?Microsoft\.NETCore\.App\.Runtime\./.test(name));
  let version;
  if (target.selfContained) {
    const included = options.includedFrameworks;
    if (options.framework || options.frameworks || !Array.isArray(included) || included.length !== 1 || included[0].name !== 'Microsoft.NETCore.App') throw new Error('Self-contained backend must declare its bundled runtime');
    version = included[0].version;
    if (!isNet10Version(version) || Number(version.split('.')[2]) < minimumBundledPatch) throw new Error('Bundled runtime must be serviced .NET 10.0.16 or later');
    if (runtimeLibraries.length !== 1 || runtimeLibraries[0].replace(/^runtimepack\./, '') !== `Microsoft.NETCore.App.Runtime.${target.runtimeId}/${version}` || !isObject(graph[runtimeLibraries[0]])) throw new Error('Bundled runtime identity differs between runtimeconfig and dependencies');
  } else {
    if (options.includedFrameworks || options.frameworks || options.framework?.name !== 'Microsoft.NETCore.App' || !isNet10Version(options.framework.version) || runtimeLibraries.length) throw new Error('Framework-dependent backend must require .NET 10 without bundling a runtime');
    version = options.framework.version;
  }
  return { framework: 'net10.0', runtimeVersion: version, runtimeId: target.runtimeId, selfContained: target.selfContained };
}
