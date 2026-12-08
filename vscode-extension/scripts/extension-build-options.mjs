// Shared by the shipped bundle and its security input inspection.
export const extensionBuildOptions = {
  entryPoints: ['src/extension.ts'],
  outfile: 'dist/extension.js',
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node18',
  external: ['vscode'],
  sourcemap: false,
  logLevel: 'info',
};
