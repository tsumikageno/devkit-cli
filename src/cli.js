const VERSION = '0.1.0';

const COMMANDS = [
  ['init', 'Create a project-level DevKit configuration'],
  ['verify', 'Run configured local quality checks'],
  ['start', 'Sync the base branch and create a feature branch'],
  ['commit', 'Suggest and confirm a commit message'],
  ['pr', 'Push a branch and open a pull request'],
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

export function runCli(args = []) {
  const [command] = args;

  if (!command || command === 'help' || command === '--help' || command === '-h') {
    printHelp();
    return;
  }

  if (command === 'version' || command === '--version' || command === '-v') {
    console.log(`devkit ${VERSION}`);
    return;
  }

  const knownCommand = COMMANDS.find(([name]) => name === command);
  if (knownCommand) {
    console.error(`The '${command}' command is planned but not implemented yet.`);
    process.exitCode = 1;
    return;
  }

  console.error(`Unknown command: ${command}`);
  console.error('Run devkit --help to see available commands.');
  process.exitCode = 1;
}
