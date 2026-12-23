import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';

const execFileAsync = promisify(execFile);
const STACK_HINTS = [
  ['react', 'React'],
  ['vue', 'Vue'],
  ['svelte', 'Svelte'],
  ['next', 'Next.js'],
  ['vite', 'Vite'],
  ['astro', 'Astro'],
  ['express', 'Express'],
  ['tailwindcss', 'Tailwind CSS'],
  ['typescript', 'TypeScript'],
];

async function command(file, args, cwd) {
  try {
    const result = await execFileAsync(file, args, {
      cwd,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
      timeout: 5_000,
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

async function readProject(cwd) {
  const packagePath = path.join(cwd, 'package.json');
  let packageJson = null;

  try {
    packageJson = JSON.parse(await fs.readFile(packagePath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      return {
        name: path.basename(cwd),
        packageManager: 'Not inspected',
        stack: ['Not inspected'],
        scripts: [],
        packageJsonFound: false,
        error: error instanceof SyntaxError
          ? 'package.json contains invalid JSON.'
          : `Could not read package.json: ${error.message}`,
      };
    }
  }

  const dependencies = {
    ...packageJson?.dependencies,
    ...packageJson?.devDependencies,
  };
  const stack = STACK_HINTS
    .filter(([dependency]) => Object.hasOwn(dependencies, dependency))
    .map(([, label]) => label);

  if (packageJson?.devDependencies?.['@types/node'] || packageJson?.dependencies?.['@types/node']) {
    stack.push('Node.js types');
  }
  if (await fileExists(path.join(cwd, 'tsconfig.json')) && !stack.includes('TypeScript')) {
    stack.push('TypeScript config');
  }

  const packageManager = await detectPackageManager(cwd, packageJson);
  const scripts = Object.entries(packageJson?.scripts || {})
    .filter(([, value]) => typeof value === 'string')
    .map(([name, commandText]) => ({ name, command: commandText }));

  return {
    name: typeof packageJson?.name === 'string' && packageJson.name.trim()
      ? packageJson.name
      : path.basename(cwd),
    packageManager,
    stack: stack.length ? [...new Set(stack)] : ['No common framework detected'],
    scripts,
    packageJsonFound: Boolean(packageJson),
  };
}

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function detectPackageManager(cwd, packageJson) {
  const declared = typeof packageJson?.packageManager === 'string'
    ? packageJson.packageManager.split('@')[0]
    : null;
  if (declared) return declared;

  const lockfiles = [
    ['package-lock.json', 'npm'],
    ['npm-shrinkwrap.json', 'npm'],
    ['pnpm-lock.yaml', 'pnpm'],
    ['yarn.lock', 'yarn'],
    ['bun.lock', 'bun'],
    ['bun.lockb', 'bun'],
  ];
  const found = [];
  for (const [filename, manager] of lockfiles) {
    if (await fileExists(path.join(cwd, filename))) found.push(manager);
  }
  const unique = [...new Set(found)];
  if (unique.length === 1) return unique[0];
  if (unique.length > 1) return 'Ambiguous (multiple lockfiles)';
  return packageJson ? 'npm (default; no lockfile found)' : 'Not detected';
}

async function inspectGit(cwd) {
  const root = await command('git', ['rev-parse', '--show-toplevel'], cwd);
  if (!root.ok) return { available: false, reason: 'This folder is not inside a Git repository.' };

  const [branchResult, statusResult, upstreamResult] = await Promise.all([
    command('git', ['branch', '--show-current'], cwd),
    command('git', ['status', '--porcelain'], cwd),
    command('git', ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], cwd),
  ]);

  if (!branchResult.ok) {
    return { available: true, root: root.stdout, error: 'Could not determine the current branch.' };
  }

  const statusLines = statusResult.stdout ? statusResult.stdout.split('\n').filter(Boolean) : [];
  let sync = { upstream: null, ahead: null, behind: null, note: 'No upstream branch is configured.' };

  if (upstreamResult.ok) {
    const counts = await command('git', ['rev-list', '--left-right', '--count', `HEAD...${upstreamResult.stdout}`], cwd);
    if (counts.ok) {
      const [ahead, behind] = counts.stdout.split(/\s+/).map(Number);
      sync = { upstream: upstreamResult.stdout, ahead, behind, note: null };
    } else {
      sync = { upstream: upstreamResult.stdout, ahead: null, behind: null, note: 'Could not compare with upstream.' };
    }
  }

  return {
    available: true,
    root: root.stdout,
    branch: branchResult.stdout || '(detached HEAD)',
    clean: statusLines.length === 0,
    changedFiles: statusLines.length,
    ...sync,
  };
}

async function inspectPullRequest(cwd, git) {
  if (!git.available || !git.branch || git.branch === '(detached HEAD)') {
    return { available: false, reason: 'A named Git branch is required to look up its pull request.' };
  }

  const result = await command('gh', [
    'pr', 'view', '--json',
    'number,title,url,state,isDraft,reviewDecision,mergeStateStatus,mergedAt,baseRefName,headRefName',
  ], cwd);

  if (!result.ok) {
    const detail = result.stderr.toLowerCase();
    const reason = result.code === 'ENOENT'
      ? 'GitHub CLI (gh) is not installed.'
      : detail.includes('no pull requests found')
        ? 'No pull request is associated with this branch.'
        : 'GitHub CLI could not retrieve PR status. Check authentication and network access.';
    return { available: false, reason };
  }

  try {
    const pr = JSON.parse(result.stdout);
    let status = 'Open';
    if (pr.mergedAt) status = 'Merged';
    else if (pr.state === 'CLOSED') status = 'Closed without merging';
    else if (pr.isDraft) status = 'Draft';
    else if (pr.reviewDecision === 'APPROVED') status = 'Approved';
    else if (pr.reviewDecision === 'CHANGES_REQUESTED') status = 'Changes requested';
    else if (pr.state === 'OPEN') status = 'Open — awaiting review or decision';

    return {
      available: true,
      number: pr.number,
      title: pr.title,
      url: pr.url,
      status,
      base: pr.baseRefName,
      head: pr.headRefName,
      mergeState: pr.mergeStateStatus || null,
    };
  } catch {
    return { available: false, reason: 'GitHub CLI returned an unreadable PR response.' };
  }
}

function printReport(report, stdout) {
  const line = (label, value) => stdout.write(`  ${label.padEnd(18)} ${value}\n`);
  stdout.write('\nDEVKIT — PROJECT BRIEFING\n');
  stdout.write('────────────────────────────────────────\n');
  line('Project', report.project.name);
  if (report.project.error) line('Project note', report.project.error);
  line('Package manager', report.project.packageManager);
  line('Stack clues', report.project.stack.join(', '));
  line('Scripts', report.project.scripts.length
    ? report.project.scripts.map((script) => script.name).join(', ')
    : 'No package scripts detected');

  stdout.write('\nGIT\n');
  if (!report.git.available) {
    line('Repository', report.git.reason);
  } else if (report.git.error) {
    line('Repository', report.git.error);
  } else {
    line('Repository root', report.git.root);
    line('Branch', report.git.branch);
    line('Working tree', report.git.clean ? 'Clean' : ` ${report.git.changedFiles} changed path(s)`);
    line('Upstream', report.git.upstream || 'Not configured');
    if (report.git.ahead !== null) line('Ahead / behind', `${report.git.ahead} / ${report.git.behind}`);
    else line('Sync', report.git.note);
  }

  stdout.write('\nPULL REQUEST\n');
  if (report.pullRequest.available) {
    line('PR', `#${report.pullRequest.number} — ${report.pullRequest.status}`);
    line('Title', report.pullRequest.title);
    line('Base', report.pullRequest.base);
    line('URL', report.pullRequest.url);
    if (report.pullRequest.mergeState) line('Merge state', report.pullRequest.mergeState);
  } else {
    line('Status', report.pullRequest.reason);
  }

  stdout.write('\nNEXT STEPS\n');
  if (!report.git.available) {
    stdout.write('  Initialize Git in this project when you are ready to use branch workflows.\n');
  } else if (report.git.error) {
    stdout.write('  Check the Git repository state before continuing.\n');
  } else if (!report.git.clean) {
    stdout.write('  Review or commit your existing changes before switching branches.\n');
  } else if (report.git.behind > 0) {
    stdout.write('  Your branch is behind its upstream. Review synchronization before starting new work.\n');
  } else {
    stdout.write('  Your local project is ready for the next development task.\n');
  }
  stdout.write('\n');
}

function slugify(value) {
  return value.toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

async function chooseBranch({ cwd, git, stdin, stdout, stderr }) {
  if (!git.available || git.error) return;
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    stdout.write('Would you like to create a task branch?\n');
    stdout.write('  1. Feature\n  2. Bug fix\n  3. Maintenance / refactor\n  4. Documentation\n  5. Custom branch name\n  6. Cancel\n');
    const choice = (await rl.question('Choose an option [1-6]: ')).trim();
    const prefixes = { '1': 'feat', '2': 'fix', '3': 'chore', '4': 'docs' };
    if (choice === '6' || !['1', '2', '3', '4', '5'].includes(choice)) {
      stdout.write('No branch created.\n');
      return;
    }

    let branchName;
    if (choice === '5') {
      branchName = (await rl.question('Branch name: ')).trim();
    } else {
      const description = (await rl.question('Short task description: ')).trim();
      const slug = slugify(description);
      if (!slug) {
        stderr.write('A branch description is required. No branch was created.\n');
        return;
      }
      branchName = `${prefixes[choice]}/${slug}`;
    }

    const valid = await command('git', ['check-ref-format', '--branch', branchName], cwd);
    if (!valid.ok) {
      stderr.write('That branch name is not valid. No branch was created.\n');
      return;
    }

    const exists = await command('git', ['show-ref', '--verify', '--quiet', `refs/heads/${branchName}`], cwd);
    if (exists.ok) {
      stderr.write(`Branch '${branchName}' already exists locally. No branch was created.\n`);
      return;
    }

    if (!git.clean) {
      stdout.write(`Warning: ${git.changedFiles} changed path(s) are uncommitted and will remain in your working tree.\n`);
    }
    const confirm = (await rl.question(`Create and switch to '${branchName}'? [y/N]: `)).trim().toLowerCase();
    if (confirm !== 'y' && confirm !== 'yes') {
      stdout.write('Cancelled. No branch was created.\n');
      return;
    }

    const created = await command('git', ['switch', '-c', branchName], cwd);
    if (!created.ok) {
      stderr.write(`Could not create branch: ${created.stderr}\n`);
      return;
    }
    stdout.write(`Created and switched to ${branchName}.\n`);
  } finally {
    rl.close();
  }
}

export async function runStart({
  cwd = process.cwd(),
  json = false,
  interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY),
  stdin = process.stdin,
  stdout = process.stdout,
  stderr = process.stderr,
} = {}) {
  const project = await readProject(cwd);
  const git = await inspectGit(cwd);
  const pullRequest = await inspectPullRequest(cwd, git);
  const report = { project, git, pullRequest };

  if (json) {
    stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return 0;
  }

  printReport(report, stdout);
  if (interactive) await chooseBranch({ cwd, git, stdin, stdout, stderr });
  else if (git.available && !git.error) {
    stdout.write('Run devkit start in an interactive terminal to create a task branch.\n');
  }
  return 0;
}
