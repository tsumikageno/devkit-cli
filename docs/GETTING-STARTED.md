# Getting Started

This guide is for people who are new to DevKit, new to command-line tools, or returning to development after a break. You can take it one step at a time.

## What is DevKit?

DevKit is a command-line toolkit for repeatable development workflows. Its first available workflow is local verification: running the checks you configure for a project and reporting which ones pass or fail.

It does not write your application for you. It helps you check and manage the work you do, whether that work came from you, a teammate, or an AI coding tool.

## What you need

For the current CLI:

- Node.js 20 or newer.
- A project where you can run the checks you want DevKit to execute.
- A terminal opened in that project's folder.

You do not need an AI API key, GitHub authentication, or a paid service to run local verification.

## Try the current verification command

1. Open your project folder in your terminal.
2. Create a `devkit.config.mjs` file in the project root.
3. Add the checks your project already uses.
4. Run `devkit verify`.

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
