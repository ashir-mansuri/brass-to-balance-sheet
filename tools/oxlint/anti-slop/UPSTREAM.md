# Vendored anti-slop Oxlint plugin

- **Source:** the `install-anti-slop` skill bundle (`assets/anti-slop`), MIT licence, © 2026 Dillon Mulroy (see `LICENSE` here).
- **Upstream repository and commit:** unknown – the bundle carries no repository URL or commit id.
- **Pristine snapshot:** 38 files copied verbatim on 2026-12-07 with the skill's `scripts/install.mjs`. SHA-256 of the sorted per-file `sha256sum` list of the bundle: `24f771967ed0c6595fcac4adb93086b4996ccb06a570146f059e720bbf807acf`. Re-run that command on a newer bundle to see whether it changed.
- **Installed path:** `tools/oxlint/anti-slop/` (generic plugin `index.ts`; the opt-in `effect/` plugin is copied but not registered – this project does not use Effect).
- **Configuration:** `oxlint.config.ts` at the project root (December 2026). It extends `@cloudflare/oxlint-config`, which already has 12 of these rules as `quality/...` plus `oxc/no-accumulating-spread`, and registers this plugin for the six the preset lacks: `no-module-mocking`, `no-runtime-typeof`, `no-shape-in-symbol-names`, `no-unknown-parameters`, `require-readable-spacing` and `require-safety-comment-for-type-assertion`. The last two were switched off at first because existing code broke them (11 and 1 findings). The code was fixed and both were switched on in version 1.12.4 (December 2026). The earlier `.oxlintrc.json` was never in the repository.
- **Nested vendor code:** `vendor/eslint-stylistic/` keeps its own `LICENSE` and `UPSTREAM.md`.

## Local deviations

- `LICENSE` added beside the plugin (the MIT notice must travel with copies). No rule files were changed.

## Dependencies

- `oxlint` and `@oxlint/plugins` are development dependencies pinned to the same exact version (1.98.0, December 2026). Upgrade them together.
- Run the rules with `npm run lint`.
