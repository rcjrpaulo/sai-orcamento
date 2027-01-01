import { defineConfig, globalIgnores } from 'eslint/config';
import js from '@eslint/js';
import prettier from 'eslint-config-prettier/flat';
import globals from 'globals';

/** Folders that a layer may not import (the direction of the dependencies is described in docs/agents/architecture.md). */
const forbidImports = (patterns, reason) => ({
  'no-restricted-imports': ['error', { patterns: [{ group: patterns, message: reason }] }],
});

export default defineConfig([
  globalIgnores(['**/dist*/**', '**/coverage/**', 'android/**']),
  js.configs.recommended,
  {
    name: 'project/base',
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'no-var': 'error',
      'prefer-const': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      complexity: ['error', 15],
      'max-depth': ['error', 4],
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }],
    },
  },

  // Run on Node: site generation, scripts and tests.
  {
    name: 'project/node',
    files: ['scripts/**', 'src/site/**', 'test/**', '*.mjs'],
    languageOptions: { globals: globals.node },
  },

  // Shared tools and business rules: they run in the build, in the tests and in the browser, without the page.
  {
    name: 'project/pure',
    files: ['src/core/**', 'src/domain/**'],
    languageOptions: {
      globals: { TextEncoder: 'readonly', TextDecoder: 'readonly', btoa: 'readonly', atob: 'readonly' },
    },
    rules: {
      'no-console': 'error',
      ...forbidImports(['node:*', '**/ui/**', '**/site/**'], 'Only src/core and src/domain may be imported here.'),
    },
  },
  {
    name: 'project/core',
    files: ['src/core/**'],
    rules: forbidImports(
      ['node:*', '**/ui/**', '**/site/**', '**/domain/**'],
      'src/core knows nothing about the product.'
    ),
  },

  // Ships to the browser.
  {
    name: 'project/browser',
    files: ['src/ui/**'],
    languageOptions: { globals: globals.browser },
    rules: {
      'no-console': 'error',
      ...forbidImports(
        ['node:*', '**/site/**'],
        'src/ui ships to the browser: it only imports from src/core, src/domain and src/ui.'
      ),
    },
  },

  // Tests are tables of cases and nested loops: what matters is covering everything, not the size.
  {
    name: 'project/tests',
    files: ['test/**'],
    languageOptions: { globals: globals.browser }, // jsdom, installed by test/_dom.js
    rules: { 'max-lines': 'off', 'max-lines-per-function': 'off', 'max-depth': 'off', complexity: 'off' },
  },
  // They open Chrome: part of the code runs inside the page (tab.evaluate).
  {
    name: 'project/inside-chrome',
    files: ['scripts/e2e/**', 'scripts/images.js'],
    languageOptions: { globals: globals.browser },
  },
  prettier,
]);
