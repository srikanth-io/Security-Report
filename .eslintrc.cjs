// Workspace-wide ESLint config.
// The rule that enforces the content discipline — react/jsx-no-literals in
// packages/report — is the point of this file. Everything else is a thin
// TypeScript + React baseline so that rule can run at all.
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
  overrides: [
    {
      // Only report components are strictly string-free. API controllers,
      // services, seeds and the renderer legitimately hold strings the user
      // never sees (log lines, file paths, SQL, class names).
      files: ['packages/report/src/components/**/*.tsx'],
      rules: {
        'react/jsx-no-literals': [
          'error',
          {
            // Allow punctuation that is visible but not translatable. A real
            // word in JSXText — "Summary", "Finding" — must come from
            // @vapt/content/labels.json.
            allowedStrings: [
              '·',
              '—',
              '-',
              '/',
              '/ 10',
              '.',
              ',',
              ':',
              ';',
              '(',
              ')',
              ' ',
              '0',
              '1',
              '2',
              '3',
              '4',
              '5',
              '6',
              '7',
              '8',
              '9',
            ],
            // String attributes (className="finding-head", scope="col",
            // alt={caption}, style={{...}}) are not display text, so leave
            // them alone.
            ignoreProps: true,
            // {"literal"} expressions inside JSX are still caught by the
            // default rule — that is what we want.
            noAttributeStrings: false,
          },
        ],
      },
    },
  ],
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
