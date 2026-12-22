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
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
    },
  },
];
