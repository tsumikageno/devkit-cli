import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { runInit } from '../src/commands/init.js';

async function withProject(callback) {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'devkit-init-'));
  const output = [];
  const stdout = { write: (chunk) => output.push(String(chunk)) };

  try {
    await callback({ cwd, stdout, output });
  } finally {
    await fs.rm(cwd, { recursive: true, force: true });
  }
}

test('creates a config and detects common npm scripts', async () => {
  await withProject(async ({ cwd, stdout, output }) => {
    await fs.writeFile(path.join(cwd, 'package.json'), JSON.stringify({
      packageManager: 'npm@10.0.0',
      scripts: {
        test: 'node --test',
        typecheck: 'tsc --noEmit',
        lint: 'eslint .',
        build: 'vite build',
      },
    }));

    const result = await runInit({ cwd, stdout });
    const config = await fs.readFile(path.join(cwd, 'devkit.config.mjs'), 'utf8');

    assert.equal(result, 0);
    assert.match(config, /packageManager: "npm"/);
    assert.match(config, /npm run test/);
    assert.match(config, /npm run typecheck/);
    assert.match(config, /npm run lint/);
    assert.match(config, /npm run build/);
    assert.match(output.join(''), /Detected checks: Tests, TypeScript, Lint, Build/);
  });
});

test('detects a package manager from a single lockfile', async () => {
  await withProject(async ({ cwd, stdout }) => {
    await fs.writeFile(path.join(cwd, 'package.json'), JSON.stringify({
      scripts: { test: 'node --test' },
    }));
    await fs.writeFile(path.join(cwd, 'pnpm-lock.yaml'), 'lockfileVersion: 9');

    await runInit({ cwd, stdout });
    const config = await fs.readFile(path.join(cwd, 'devkit.config.mjs'), 'utf8');

    assert.match(config, /packageManager: "pnpm"/);
    assert.match(config, /pnpm run test/);
  });
});

test('uses an empty editable config when no package manifest exists', async () => {
  await withProject(async ({ cwd, stdout, output }) => {
    await runInit({ cwd, stdout });
    const config = await fs.readFile(path.join(cwd, 'devkit.config.mjs'), 'utf8');

    assert.match(config, /packageManager: "auto"/);
    assert.match(config, /Add commands that already work in your project/);
    assert.match(output.join(''), /No package-manager checks were added/);
  });
});

test('does not guess a package manager when multiple lockfiles exist', async () => {
  await withProject(async ({ cwd, stdout }) => {
    await fs.writeFile(path.join(cwd, 'package.json'), JSON.stringify({
      scripts: { test: 'node --test' },
    }));
    await fs.writeFile(path.join(cwd, 'package-lock.json'), '{}');
    await fs.writeFile(path.join(cwd, 'pnpm-lock.yaml'), 'lockfileVersion: 9');

    await runInit({ cwd, stdout });
    const config = await fs.readFile(path.join(cwd, 'devkit.config.mjs'), 'utf8');

    assert.match(config, /packageManager: "auto"/);
    assert.doesNotMatch(config, /npm run test|pnpm run test/);
  });
});

test('dry-run previews the config without writing a file', async () => {
  await withProject(async ({ cwd, stdout, output }) => {
    await fs.writeFile(path.join(cwd, 'package.json'), JSON.stringify({
      scripts: { build: 'vite build' },
    }));

    const result = await runInit({ cwd, dryRun: true, stdout });

    assert.equal(result, 0);
    assert.match(output.join(''), /Preview/);
    assert.match(output.join(''), /npm run build/);
    await assert.rejects(fs.access(path.join(cwd, 'devkit.config.mjs')), { code: 'ENOENT' });
  });
});

test('leaves an existing config untouched', async () => {
  await withProject(async ({ cwd, stdout, output }) => {
    const configPath = path.join(cwd, 'devkit.config.mjs');
    const original = 'export default { checks: [] };\n';
    await fs.writeFile(configPath, original);

    const result = await runInit({ cwd, stdout });

    assert.equal(result, 0);
    assert.equal(await fs.readFile(configPath, 'utf8'), original);
    assert.match(output.join(''), /Nothing was changed/);
  });
});

test('reports malformed package.json instead of guessing project scripts', async () => {
  await withProject(async ({ cwd, stdout }) => {
    await fs.writeFile(path.join(cwd, 'package.json'), '{ invalid json');

    await assert.rejects(runInit({ cwd, stdout }), /contains invalid JSON/);
    await assert.rejects(fs.access(path.join(cwd, 'devkit.config.mjs')), { code: 'ENOENT' });
  });
});

test('does not assume npm when package.json declares an unsupported package manager', async () => {
  await withProject(async ({ cwd, stdout }) => {
    await fs.writeFile(path.join(cwd, 'package.json'), JSON.stringify({
      packageManager: 'deno@2.0.0',
      scripts: { test: 'deno test' },
    }));

    await runInit({ cwd, stdout });
    const config = await fs.readFile(path.join(cwd, 'devkit.config.mjs'), 'utf8');

    assert.match(config, /packageManager: "auto"/);
    assert.doesNotMatch(config, /npm run test/);
  });
});
