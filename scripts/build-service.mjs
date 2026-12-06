import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as esbuild from 'esbuild';

const servicePkgPath = resolve(process.cwd(), 'package.json');
const contractsPkgPath = resolve(process.cwd(), '../../packages/contracts/package.json');

const servicePkg = JSON.parse(readFileSync(servicePkgPath, 'utf8'));
const contractsPkg = JSON.parse(readFileSync(contractsPkgPath, 'utf8'));

const externalDeps = new Set([
  ...Object.keys(servicePkg.dependencies ?? {}),
  ...Object.keys(contractsPkg.dependencies ?? {}),
]);
externalDeps.delete('@loghunt/contracts');

await esbuild.build({
  entryPoints: ['src/server.ts'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  outfile: 'dist/server.js',
  external: Array.from(externalDeps),
});
