import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = resolve(__dirname, '..');

async function build() {
  mkdirSync(resolve(rootDir, 'dist/main'), { recursive: true });
  mkdirSync(resolve(rootDir, 'dist/preload'), { recursive: true });
  mkdirSync(resolve(rootDir, 'dist/renderer'), { recursive: true });

  await Promise.all([
    esbuild.build({
      entryPoints: [resolve(rootDir, 'src/main/index.ts')],
      outfile: resolve(rootDir, 'dist/main/index.js'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node22',
      external: ['electron'],
      sourcemap: true,
      logLevel: 'info',
    }),
    esbuild.build({
      entryPoints: [resolve(rootDir, 'src/preload/index.ts')],
      outfile: resolve(rootDir, 'dist/preload/index.js'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'chrome130',
      external: ['electron'],
      sourcemap: true,
      logLevel: 'info',
    }),
  ]);

  copyFileSync(
    resolve(rootDir, 'src/renderer/macos.css'),
    resolve(rootDir, 'dist/renderer/macos.css')
  );
  copyFileSync(
    resolve(rootDir, 'src/renderer/windows.css'),
    resolve(rootDir, 'dist/renderer/windows.css')
  );
  copyFileSync(
    resolve(rootDir, 'src/renderer/offline.html'),
    resolve(rootDir, 'dist/renderer/offline.html')
  );
}

build().catch((error) => {
  console.error('Build failed:', error);
  process.exit(1);
});
