import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createInterface } from 'node:readline/promises';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../lib/config.js';

const execFileAsync = promisify(execFile);
const TEMPLATE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../templates/pull-requests');
const TEMPLATE_CHOICES = [
  ['1', 'feature', 'Feature or improvement'],
  ['2', 'bugfix', 'Bug fix'],
  ['3', 'maintenance', 'Maintenance or refactor'],
  ['4', 'docs', 'Documentation'],
];

async function command(file, args, cwd, commandRunner) {
  try {
    if (commandRunner) return await commandRunner(file, args, cwd);
    const result = await execFileAsync(file, args, {
      cwd,
      windowsHide: true,
      maxBuffer: 2 * 1024 * 1024,
      timeout: 30_000,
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

async function git(args, cwd, runner) {
  return command('git', args, cwd, runner);
}

async function ask(rl, prompt) {
  return (await rl.question(prompt)).trim();
}

function yes(value) {
  return ['y', 'yes'].includes(value.toLowerCase());
}

function remoteRepository(remoteUrl) {
  const value = remoteUrl.trim();
  const match = value.match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/i);
  return match?.[1] || null;
}

function compareUrl(remoteUrl, base, branch) {
  const repository = remoteRepository(remoteUrl);
  if (!repository) return null;
  return `https://github.com/${repository}/compare/${encodeURIComponent(base)}...${encodeURIComponent(branch)}?expand=1`;
}

async function readTemplate(name) {
  return fs.readFile(path.join(TEMPLATE_DIR, `${name}.md`), 'utf8');
}

async function inspectRepository(cwd, runner) {
  const root = await git(['rev-parse', '--show-toplevel'], cwd, runner);
  if (!root.ok) return { ok: false, reason: 'This folder is not inside a Git repository.' };

  const [branch, status, remote, upstream] = await Promise.all([
    git(['branch', '--show-current'], cwd, runner),
    git(['status', '--porcelain', '--untracked-files=all'], cwd, runner),
    git(['remote', 'get-url', 'origin'], cwd, runner),
    git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], cwd, runner),
  ]);

  if (!branch.ok || !branch.stdout) {
    return { ok: false, reason: 'A named branch is required. HEAD may be detached.' };
  }
  if (!remote.ok || !remote.stdout) {
    return { ok: false, reason: 'No origin remote is configured. Add a GitHub remote before creating a PR.' };
  }

  return {
    ok: true,
    root: root.stdout,
    branch: branch.stdout,
    clean: !status.stdout,
    changed: status.stdout ? status.stdout.split('\n').filter(Boolean) : [],
    remote: remote.stdout,
    upstream: upstream.ok ? upstream.stdout : null,
  };
}

async function printExistingPullRequest(pr, stdout) {
  stdout.write('\nEXISTING PULL REQUEST\n');
  stdout.write('────────────────────────────────────────\n');
  stdout.write(`  PR          #${pr.number} — ${pr.title}\n`);
  stdout.write(`  Status      ${pr.status}\n`);
  stdout.write(`  Base        ${pr.base}\n`);
  stdout.write(`  URL         ${pr.url}\n`);
  if (pr.reviewDecision) stdout.write(`  Review      ${pr.reviewDecision.replaceAll('_', ' ').toLowerCase()}\n`);
  if (pr.mergeState) stdout.write(`  Merge state ${pr.mergeState}\n`);
}

async function inspectExistingPullRequest(cwd, runner) {
  const result = await command('gh', [
    'pr', 'view', '--json',
    'number,title,url,state,isDraft,reviewDecision,mergeStateStatus,mergedAt,baseRefName,headRefName',
  ], cwd, runner);

  if (!result.ok) {
    const detail = `${result.stdout} ${result.stderr}`.toLowerCase();
    if (detail.includes('no pull requests found') || detail.includes('no pull request found')) {
      return { available: true, exists: false };
    }
    return { available: false, reason: result.code === 'ENOENT'
      ? 'GitHub CLI (gh) is not installed.'
      : 'GitHub CLI could not inspect this branch. Check authentication and network access.' };
  }

  try {
    const value = JSON.parse(result.stdout);
    let status = 'Open';
    if (value.mergedAt) status = 'Merged';
    else if (value.state === 'CLOSED') status = 'Closed without merging';
    else if (value.isDraft) status = 'Draft';
    else if (value.reviewDecision === 'APPROVED') status = 'Approved';
    else if (value.reviewDecision === 'CHANGES_REQUESTED') status = 'Changes requested';

    return {
      available: true,
      exists: true,
      pr: {
        number: value.number,
        title: value.title,
        url: value.url,
        status,
        base: value.baseRefName,
        reviewDecision: value.reviewDecision || null,
        mergeState: value.mergeStateStatus || null,
      },
    };
  } catch {
    return { available: false, reason: 'GitHub CLI returned an unreadable pull-request response.' };
  }
}

async function editBody(rl, body, stdout) {
  stdout.write('\nPULL REQUEST DESCRIPTION PREVIEW\n');
  stdout.write('────────────────────────────────────────\n');
  stdout.write(`${body.trim()}\n`);
  const choice = await ask(rl, '\nKeep this template, edit it, or cancel? [K/e/c]: ');
  if (choice.toLowerCase() === 'c' || choice.toLowerCase() === 'cancel') return null;
  if (!['e', 'edit'].includes(choice.toLowerCase())) return body;

  stdout.write('Enter the replacement description. Finish with a single "." on its own line.\n');
  const lines = [];
  while (true) {
    const line = await rl.question('');
    if (line === '.') break;
    lines.push(line);
  }
  const edited = lines.join('\n').trim();
  if (!edited) {
    stdout.write('The replacement was empty; keeping the selected template.\n');
    return body;
  }
  return `${edited}\n`;
}

async function preparePullRequest({ rl, cwd, base, stdout, stderr, runner }) {
  stdout.write('\nPULL REQUEST TEMPLATE\n');
  for (const [number, name, description] of TEMPLATE_CHOICES) {
    stdout.write(`  ${number}. ${description}\n`);
  }
  const choice = await ask(rl, 'Choose a template [1-4] (or 0 to cancel): ');
  if (choice === '0') return null;
  const selected = TEMPLATE_CHOICES.find(([number]) => number === choice);
  if (!selected) {
    stderr.write('Invalid template choice. No pull request was created.\n');
    return null;
  }

  const latestCommit = await git(['log', '-1', '--pretty=%s'], cwd, runner);
  const defaultTitle = latestCommit.ok ? latestCommit.stdout : '';
  const titleInput = await ask(rl, `PR title${defaultTitle ? ` [${defaultTitle}]` : ''}: `);
  const title = titleInput || defaultTitle;
  if (!title) {
    stderr.write('A pull request title is required.\n');
    return null;
  }

  let body;
  try {
    body = await readTemplate(selected[1]);
  } catch (error) {
    stderr.write(`Could not read the selected template: ${error.message}\n`);
    return null;
  }
  body = await editBody(rl, body, stdout);
  if (body === null) {
    stdout.write('Cancelled. No branch was pushed and no pull request was created.\n');
    return null;
  }

  const draft = yes(await ask(rl, 'Create as a draft PR? [y/N]: '));
  return { title, body, base, draft, template: selected[1] };
}

async function pushBranch({ cwd, repository, stdout, stderr, runner }) {
  const args = repository.upstream
    ? ['push']
    : ['push', '--set-upstream', 'origin', 'HEAD'];
  const result = await git(args, cwd, runner);
  if (!result.ok) {
    stderr.write(`Could not push the branch: ${result.stderr}\n`);
    return false;
  }
  stdout.write('Branch pushed successfully.\n');
  return true;
}

export async function runPr({
  cwd = process.cwd(),
  interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY),
  stdin = process.stdin,
  stdout = process.stdout,
  stderr = process.stderr,
  commandRunner,
} = {}) {
  if (!interactive) {
    stderr.write('devkit pr requires an interactive terminal for review and confirmation.\n');
    return 2;
  }

  const repository = await inspectRepository(cwd, commandRunner);
  if (!repository.ok) {
    stderr.write(`${repository.reason}\n`);
    return 1;
  }

  let config = {};
  try {
    config = await loadConfig(cwd);
  } catch {
    // The PR workflow remains usable without a DevKit config.
  }
  const base = typeof config.baseBranch === 'string' && config.baseBranch.trim()
    ? config.baseBranch.trim()
    : 'main';

  stdout.write('\nDEVKIT — PULL REQUEST WORKFLOW\n');
  stdout.write('────────────────────────────────────────\n');
  stdout.write(`  Repository  ${repository.root}\n`);
  stdout.write(`  Branch      ${repository.branch}\n`);
  stdout.write(`  Base        ${base}\n`);
  stdout.write(`  Remote      ${repository.remote}\n`);

  if (repository.branch === base) {
    stderr.write(`You are on the base branch (${base}). Switch to a task branch before creating a PR.\n`);
    return 1;
  }

  const compare = compareUrl(repository.remote, base, repository.branch);
  const ghVersion = await command('gh', ['--version'], cwd, commandRunner);
  let ghAvailable = ghVersion.ok;
  if (ghAvailable) {
    const auth = await command('gh', ['auth', 'status'], cwd, commandRunner);
    ghAvailable = auth.ok;
  }

  if (ghAvailable) {
    const existing = await inspectExistingPullRequest(cwd, commandRunner);
    if (existing.available && existing.exists) {
      await printExistingPullRequest(existing.pr, stdout);
      const rl = createInterface({ input: stdin, output: stdout });
      try {
        const checks = await ask(rl, 'Show PR checks? [y/N]: ');
        if (yes(checks)) {
          const result = await command('gh', ['pr', 'checks'], cwd, commandRunner);
          stdout.write(result.ok ? `${result.stdout || 'No check output.'}\n` : `Could not read checks: ${result.stderr}\n`);
        }
        const open = await ask(rl, 'Open this PR in your browser? [y/N]: ');
        if (yes(open)) {
          const result = await command('gh', ['pr', 'view', '--web'], cwd, commandRunner);
          if (!result.ok) stderr.write(`Could not open browser: ${result.stderr}\n`);
        }
      } finally {
        rl.close();
      }
      return 0;
    }
    if (!existing.available) {
      ghAvailable = false;
      stdout.write(`\n${existing.reason}\n`);
    }
  }

  if (!repository.clean) {
    stdout.write('\nUncommitted changes detected:\n');
    for (const item of repository.changed) stdout.write(`  ${item}\n`);
    stderr.write('Commit or stash your changes before creating a PR. DevKit will not push uncommitted work.\n');
    return 1;
  }

  const baseRef = `refs/remotes/origin/${base}`;
  const remoteBase = await git(['show-ref', '--verify', '--quiet', baseRef], cwd, commandRunner);
  const localBase = remoteBase.ok ? `origin/${base}` : base;
  const ahead = await git(['rev-list', '--count', `${localBase}..HEAD`], cwd, commandRunner);
  if (!ahead.ok || Number(ahead.stdout) < 1) {
    stderr.write(`No commits ahead of ${localBase}. Make at least one commit before creating a PR.\n`);
    return 1;
  }
  stdout.write(`  Commits ahead ${ahead.stdout}\n`);

  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const prepared = await preparePullRequest({ rl, cwd, base, stdout, stderr, runner: commandRunner });
    if (!prepared) return 0;

    stdout.write('\nREADY TO SUBMIT\n');
    stdout.write(`  Title       ${prepared.title}\n`);
    stdout.write(`  Base        ${prepared.base}\n`);
    stdout.write(`  Type        ${prepared.template}\n`);
    stdout.write(`  Draft       ${prepared.draft ? 'Yes' : 'No'}\n`);
    stdout.write('\nPR DESCRIPTION\n');
    stdout.write(`${prepared.body.trim()}\n`);

    if (ghAvailable) {
      const confirm = await ask(rl, 'Push this branch and create the PR? [y/N]: ');
      if (!yes(confirm)) {
        stdout.write('Cancelled. No push or pull request was created.\n');
        return 0;
      }
      if (!await pushBranch({ cwd, repository, stdout, stderr, runner: commandRunner })) return 1;

      const args = ['pr', 'create', '--title', prepared.title, '--body', prepared.body, '--base', base, '--head', repository.branch];
      if (prepared.draft) args.push('--draft');
      const created = await command('gh', args, cwd, commandRunner);
      if (!created.ok) {
        stderr.write(`Branch was pushed, but GitHub could not create the PR: ${created.stderr}\n`);
        if (compare) stdout.write(`Create it manually: ${compare}\n`);
        return 1;
      }
      stdout.write(`\nPull request created: ${created.stdout}\n`);
      return 0;
    }

    stdout.write('\nGitHub CLI is unavailable or not authenticated. DevKit can still prepare the PR locally.\n');
    stdout.write('You can push the branch yourself, then create the PR using the prepared title and description above.\n');
    const push = await ask(rl, 'Would you like DevKit to push this branch with Git? [y/N]: ');
    if (yes(push)) {
      if (!await pushBranch({ cwd, repository, stdout, stderr, runner: commandRunner })) return 1;
    } else {
      stdout.write(`When ready, run: git push --set-upstream origin HEAD\n`);
    }
    if (compare) stdout.write(`\nOpen this page to create the PR: ${compare}\n`);
    else stdout.write('\nOpen your repository on GitHub and create a PR from this branch.\n');
    stdout.write('\nCopy the title and description from the preview above. No PR was created automatically.\n');
    return 0;
  } finally {
    rl.close();
  }
}
