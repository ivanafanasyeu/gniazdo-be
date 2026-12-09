import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [tsconfigPaths()],
	test: {
		globals: true,
		root: './',
		include: ['**/*.e2e-spec.ts'],
		// Starts a throwaway PostGIS container (Docker must be running) and applies migrations.
		globalSetup: ['./test/global-setup.ts'],
		setupFiles: ['./test/setup-env.ts'],
		hookTimeout: 120_000,
		// One database for all files; the auth store contract truncates email_tokens.
		fileParallelism: false,
	},
});
