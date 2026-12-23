import { runInit } from './commands/init.js';
import { runVerify } from './commands/verify.js';
import { runStart } from './commands/start.js';
import { runCommit } from './commands/commit.js';
import { runPr } from './commands/pr.js';
import { runSync } from './commands/sync.js';

const VERSION = '0.1.0';

const COMMANDS = [
  ['init', 'Create a project-level DevKit configuration'],
  ['verify', 'Run configured local quality checks'],
  ['start', 'Show a project briefing and offer task-branch setup'],
  ['commit', 'Review changes and create a conventional commit'],
  ['pr', 'Prepare and submit a pull request after confirmation'],
  ['sync', 'Safely synchronize the local base branch'],
];

function printHelp() {
  console.log('devkit — a lightweight development workflow toolkit');
  console.log('');
  console.log('Usage: devkit <command> [options]');
  console.log('');
  console.log('Commands:');
  for (const [name, description] of COMMANDS) {
    console.log(`  ${name.padEnd(10)} ${description}`);
  }
  console.log('');
  console.log('Run devkit <command> --help for command-specific help.');
  console.log('AI is optional; core functionality is designed to work without it.');
}

function printInitHelp() {
  console.log('Usage: devkit init [--dry-run]');
  console.log('');
  console.log('Create devkit.config.mjs in the current project directory.');
  console.log('Common package scripts are detected when the package manager is clear.');
  console.log('  --dry-run  Preview the generated config without writing a file');
}

function printStartHelp() {
  console.log('Usage: devkit start [--json]');
  console.log('');
  console.log('Inspect the current project, Git state, and associated pull request.');
  console.log('In an interactive terminal, optionally create a task branch.');
  console.log('  --json  Print the briefing as machine-readable JSON (no prompts)');
}

function printVerifyHelp() {
  console.log('Usage: devkit verify [--json] [--sequential]');
  console.log('');
  console.log('Run checks from devkit.config.mjs on this machine.');
  console.log('  --json        Print machine-readable JSON');
  console.log('  --sequential  Run checks one at a time');
}

function printCommitHelp() {
  console.log('Usage: devkit commit');
  console.log('');
  console.log('Review changed files, choose what to stage, and create a conventional commit.');
  console.log('The command is interactive and always asks before creating the commit.');
}

function printPrHelp() {
  console.log('Usage: devkit pr');
  console.log('');
  console.log('Inspect the current branch, prepare a pull request from a built-in template,');
  console.log('and ask before pushing or creating anything on GitHub.');
  console.log('GitHub CLI (gh) is optional; without it, DevKit prepares a manual workflow.');
}

function printSyncHelp() {
  console.log('Usage: devkit sync');
  console.log('');
  console.log('Fetch origin and safely update the configured local base branch.');
  console.log('Requires a clean working tree and uses fast-forward-only updates.');
  console.log('Keeps your task branches; it never deletes branches or discards commits.');
}

export async function runCli(args = []) {
  const [command, ...options] = args;

  if (!command || command === 'help' || command === '--help' || command === '-h') {
    printHelp();
    return 0;
  }

  if (command === 'version' || command === '--version' || command === '-v') {
    console.log(`devkit ${VERSION}`);
    return 0;
  }

  if (command === 'init') {
    if (options.includes('--help') || options.includes('-h')) {
      printInitHelp();
      return 0;
    }
    const unknownOptions = options.filter((option) => option !== '--dry-run');
    if (unknownOptions.length) {
      console.error(`Unknown init option(s): ${unknownOptions.join(', ')}`);
      printInitHelp();
      return 2;
    }
    try {
      return await runInit({ dryRun: options.includes('--dry-run') });
    } catch (error) {
      console.error(`devkit init: ${error.message}`);
      return 1;
    }
  }

  if (command === 'start') {
    if (options.includes('--help') || options.includes('-h')) {
      printStartHelp();
      return 0;
    }
    const unknownOptions = options.filter((option) => option !== '--json');
    if (unknownOptions.length) {
      console.error(`Unknown start option(s): ${unknownOptions.join(', ')}`);
      printStartHelp();
      return 2;
    }
    try {
      return await runStart({ json: options.includes('--json') });
    } catch (error) {
      console.error(`devkit start: ${error.message}`);
      return 1;
    }
  }

  if (command === 'verify') {
    if (options.includes('--help') || options.includes('-h')) {
      printVerifyHelp();
      return 0;
    }
    const unknownOptions = options.filter((option) => !['--json', '--sequential'].includes(option));
    if (unknownOptions.length) {
      console.error(`Unknown verify option(s): ${unknownOptions.join(', ')}`);
      printVerifyHelp();
      return 2;
    }
    try {
      return await runVerify({
        json: options.includes('--json'),
        sequential: options.includes('--sequential'),
      });
    } catch (error) {
      if (options.includes('--json')) {
        process.stdout.write(`${JSON.stringify({ error: error.message })}\n`);
      } else {
        console.error(`devkit verify: ${error.message}`);
      }
      return 1;
    }
  }

  if (command === 'commit') {
    if (options.includes('--help') || options.includes('-h')) {
      printCommitHelp();
      return 0;
    }
    if (options.length) {
      console.error(`Unknown commit option(s): ${options.join(', ')}`);
      printCommitHelp();
      return 2;
    }
    try {
      return await runCommit();
    } catch (error) {
      console.error(`devkit commit: ${error.message}`);
      return 1;
    }
  }

  if (command === 'pr') {
    if (options.includes('--help') || options.includes('-h')) {
      printPrHelp();
      return 0;
    }
    if (options.length) {
      console.error(`Unknown pr option(s): ${options.join(', ')}`);
      printPrHelp();
      return 2;
    }
    try {
      return await runPr();
    } catch (error) {
      console.error(`devkit pr: ${error.message}`);
      return 1;
    }
  }

  if (command === 'sync') {
    if (options.includes('--help') || options.includes('-h')) {
      printSyncHelp();
      return 0;
    }
    if (options.length) {
      console.error(`Unknown sync option(s): ${options.join(', ')}`);
      printSyncHelp();
      return 2;
    }
    try {
      return await runSync();
    } catch (error) {
      console.error(`devkit sync: ${error.message}`);
      return 1;
    }
  }

  const knownCommand = COMMANDS.find(([name]) => name === command);
  if (knownCommand) {
    console.error(`The '${command}' command is planned but not implemented yet.`);
    return 1;
  }

  console.error(`Unknown command: ${command}`);
  console.error('Run devkit --help to see available commands.');
  return 2;
}
