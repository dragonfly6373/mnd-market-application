import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

// Shared lint config for every workspace (E01-T01). The React Hooks rules cover the apps and the
// packages' React code (E01-T05); the dependency-direction rules from the Storefront SAD §2 come in E01-T07.
export default [
  { ignores: ['**/dist/', '**/www/', '**/node_modules/', '**/coverage/', '**/test-results/', '**/playwright-report/', '.rules/'] },

  js.configs.recommended,

  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },

  {
    files: ['**/*.config.js', 'scripts/**/*.js', 'apps/*/e2e/**/*.js', 'apps/*/scripts/**/*.js', 'apps/*/build/**/*.js'],
    languageOptions: { globals: globals.node },
  },

  {
    files: ['apps/*/src/**/*.{js,jsx}', 'packages/*/src/**/*.{js,jsx}'],
    ...reactHooks.configs.flat.recommended,
  },
];
