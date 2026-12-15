import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/apps/api',
  plugins: [
    // Vitest's default esbuild transform cannot emit decorator metadata, which
    // NestJS dependency injection relies on. SWC reads tsconfig.spec.json and
    // emits the required design:paramtypes metadata.
    // The cast works around duplicate Vite type instances pulled in by
    // unplugin-swc and Vitest 4 (same runtime plugin, different type identity).
    swc.vite({
      tsconfigFile: `${import.meta.dirname}/tsconfig.spec.json`,
    }) as never,
  ],
  test: {
    name: 'api',
    watch: false,
    globals: true,
    environment: 'node',
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    passWithNoTests: true,
    reporters: ['default'],
    coverage: {
      reportsDirectory: './test-output/vitest/coverage',
      provider: 'v8' as const,
    },
  },
}));
