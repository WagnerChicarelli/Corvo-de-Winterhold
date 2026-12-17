const js = require('@eslint/js');
const security = require('eslint-plugin-security');
const promise = require('eslint-plugin-promise');
module.exports = [
  js.configs.recommended,
  security.configs.recommended,
  {
    languageOptions: { sourceType: 'commonjs', globals: require('globals').node },
    plugins: { promise },
    rules: {
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'promise/catch-or-return': 'warn',
      complexity: ['warn', 20],
      'no-unused-vars': ['error', { caughtErrors: 'none' }],
    },
  },
];
