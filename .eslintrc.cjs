// Workspace-wide ESLint config: a thin TypeScript + React baseline. The report
// package (and its no-literal-strings rule) lives in the backend repo only.
module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    ecmaFeatures: { jsx: true },
  },
  settings: { react: { version: '18.3' } },
  plugins: ['@typescript-eslint', 'react', 'react-hooks'],
  env: { node: true, browser: true, es2022: true },
  rules: {},
  ignorePatterns: [
    'node_modules',
    'dist',
    'build',
    'out',
    '.next',
    '**/prisma/migrations/**',
    '**/*.d.ts',
  ],
};
