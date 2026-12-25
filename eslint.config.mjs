import js from '@eslint/js';
import typescriptEslint from '@typescript-eslint/eslint-plugin';
import html from 'eslint-plugin-html';

export default [
  {
    ignores: [
      'node_modules',
      'dist',
      'dev-dist',
      // the built site
      'site',
      // the built site and app, and the service worker that goes with them
      'deploy',
      'deploy-src',
      'scripts',
      '.screenshots-profile',
    ],
  },
  js.configs.recommended,
  ...typescriptEslint.configs['flat/recommended'],
  {
    plugins: {
      html,
    },

    rules: {
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
    },
  },
  // Tests stand in for parts with partial objects, and reach into an
  // element's private parts: there, an any is a test's own business. What
  // the app ships has none.
  {
    files: ['**/*.test.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
];
