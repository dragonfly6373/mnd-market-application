import js from '@eslint/js';
import globals from 'globals';

// Shared lint config for every workspace (E01-T01). Later tasks add React rules for the apps and
// the dependency-direction rules from the Storefront SAD §2 (E01-T07).
export default [
  { ignores: ['**/dist/', '**/node_modules/', '**/coverage/', '.rules/'] },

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
    files: ['*.config.js', 'scripts/**/*.js'],
    languageOptions: { globals: globals.node },
  },
];
