import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { runSync } from '../src/commands/sync.js';

const execFileAsync = promisify(execFile);

async function git(args, cwd) {
  return execFileAsync('git', args, { cwd, windowsHide: true });
}

async function withRepository(callback) {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'devkit-sync-'));
  const cwd = path.join(parent, 'project');
  const remote = path.join(parent, 'remote.git');
  await fs.mkdir(cwd);
  try {
    await git(['init', '--bare', remote]);
    await git(['init', '-b', 'main'], cwd);
    await git(['config', 'user.name', 'DevKit Test'], cwd);
    await git(['config', 'user.email', 'devkit-test@example.com'], cwd);
    await fs.writeFile(path.join(cwd, 'README.md'), '# Sample\n');
    await git(['add', 'README.md'], cwd);
    await git(['commit', '-m', 'docs: initial commit'], cwd);
    await git(['remote', 'add', 'origin', remote], cwd);
    await git(['push', '-u', 'origin', 'main'], cwd);
    await callback({ cwd, remote, parent });
  } finally {
    await fs.rm(parent, { recursive: true, force: true });
  }
}

async function advanceRemoteMain({ remote, parent }) {
  const updater = path.join(parent, 'updater');
  await git(['clone', remote, updater]);
  await git(['config', 'user.name', 'Remote Updater'], updater);
  await git(['config', 'user.email', 'updater@example.com'], updater);
  await fs.writeFile(path.join(updater, 'remote-change.txt'), 'Remote update\n');
  await git(['add', 'remote-change.txt'], updater);
  await git(['commit', '-m', 'chore: advance remote main'], updater);
  await git(['push', 'origin', 'main'], updater);
}

test('fetches and fast-forwards the base branch while keeping the task branch', async () => {
  await withRepository(async (context) => {
    const { cwd } = context;
    await git(['switch', '-c', 'feat/sample-task'], cwd);
    await fs.writeFile(path.join(cwd, 'feature.txt'), 'Task work\n');
    await git(['add', 'feature.txt'], cwd);
    await git(['commit', '-m', 'feat: add task'], cwd);
    await advanceRemoteMain(context);

    let output = '';
    let errors = '';
    const result = await runSync({
      cwd,
      stdout: { write: (chunk) => { output += chunk; } },
      stderr: { write: (chunk) => { errors += chunk; } },
    });

    const branch = await git(['branch', '--show-current'], cwd);
    const file = await fs.readFile(path.join(cwd, 'remote-change.txt'), 'utf8');
    const taskBranch = await git(['show-ref', '--verify', 'refs/heads/feat/sample-task'], cwd);

    assert.equal(result, 0);
    assert.equal(branch.stdout.trim(), 'main');
    assert.equal(file, 'Remote update\n');
    assert.ok(taskBranch.stdout.trim());
    assert.match(output, /fast-forward only/i);
    assert.match(output, /task branch 'feat\/sample-task' was kept/i);
    assert.equal(errors, '');
  });
});

test('refuses to sync when tracked or untracked changes exist', async () => {
  await withRepository(async ({ cwd }) => {
    await git(['switch', '-c', 'feat/dirty'], cwd);
    await fs.writeFile(path.join(cwd, 'untracked.txt'), 'Keep me\n');
    let errors = '';
    const result = await runSync({
      cwd,
      stdout: { write: () => {} },
      stderr: { write: (chunk) => { errors += chunk; } },
    });
    const branch = await git(['branch', '--show-current'], cwd);

    assert.equal(result, 1);
    assert.equal(branch.stdout.trim(), 'feat/dirty');
    assert.match(errors, /uncommitted or untracked changes/i);
    assert.equal(await fs.readFile(path.join(cwd, 'untracked.txt'), 'utf8'), 'Keep me\n');
  });
});

test('stops when the local base branch has diverged from origin', async () => {
  await withRepository(async (context) => {
    const { cwd } = context;
    await git(['switch', 'main'], cwd);
    await fs.writeFile(path.join(cwd, 'local-only.txt'), 'Local commit\n');
    await git(['add', 'local-only.txt'], cwd);
    await git(['commit', '-m', 'chore: local-only change'], cwd);
    await git(['switch', '-c', 'feat/diverged'], cwd);
    await advanceRemoteMain(context);

    let errors = '';
    const result = await runSync({
      cwd,
      stdout: { write: () => {} },
      stderr: { write: (chunk) => { errors += chunk; } },
    });
    const branch = await git(['branch', '--show-current'], cwd);
    const localCommit = await git(['log', '-1', '--format=%s', 'main'], cwd);

    assert.equal(result, 1);
    assert.equal(branch.stdout.trim(), 'main');
    assert.equal(localCommit.stdout.trim(), 'chore: local-only change');
    assert.match(errors, /fast-forward/i);
    assert.match(errors, /no local commits were reset or discarded/i);
  });
});

test('reports a missing origin without changing branches', async () => {
  await withRepository(async ({ cwd }) => {
    await git(['remote', 'remove', 'origin'], cwd);
    await git(['switch', '-c', 'feat/no-origin'], cwd);
    let errors = '';
    const result = await runSync({
      cwd,
      stdout: { write: () => {} },
      stderr: { write: (chunk) => { errors += chunk; } },
    });
    const branch = await git(['branch', '--show-current'], cwd);

    assert.equal(result, 1);
    assert.equal(branch.stdout.trim(), 'feat/no-origin');
    assert.match(errors, /no origin remote/i);
  });
});
