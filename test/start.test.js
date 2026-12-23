import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { PassThrough } from 'node:stream';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { runStart } from '../src/commands/start.js';

const execFileAsync = promisify(execFile);

async function withProject(callback) {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'devkit-start-'));
  try {
    await callback(cwd);
  } finally {
    await fs.rm(cwd, { recursive: true, force: true });
  }
}

async function initGit(cwd) {
  await execFileAsync('git', ['init', '-b', 'main'], { cwd });
}

test('prints a local project briefing as JSON without requiring GitHub CLI', async () => {
  await withProject(async (cwd) => {
    await fs.writeFile(path.join(cwd, 'package.json'), JSON.stringify({
      name: 'sample-project',
      packageManager: 'pnpm@9.0.0',
      scripts: { dev: 'vite', test: 'node --test' },
      devDependencies: { vite: '^6.0.0', typescript: '^5.0.0' },
    }));
    await fs.writeFile(path.join(cwd, 'pnpm-lock.yaml'), 'lockfileVersion: 9');
    await initGit(cwd);

    let output = '';
    const result = await runStart({
      cwd,
      json: true,
      interactive: false,
      stdout: { write: (chunk) => { output += chunk; } },
    });
    const report = JSON.parse(output);

    assert.equal(result, 0);
    assert.equal(report.project.name, 'sample-project');
    assert.equal(report.project.packageManager, 'pnpm');
    assert.ok(report.project.stack.includes('Vite'));
    assert.ok(report.project.stack.includes('TypeScript'));
    assert.deepEqual(report.project.scripts.map((script) => script.name), ['dev', 'test']);
    assert.equal(report.git.branch, 'main');
    assert.equal(report.git.clean, true);
    assert.equal(report.pullRequest.available, false);
  });
});

test('reports a useful briefing outside a Git repository', async () => {
  await withProject(async (cwd) => {
    let output = '';
    await runStart({
      cwd,
      interactive: false,
      stdout: { write: (chunk) => { output += chunk; } },
    });

    assert.match(output, /DEVKIT — PROJECT BRIEFING/);
    assert.match(output, /not inside a Git repository/i);
    assert.match(output, /PULL REQUEST/);
  });
});

test('does not guess when multiple package-manager lockfiles exist', async () => {
  await withProject(async (cwd) => {
    await fs.writeFile(path.join(cwd, 'package.json'), JSON.stringify({ name: 'ambiguous-project' }));
    await fs.writeFile(path.join(cwd, 'package-lock.json'), '{}');
    await fs.writeFile(path.join(cwd, 'pnpm-lock.yaml'), 'lockfileVersion: 9');

    let output = '';
    await runStart({
      cwd,
      json: true,
      interactive: false,
      stdout: { write: (chunk) => { output += chunk; } },
    });

    assert.equal(JSON.parse(output).project.packageManager, 'Ambiguous (multiple lockfiles)');
  });
});

test('creates a task branch only after explicit confirmation', async () => {
  await withProject(async (cwd) => {
    await initGit(cwd);
    const stdin = new PassThrough();
    const output = [];
    const errors = [];
    const run = runStart({
      cwd,
      interactive: true,
      stdin,
      stdout: { write: (chunk) => { output.push(String(chunk)); } },
      stderr: { write: (chunk) => { errors.push(String(chunk)); } },
    });

    setTimeout(() => stdin.end('1\nadd settings panel\ny\n'), 50);
    await run;

    const branch = await execFileAsync('git', ['branch', '--show-current'], { cwd });
    assert.equal(branch.stdout.trim(), 'feat/add-settings-panel');
    assert.match(output.join(''), /Created and switched to feat\/add-settings-panel/);
    assert.deepEqual(errors, []);
  });
});

test('cancel leaves the current branch unchanged', async () => {
  await withProject(async (cwd) => {
    await initGit(cwd);
    const stdin = new PassThrough();
    const output = [];
    const run = runStart({
      cwd,
      interactive: true,
      stdin,
      stdout: { write: (chunk) => { output.push(String(chunk)); } },
      stderr: { write: () => {} },
    });

    setTimeout(() => stdin.end('6\n'), 50);
    await run;

    const branch = await execFileAsync('git', ['branch', '--show-current'], { cwd });
    assert.equal(branch.stdout.trim(), 'main');
    assert.match(output.join(''), /No branch created/);
  });
});
