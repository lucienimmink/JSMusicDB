import js from '@eslint/js';
import typescriptEslint from '@typescript-eslint/eslint-plugin';
import html from 'eslint-plugin-html';

export default [
  {
    ignores: [
      'node_modules',
      'dist',
      'dev-dist',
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
  {
    // example plugins: plain modules that run in the browser
    files: ['examples/**/*.js'],
    languageOptions: {
      globals: {
        console: 'readonly',
        customElements: 'readonly',
        fetch: 'readonly',
      },
    },
  },
];
