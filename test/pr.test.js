import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { PassThrough } from 'node:stream';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { runPr } from '../src/commands/pr.js';

const execFileAsync = promisify(execFile);

async function withRepository(callback) {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'devkit-pr-'));
  const cwd = path.join(parent, 'project');
  const remote = path.join(parent, 'remote.git');
  await fs.mkdir(cwd);
  try {
    await execFileAsync('git', ['init', '--bare', remote]);
    await execFileAsync('git', ['init', '-b', 'main'], { cwd });
    await execFileAsync('git', ['config', 'user.name', 'DevKit Test'], { cwd });
    await execFileAsync('git', ['config', 'user.email', 'devkit-test@example.com'], { cwd });
    await fs.writeFile(path.join(cwd, 'README.md'), '# Sample\n');
    await execFileAsync('git', ['add', 'README.md'], { cwd });
    await execFileAsync('git', ['commit', '-m', 'docs: add sample project'], { cwd });
    await execFileAsync('git', ['remote', 'add', 'origin', remote], { cwd });
    await execFileAsync('git', ['push', '-u', 'origin', 'main'], { cwd });
    await execFileAsync('git', ['switch', '-c', 'feat/sample-change'], { cwd });
    await fs.writeFile(path.join(cwd, 'feature.txt'), 'A sample feature\n');
    await execFileAsync('git', ['add', 'feature.txt'], { cwd });
    await execFileAsync('git', ['commit', '-m', 'feat: add sample feature'], { cwd });
    await callback({ cwd, remote });
  } finally {
    await fs.rm(parent, { recursive: true, force: true });
  }
}

async function realCommand(file, args, cwd) {
  try {
    const result = await execFileAsync(file, args, { cwd, windowsHide: true });
    return { ok: true, stdout: result.stdout.trim(), stderr: result.stderr.trim() };
  } catch (error) {
    return {
      ok: false,
      code: error.code,
      stdout: String(error.stdout || '').trim(),
      stderr: String(error.stderr || error.message || '').trim(),
    };
  }
}

test('prepares a templated PR and asks before pushing when GitHub CLI is unavailable', async () => {
  await withRepository(async ({ cwd, remote }) => {
    const stdin = new PassThrough();
    const output = [];
    const errors = [];
    const commandRunner = async (file, args, workingDirectory) => {
      if (file === 'gh') return { ok: false, code: 'ENOENT', stderr: 'gh is not installed' };
      return realCommand(file, args, workingDirectory);
    };

    const run = runPr({
      cwd,
      interactive: true,
      stdin,
      stdout: { write: (chunk) => output.push(String(chunk)) },
      stderr: { write: (chunk) => errors.push(String(chunk)) },
      commandRunner,
    });
    setTimeout(() => stdin.end('1\n\nk\nn\ny\n'), 50);
    const result = await run;

    assert.equal(result, 0);
    assert.match(output.join(''), /PULL REQUEST DESCRIPTION PREVIEW/);
    assert.match(output.join(''), /feat: add sample feature/);
    assert.match(output.join(''), /Branch pushed successfully/);
    assert.match(output.join(''), /create the PR using the prepared title and description/i);
    assert.deepEqual(errors, []);

    const pushed = await execFileAsync('git', ['--git-dir', remote, 'rev-parse', 'refs/heads/feat/sample-change']);
    assert.ok(pushed.stdout.trim());
  });
});

test('shows an existing pull request instead of creating a duplicate', async () => {
  await withRepository(async ({ cwd }) => {
    const stdin = new PassThrough();
    const output = [];
    const calls = [];
    const commandRunner = async (file, args, workingDirectory) => {
      calls.push([file, args]);
      if (file === 'gh' && args[0] === '--version') return { ok: true, stdout: 'gh version test' };
      if (file === 'gh' && args[0] === 'auth') return { ok: true, stdout: 'Logged in' };
      if (file === 'gh' && args[0] === 'pr' && args[1] === 'view' && args[2] === '--json') {
        return {
          ok: true,
          stdout: JSON.stringify({
            number: 12,
            title: 'Existing feature PR',
            url: 'https://github.com/example/project/pull/12',
            state: 'OPEN',
            isDraft: false,
            reviewDecision: 'REVIEW_REQUIRED',
            mergeStateStatus: 'CLEAN',
            mergedAt: null,
            baseRefName: 'main',
          }),
        };
      }
      if (file === 'gh' && args[0] === 'pr' && args[1] === 'checks') {
        return { ok: true, stdout: 'All checks passed' };
      }
      return realCommand(file, args, workingDirectory);
    };

    const run = runPr({
      cwd,
      interactive: true,
      stdin,
      stdout: { write: (chunk) => output.push(String(chunk)) },
      stderr: { write: () => {} },
      commandRunner,
    });
    setTimeout(() => stdin.end('n\nn\n'), 50);
    const result = await run;

    assert.equal(result, 0);
    assert.match(output.join(''), /EXISTING PULL REQUEST/);
    assert.match(output.join(''), /#12 — Existing feature PR/);
    assert.equal(calls.some(([file, args]) => file === 'gh' && args[0] === 'pr' && args[1] === 'create'), false);
  });
});

test('refuses to create a pull request from the base branch', async () => {
  await withRepository(async ({ cwd }) => {
    await execFileAsync('git', ['switch', 'main'], { cwd });
    let errorOutput = '';
    const result = await runPr({
      cwd,
      interactive: true,
      stdin: new PassThrough(),
      stdout: { write: () => {} },
      stderr: { write: (chunk) => { errorOutput += chunk; } },
      commandRunner: async (file, args, workingDirectory) => {
        if (file === 'gh') return { ok: false, code: 'ENOENT', stderr: 'not installed' };
        return realCommand(file, args, workingDirectory);
      },
    });

    assert.equal(result, 1);
    assert.match(errorOutput, /base branch \(main\)/);
  });
});
