import cloudflare from '@cloudflare/oxlint-config';
import { defineConfig } from 'oxlint';

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: [
    ...cloudflare.ignorePatterns,
    'dist/**',
    '.agent/**',
    '.agents/**',
    '.claude/**',
    '.codex/**',
    '.continue/**',
    '.cursor/**',
    '.gemini/**',
    '.opencode/**',
    '.pi/**',
    '.roo/**',
    '.windsurf/**',
    'tools/oxlint/anti-slop/**',
  ],
  // The vendored anti-slop plugin. The Cloudflare preset already has its other
  // rules (as quality/...), so only the six it lacks are switched on below.
  jsPlugins: [{ name: 'anti-slop', specifier: './tools/oxlint/anti-slop/index.ts' }],
  rules: {
    // anti-slop rules the Cloudflare preset doesn't have.
    'anti-slop/no-module-mocking': 'error',
    'anti-slop/no-runtime-typeof': 'error',
    'anti-slop/no-shape-in-symbol-names': 'error',
    'anti-slop/no-unknown-parameters': 'error',
    'anti-slop/require-readable-spacing': 'off', // 11 (see the note below)
    'anti-slop/require-safety-comment-for-type-assertion': 'off', // 1 (see the note below)

    // Off for now: the existing code breaks these rules. The number is how
    // many places it found when the checker was added (December 2026).
    // To tidy one up, delete its line, run `npm run lint` and fix what it reports.
    'curly': 'off', // 479
    'typescript/array-type': 'off', // 188
    'react/button-has-type': 'off', // 93
    'unicorn/numeric-separators-style': 'off', // 77
    'typescript/no-non-null-assertion': 'off', // 48
    'import/consistent-type-specifier-style': 'off', // 33
    'unicorn/prefer-single-call': 'off', // 15
    'unicorn/prefer-at': 'off', // 11
    'typescript/no-unsafe-type-assertion': 'off', // 10
    'unicorn/consistent-function-scoping': 'off', // 9
    'react/no-unescaped-entities': 'off', // 8
    'react-hooks/rules-of-hooks': 'off', // 7
    'react/set-state-in-effect': 'off', // 5
    'unicorn/prefer-number-properties': 'off', // 5
    '@nkzw/no-instanceof': 'off', // 4
    'typescript/no-unnecessary-type-assertion': 'off', // 4
    'unicorn/prefer-string-replace-all': 'off', // 4
    'react/jsx-key': 'off', // 3
    'react/static-components': 'off', // 3
    'typescript/no-misused-promises': 'off', // 3
    'typescript/no-unsafe-assignment': 'off', // 2
    'typescript/switch-exhaustiveness-check': 'off', // 2
    '@nkzw/require-use-effect-arguments': 'off', // 1
    'no-console': 'off', // 1
    'react/refs': 'off', // 1
    'typescript/consistent-type-imports': 'off', // 1
    'typescript/no-duplicate-type-constituents': 'off', // 1
    'unicorn/prefer-dom-node-append': 'off', // 1
  },
  overrides: [
    {
      // One effect here leaves 'tabs' out of its dependency list. Other files mark
      // the same choice with an eslint-disable-line comment; this keeps it to one file.
      files: ['src/hooks/guideNav.ts'],
      rules: { 'react-hooks/exhaustive-deps': 'off' },
    },
  ],
});
