import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { PassThrough } from 'node:stream';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { runCommit } from '../src/commands/commit.js';

const execFileAsync = promisify(execFile);

async function withRepo(callback) {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'devkit-commit-'));
  try {
    await execFileAsync('git', ['init', '-b', 'main'], { cwd });
    await execFileAsync('git', ['config', 'user.name', 'DevKit Test'], { cwd });
    await execFileAsync('git', ['config', 'user.email', 'devkit-test@example.com'], { cwd });
    await fs.mkdir(path.join(cwd, 'src'));
    await fs.writeFile(path.join(cwd, 'src', 'app.js'), 'export const value = 1;\n');
    await execFileAsync('git', ['add', '.'], { cwd });
    await execFileAsync('git', ['commit', '-m', 'chore: initial fixture'], { cwd });
    await callback(cwd);
  } finally {
    await fs.rm(cwd, { recursive: true, force: true });
  }
}

async function runWithInput(cwd, input) {
  const stdin = new PassThrough();
  let output = '';
  let errors = '';
  const run = runCommit({
    cwd,
    interactive: true,
    stdin,
    stdout: { write: (chunk) => { output += String(chunk); } },
    stderr: { write: (chunk) => { errors += String(chunk); } },
  });
  setTimeout(() => stdin.end(input), 20);
  const code = await run;
  return { code, output, errors };
}

test('creates a conventional feature commit after explicit confirmation', async () => {
  await withRepo(async (cwd) => {
    await fs.writeFile(path.join(cwd, 'src', 'app.js'), 'export const value = 2;\n');
    const result = await runWithInput(cwd, '1\n1\napp\nadd app value\ny\n');
    assert.equal(result.code, 0);
    assert.match(result.output, /feat\(app\): add app value/);
    const log = await execFileAsync('git', ['log', '-1', '--pretty=%s'], { cwd });
    assert.equal(log.stdout.trim(), 'feat(app): add app value');
  });
});

test('supports a custom commit type and selected file paths', async () => {
  await withRepo(async (cwd) => {
    await fs.writeFile(path.join(cwd, 'src', 'app.js'), 'export const value = 3;\n');
    await fs.writeFile(path.join(cwd, 'notes.txt'), 'local note\n');
    const result = await runWithInput(cwd, '2\nsrc/app.js\n10\nbuild\ncore\nprepare app build\ny\n');
    assert.equal(result.code, 0);
    const log = await execFileAsync('git', ['log', '-1', '--pretty=%s'], { cwd });
    assert.equal(log.stdout.trim(), 'build(core): prepare app build');
    const status = await execFileAsync('git', ['status', '--short'], { cwd });
    assert.match(status.stdout, /notes.txt/);
  });
});

test('can commit changes that were already staged', async () => {
  await withRepo(async (cwd) => {
    await fs.writeFile(path.join(cwd, 'src', 'app.js'), 'export const value = 4;\n');
    await execFileAsync('git', ['add', 'src/app.js'], { cwd });
    const result = await runWithInput(cwd, '3\n2\napp\nfix app value\ny\n');
    assert.equal(result.code, 0);
    const log = await execFileAsync('git', ['log', '-1', '--pretty=%s'], { cwd });
    assert.equal(log.stdout.trim(), 'fix(app): fix app value');
  });
});

test('cancellation does not stage or commit changes', async () => {
  await withRepo(async (cwd) => {
    await fs.writeFile(path.join(cwd, 'src', 'app.js'), 'export const value = 5;\n');
    const result = await runWithInput(cwd, '4\n');
    assert.equal(result.code, 0);
    assert.match(result.output, /No commit was created/);
    const status = await execFileAsync('git', ['status', '--short'], { cwd });
    assert.match(status.stdout, /^ M src\/app.js/m);
  });
});

test('declines commit confirmation and leaves staged changes intact', async () => {
  await withRepo(async (cwd) => {
    await fs.writeFile(path.join(cwd, 'src', 'app.js'), 'export const value = 6;\n');
    const result = await runWithInput(cwd, '1\n5\n\nupdate app\nn\n');
    assert.equal(result.code, 0);
    assert.match(result.output, /Staged changes were left staged/);
    const status = await execFileAsync('git', ['status', '--short'], { cwd });
    assert.match(status.stdout, /^M  src\/app.js/m);
  });
});

test('reports a clean working tree without prompting', async () => {
  await withRepo(async (cwd) => {
    const result = await runCommit({
      cwd,
      interactive: true,
      stdin: new PassThrough(),
      stdout: { write: () => {} },
      stderr: { write: () => {} },
    });
    assert.equal(result, 0);
  });
});

test('requires an interactive terminal', async () => {
  const result = await runCommit({
    cwd: process.cwd(),
    interactive: false,
    stdout: { write: () => {} },
    stderr: { write: () => {} },
  });
  assert.equal(result, 2);
});
