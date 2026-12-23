import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createInterface } from 'node:readline/promises';
import { loadConfig } from '../lib/config.js';

const execFileAsync = promisify(execFile);
const COMMIT_TYPES = [
  ['1', 'feat', 'A new feature'],
  ['2', 'fix', 'A bug fix'],
  ['3', 'chore', 'Maintenance or tooling'],
  ['4', 'docs', 'Documentation only'],
  ['5', 'refactor', 'Code change without behavior change'],
  ['6', 'test', 'Adding or updating tests'],
  ['7', 'perf', 'Performance improvement'],
  ['8', 'style', 'Formatting or style-only change'],
  ['9', 'revert', 'Reverting a previous change'],
  ['10', 'custom', 'Enter a custom type'],
];

async function git(args, cwd) {
  try {
    const result = await execFileAsync('git', args, {
      cwd,
      windowsHide: true,
      maxBuffer: 2 * 1024 * 1024,
      timeout: 10_000,
    });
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

function parseStatus(output) {
  return output.split('\n').filter(Boolean).map((line) => ({
    code: line.slice(0, 2),
    path: line.slice(3),
    staged: line[0] !== ' ' && line[0] !== '?',
    unstaged: line[1] !== ' ',
    untracked: line.startsWith('??'),
  }));
}

function printChanges(changes, stdout) {
  stdout.write('\nCHANGED FILES\n');
  for (const change of changes) {
    const state = change.untracked ? 'untracked' : change.staged && change.unstaged
      ? 'staged + modified'
      : change.staged ? 'staged' : 'not staged';
    stdout.write(`  [${state}] ${change.path}\n`);
  }
}

function slugScope(filePath, scopes = {}) {
  const match = Object.entries(scopes)
    .filter(([prefix]) => filePath.startsWith(prefix))
    .sort(([a], [b]) => b.length - a.length)[0];
  return match?.[1] || '';
}

async function ask(rl, prompt) {
  return (await rl.question(prompt)).trim();
}

async function selectChanges({ rl, changes, cwd, stdout, stderr }) {
  const staged = changes.filter((change) => change.staged);
  stdout.write('\nSTAGING OPTIONS\n');
  stdout.write('  1. Stage all changed files\n');
  stdout.write('  2. Stage specific file paths\n');
  if (staged.length) stdout.write('  3. Commit already-staged changes only\n');
  stdout.write('  4. Cancel\n');
  const choice = await ask(rl, 'Choose an option: ');

  if (choice === '4' || !['1', '2', ...(staged.length ? ['3'] : [])].includes(choice)) {
    stdout.write('Cancelled. No commit was created.\n');
    return false;
  }

  if (choice === '1') {
    const result = await git(['add', '-A'], cwd);
    if (!result.ok) {
      stderr.write(`Could not stage changes: ${result.stderr}\n`);
      return false;
    }
  } else if (choice === '2') {
    stdout.write('Enter file paths separated by commas (paths with commas are not supported here).\n');
    const input = await ask(rl, 'File paths: ');
    const paths = input.split(',').map((item) => item.trim()).filter(Boolean);
    if (!paths.length) {
      stdout.write('No paths selected. No commit was created.\n');
      return false;
    }
    const result = await git(['add', '--', ...paths], cwd);
    if (!result.ok) {
      stderr.write(`Could not stage selected paths: ${result.stderr}\n`);
      return false;
    }
  }

  const stagedAfter = await git(['diff', '--cached', '--name-only'], cwd);
  if (!stagedAfter.ok || !stagedAfter.stdout) {
    stdout.write('There are no staged changes to commit.\n');
    return false;
  }

  const unstagedAfter = await git(['diff', '--name-only'], cwd);
  if (unstagedAfter.ok && unstagedAfter.stdout) {
    stdout.write('Note: unstaged changes will remain in your working tree.\n');
  }
  stdout.write('\nFILES TO BE COMMITTED\n');
  for (const file of stagedAfter.stdout.split('\n').filter(Boolean)) {
    stdout.write(`  • ${file}\n`);
  }
  return true;
}

export async function runCommit({
  cwd = process.cwd(),
  interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY),
  stdin = process.stdin,
  stdout = process.stdout,
  stderr = process.stderr,
} = {}) {
  if (!interactive) {
    stderr.write('devkit commit requires an interactive terminal for review and confirmation.\n');
    return 2;
  }

  const root = await git(['rev-parse', '--show-toplevel'], cwd);
  if (!root.ok) {
    stderr.write('This folder is not inside a Git repository.\n');
    return 1;
  }

  const branch = await git(['branch', '--show-current'], cwd);
  if (!branch.ok || !branch.stdout) {
    stderr.write('Could not determine the current branch. Check whether HEAD is detached.\n');
    return 1;
  }

  const status = await git(['status', '--short', '--untracked-files=all'], cwd);
  if (!status.ok) {
    stderr.write(`Could not inspect Git changes: ${status.stderr}\n`);
    return 1;
  }
  const changes = parseStatus(status.stdout);
  if (!changes.length) {
    stdout.write('Working tree is clean. Nothing to commit.\n');
    return 0;
  }

  let config = {};
  try {
    config = await loadConfig(cwd);
  } catch {
    // Commit remains usable without a DevKit project config.
  }

  stdout.write('\nDEVKIT — COMMIT WORKFLOW\n');
  stdout.write('────────────────────────────────────────\n');
  stdout.write(`  Repository  ${root.stdout}\n`);
  stdout.write(`  Branch      ${branch.stdout}\n`);
  printChanges(changes, stdout);
  if (branch.stdout === (config.baseBranch || 'main')) {
    stdout.write('\nWarning: you are committing directly on the base branch.\n');
  }

  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const ready = await selectChanges({ rl, changes, cwd, stdout, stderr });
    if (!ready) return 0;

    stdout.write('\nCOMMIT TYPE\n');
    for (const [number, type, description] of COMMIT_TYPES) {
      stdout.write(`  ${number.padEnd(3)} ${type.padEnd(10)} ${description}\n`);
    }
    const typeChoice = await ask(rl, 'Choose a type [1-10]: ');
    let type = COMMIT_TYPES.find(([number]) => number === typeChoice)?.[1];
    if (!type) {
      stderr.write('Invalid commit type. No commit was created.\n');
      return 2;
    }
    if (type === 'custom') {
      type = await ask(rl, 'Custom type: ');
      if (!/^[a-z][a-z0-9-]*$/.test(type)) {
        stderr.write('Commit type must start with a lowercase letter and contain only lowercase letters, numbers, or hyphens.\n');
        return 2;
      }
    }

    const stagedFiles = (await git(['diff', '--cached', '--name-only'], cwd)).stdout
      .split('\n').filter(Boolean);
    const suggestedScope = stagedFiles.length === 1
      ? slugScope(stagedFiles[0], config.commits?.scopes || {})
      : '';
    const scopeInput = await ask(rl, `Scope (optional)${suggestedScope ? ` [${suggestedScope}]` : ''}: `);
    const scope = scopeInput || suggestedScope;
    if (scope && !/^[a-z0-9][a-z0-9-]*$/.test(scope)) {
      stderr.write('Scope must contain lowercase letters, numbers, or hyphens. No commit was created.\n');
      return 2;
    }

    const description = await ask(rl, 'Short description: ');
    if (!description) {
      stderr.write('A commit description is required. No commit was created.\n');
      return 2;
    }
    const message = `${type}${scope ? `(${scope})` : ''}: ${description}`;
    stdout.write(`\nCOMMIT MESSAGE\n  ${message}\n`);
    const confirm = (await ask(rl, 'Create this commit? [y/N]: ')).toLowerCase();
    if (!['y', 'yes'].includes(confirm)) {
      stdout.write('Cancelled. Staged changes were left staged; no commit was created.\n');
      return 0;
    }

    const committed = await git(['commit', '-m', message], cwd);
    if (!committed.ok) {
      stderr.write(`Git could not create the commit: ${committed.stderr}\n`);
      return 1;
    }
    stdout.write(`\nCommit created: ${message}\n`);
    if (committed.stdout) stdout.write(`${committed.stdout}\n`);
    return 0;
  } finally {
    rl.close();
  }
}
