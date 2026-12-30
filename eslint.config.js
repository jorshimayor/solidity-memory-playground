import js from '@eslint/js'
import globals from 'globals'

export default [
  { ignores: ['dist/'] },
  js.configs.recommended,
  {
    rules: {
      eqeqeq: 'error',
      'no-var': 'error',
      'object-shorthand': 'error',
      'prefer-const': 'error',
      'prefer-template': 'off',
      complexity: ['error', 20],
      'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }],
    },
  },
  { files: ['src/ui/**'], languageOptions: { globals: globals.browser } },
  { files: ['src/worker.js'], languageOptions: { globals: globals.worker } },
  { files: ['src/engine/**'], languageOptions: { globals: globals['shared-node-browser'] } },
  { files: ['scripts/**', 'test/**', '*.js'], languageOptions: { globals: globals.node } },
]
