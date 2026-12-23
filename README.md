# devkit-cli

A lightweight, portable command-line toolkit for everyday development workflows.

**Automate the repetitive work. Keep the important decisions human.**

## Philosophy

- **AI is optional.** Core commands work without an AI provider, API key, or paid service.
- **Free-tier friendly.** Prefer local tools and existing developer tooling over hosted services.
- **Project independent.** Configure checks and conventions per repository.
- **Safe by default.** Inspect changes, protect uncommitted work, and ask before consequential GitHub actions.
- **Portable.** Install once and use across projects.

## Commands

| Command | Status | Purpose |
| --- | --- | --- |
| `devkit init` | Available | Create an editable DevKit configuration from the current project |
| `devkit verify` | Available | Run configured local quality checks |
| `devkit start` | Available | Show a project briefing, Git status, and optional PR awareness; offer task-branch creation |
| `devkit commit` | Available | Review changes, choose files to stage, and create a conventional commit |
| `devkit pr` | Available | Inspect a branch, prepare a templated PR, and submit it after confirmation |
| `devkit sync` | Available | Fetch origin and safely fast-forward the local base branch |

## Documentation

The [DevKit Handbook](docs/README.md) explains the project's philosophy, getting started, safety, independence, and practical troubleshooting. It is Markdown-first and readable directly on GitHub.

## Initialize a project

Run this from the root of an existing project:

```sh
devkit init
```

DevKit creates an editable `devkit.config.mjs` without changing your application files or package manifest. For Node.js projects, it detects the package manager from the `packageManager` field or a single lockfile, then adds checks for common scripts it finds (`test`, `typecheck`, `lint`, and `build`). If the package manager is unclear or no common scripts exist, it creates a minimal config for you to edit. Review generated commands before relying on them.

Preview the config without writing it:

```sh
devkit init --dry-run
```

If `devkit.config.mjs` already exists, init leaves it untouched. It never overwrites your settings.

## Project briefing

Run this from a project folder:

```sh
devkit start
```

DevKit summarizes the project name, package manager, common framework clues, available package scripts, current Git branch, working-tree changes, and upstream sync status. In an interactive terminal, it can also guide you through creating a task branch (feature, bug fix, maintenance, documentation, or a custom name). It validates the branch name, checks for an existing local branch, and asks before creating and switching to it. Existing uncommitted changes are not discarded.

If GitHub CLI (`gh`) is installed and authenticated, DevKit also tries to read the pull request associated with the current branch. Without it, the local briefing still works; the PR status is clearly marked unavailable. DevKit does not install tools, sync branches, push, or start your development server.

Use `--json` for a machine-readable, non-interactive report:

```sh
devkit start --json
```

## Guided commits

Run this after making changes:

```sh
devkit commit
```

DevKit displays the current branch and changed files, then lets you stage all changes, select specific paths, or use changes that are already staged. It offers conventional commit types (`feat`, `fix`, `chore`, `docs`, `refactor`, `test`, `perf`, `style`, `revert`, or a custom type), suggests a scope from configured path mappings when possible, and previews the final message.

The command asks for explicit confirmation before committing. Cancelling after staging leaves those changes staged; it does not discard them. Unstaged changes remain in the working tree. It does not push or create a pull request. The command currently requires an interactive terminal.

## Guided pull requests

Run this from a committed task branch:

```sh
devkit pr
```

DevKit checks the current branch, working tree, origin remote, base branch, and commits ahead of the base. It refuses to create a PR from the base branch or push uncommitted changes. The base branch comes from `baseBranch` in `devkit.config.mjs`, defaulting to `main`.

Choose a built-in template for a feature, bug fix, maintenance/refactor, or documentation change. DevKit suggests a title from the latest commit and lets you keep or replace the template description. You choose whether the PR should be a draft.

If GitHub CLI (`gh`) is installed and authenticated, DevKit checks for an existing PR. Existing PRs are displayed rather than duplicated; you can optionally inspect checks or open the PR in your browser. If no PR exists, DevKit asks before pushing the branch and creating the PR.

Without GitHub CLI or authentication, the local workflow still prepares the title and description. You can optionally let DevKit push with Git, then open the GitHub compare page and create the PR manually. GitHub authentication is not required for the rest of DevKit.

DevKit never pushes without confirmation, never creates a PR without confirmation, and never merges a PR. The command currently requires an interactive terminal.

## Safe branch synchronization

Run this after a task branch has been merged:

```sh
devkit sync
```

DevKit checks that the working tree is clean, fetches `origin`, and switches to the configured base branch (default `main`). It updates that branch with `git pull --ff-only`, so it will not create a merge commit or overwrite divergent local history. If the local base branch does not exist, DevKit creates it to track `origin/<base>`.

Your task branch is kept. DevKit does not delete branches, reset commits, stash changes, or push anything. If a fast-forward is not possible, it stops and explains that the branch history needs manual attention. GitHub CLI is not required.

## Local verification

You can also create a config manually from [templates/devkit.config.example.mjs](templates/devkit.config.example.mjs).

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

Then run:

```sh
devkit verify
devkit verify --sequential
devkit verify --json
```

Checks run locally on your machine. They do not consume GitHub Actions minutes or require GitHub authentication. Commands use your current project directory and environment. The default timeout is two minutes per check; configure `verify.timeout` or an individual check's `timeout` to change it.

## Design goals

- Node.js-first, with no mandatory runtime dependencies.
- Support common package managers and project types through configuration.
- Use Git for version control and GitHub CLI (`gh`) for optional GitHub operations.
- Never push directly to the protected/default branch as part of the normal workflow.
- Never merge a pull request automatically.
- Never discard or silently overwrite a user's work.
- Keep AI integrations separate from the core command set.

## Development

- Node.js 20+
- `npm test` runs the built-in Node test suite.
- `npm run check` performs JavaScript syntax checks.

## Status

Early development. Project initialization, local verification, project briefing, guided commits, guided pull requests, and safe branch synchronization are available.

## License

MIT. See [LICENSE](LICENSE).
