# Getting Started

This guide is for people who are new to DevKit, new to command-line tools, or returning to development after a break. You can take it one step at a time.

## What is DevKit?

DevKit is a command-line toolkit for repeatable development workflows. Its available workflows include project initialization, local verification, and a project briefing. Initialization creates an editable configuration; verification runs the checks you configure and reports which ones pass or fail; the briefing summarizes your project and Git state.

It does not write your application for you. It helps you check and manage the work you do, whether that work came from you, a teammate, or an AI coding tool.

## What you need

For the current CLI:

- Node.js 20 or newer.
- A project where you can run the checks you want DevKit to execute.
- A terminal opened in that project's folder.

You do not need an AI API key, GitHub authentication, or a paid service to run local verification.

## Initialize your project

1. Open your project folder in your terminal.
2. Preview the configuration if you want to see what DevKit would create:

   ```sh
   devkit init --dry-run
   ```

3. Create the configuration:

   ```sh
   devkit init
   ```

DevKit creates `devkit.config.mjs` in the current folder. In Node.js projects, it looks for a declared package manager or a single lockfile and recognizes common scripts such as `test`, `typecheck`, `lint`, and `build`. It does not install packages, change `package.json`, or overwrite an existing DevKit config.

If the project has no recognizable scripts, that's okay. The generated config is editable, and you can add the commands your project already uses. If more than one package-manager lockfile is present, DevKit avoids guessing and leaves the checks empty.

Review the generated commands before running them. Initialization is a starting point, not a claim that every detected script is the right check for your project.

## Run local verification

After reviewing `devkit.config.mjs`, run `devkit verify` to execute the configured checks.

For example:

```js
export default {
  verify: {
    parallel: true,
    timeout: 120_000,
  },
  checks: [
    { name: 'Tests', command: 'npm test' },
    { name: 'Build', command: 'npm run build' },
  ],
};
```

Then:

```sh
devkit verify
```

The example assumes your project has `npm test` and `npm run build` scripts. If it does not, replace them with commands that actually exist in your project. You can also begin with just one check.

## What if a check fails?

A failure is information, not a verdict on you or your ability. Read the command output, identify which check failed, and investigate that issue before changing unrelated code.

Start with [Understanding errors](handbook/understanding-errors.md).

## Current project status

DevKit is in early development. Check the command table in the root [README](../README.md) for what is available today and what is still planned. Do not assume a planned command is implemented.

## Keep learning

You do not have to memorize every command. Look them up, ask questions, and learn the parts that matter to the task in front of you. The goal is steady progress and responsible habits, not pretending to know everything.

## Get a project briefing

From the root of a project, run:

```sh
devkit start
```

The briefing shows what DevKit can detect locally: project name, package manager, common framework clues, package scripts, current Git branch, uncommitted changes, and whether the local branch is ahead of or behind its upstream. If GitHub CLI (`gh`) is installed and authenticated, it also checks for a pull request associated with the current branch.

In an interactive terminal, DevKit offers a small menu for creating a task branch. You can choose a feature, bug fix, maintenance task, documentation task, or enter a custom branch name. DevKit validates the name and asks for confirmation before switching branches. Choosing cancel leaves your branch unchanged.

This command does not discard changes, synchronize branches, push commits, install dependencies, or launch the development server. Without GitHub CLI or network access, the local project briefing remains available and PR status is reported as unavailable.

For scripts and other tools, use the non-interactive JSON report:

```sh
devkit start --json
```

## Synchronize after a merge

After your pull request has been merged, you can update your local base branch with:

```sh
devkit sync
```

Run it from your task branch or from the base branch. DevKit checks that your working tree is clean, fetches `origin`, and switches to the configured base branch (usually `main`). It uses a fast-forward-only update, which means Git will stop rather than create a merge commit or discard local commits if the histories have diverged.

Your task branch is kept. DevKit does not delete branches, stash or reset changes, or push to GitHub. If the update cannot be completed safely, read the message and resolve the Git history manually before trying again.
