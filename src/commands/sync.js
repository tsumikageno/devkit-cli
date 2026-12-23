import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { loadConfig } from '../lib/config.js';

const execFileAsync = promisify(execFile);

async function git(args, cwd, runner) {
  try {
    if (runner) return await runner('git', args, cwd);
    const result = await execFileAsync('git', args, {
      cwd,
      windowsHide: true,
      maxBuffer: 2 * 1024 * 1024,
      timeout: 60_000,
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

export async function runSync({
  cwd = process.cwd(),
  stdout = process.stdout,
  stderr = process.stderr,
  commandRunner,
} = {}) {
  const root = await git(['rev-parse', '--show-toplevel'], cwd, commandRunner);
  if (!root.ok) {
    stderr.write('This folder is not inside a Git repository.\n');
    return 1;
  }

  const [branch, status, remote] = await Promise.all([
    git(['branch', '--show-current'], cwd, commandRunner),
    git(['status', '--porcelain', '--untracked-files=all'], cwd, commandRunner),
    git(['remote', 'get-url', 'origin'], cwd, commandRunner),
  ]);

  if (!branch.ok || !branch.stdout) {
    stderr.write('Could not determine the current branch. Check whether HEAD is detached.\n');
    return 1;
  }
  if (!status.ok) {
    stderr.write(`Could not inspect the working tree: ${status.stderr}\n`);
    return 1;
  }
  if (status.stdout) {
    stderr.write('Your working tree has uncommitted or untracked changes. Commit or stash them before syncing.\n');
    for (const line of status.stdout.split('\n').filter(Boolean)) {
      stderr.write(`  ${line}\n`);
    }
    return 1;
  }
  if (!remote.ok || !remote.stdout) {
    stderr.write('No origin remote is configured. Add an origin remote before syncing.\n');
    return 1;
  }

  let base = 'main';
  try {
    const config = await loadConfig(cwd);
    if (typeof config.baseBranch === 'string' && config.baseBranch.trim()) {
      base = config.baseBranch.trim();
    }
  } catch {
    // Sync remains usable without a DevKit config.
  }

  const validBase = await git(['check-ref-format', '--branch', base], cwd, commandRunner);
  if (!validBase.ok) {
    stderr.write(`The configured base branch name '${base}' is invalid. Check devkit.config.mjs.\n`);
    return 1;
  }

  stdout.write('\nDEVKIT — SYNC WORKFLOW\n');
  stdout.write('────────────────────────────────────────\n');
  stdout.write(`  Repository  ${root.stdout}\n`);
  stdout.write(`  Current     ${branch.stdout}\n`);
  stdout.write(`  Base        ${base}\n`);
  stdout.write('  Working tree clean\n');

  stdout.write('\nFetching the latest remote references...\n');
  const fetched = await git(['fetch', 'origin'], cwd, commandRunner);
  if (!fetched.ok) {
    stderr.write(`Could not fetch from origin: ${fetched.stderr}\n`);
    return 1;
  }

  const remoteBase = await git(
    ['show-ref', '--verify', '--quiet', `refs/remotes/origin/${base}`],
    cwd,
    commandRunner,
  );
  if (!remoteBase.ok) {
    stderr.write(`Remote branch 'origin/${base}' was not found. No branch was switched.\n`);
    return 1;
  }

  const localBase = await git(
    ['show-ref', '--verify', '--quiet', `refs/heads/${base}`],
    cwd,
    commandRunner,
  );

  if (localBase.ok) {
    if (branch.stdout !== base) {
      const switched = await git(['switch', base], cwd, commandRunner);
      if (!switched.ok) {
        stderr.write(`Could not switch to '${base}': ${switched.stderr}\n`);
        return 1;
      }
    }
  } else {
    const created = await git(['switch', '--track', '-c', base, `origin/${base}`], cwd, commandRunner);
    if (!created.ok) {
      stderr.write(`Could not create local '${base}' tracking branch: ${created.stderr}\n`);
      return 1;
    }
    stdout.write(`Created local '${base}' tracking branch.\n`);
    stdout.write(`\nLocal '${base}' is now synchronized with origin/${base}.\n`);
    stdout.write('Your previous task branch was kept; DevKit did not delete it.\n');
    return 0;
  }

  stdout.write(`\nUpdating local '${base}' with fast-forward only...\n`);
  const pulled = await git(['pull', '--ff-only', 'origin', base], cwd, commandRunner);
  if (!pulled.ok) {
    stderr.write(`Could not fast-forward '${base}': ${pulled.stderr}\n`);
    stderr.write('No local commits were reset or discarded. Resolve the branch history manually, then run devkit sync again.\n');
    return 1;
  }

  stdout.write(`\nLocal '${base}' is up to date with origin/${base}.\n`);
  if (branch.stdout !== base) {
    stdout.write(`Your previous task branch '${branch.stdout}' was kept; DevKit did not delete it.\n`);
  }
  return 0;
}
