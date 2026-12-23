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
| `devkit init` | Planned | Add an editable DevKit configuration to a project |
| `devkit verify` | Available | Run configured local quality checks |
| `devkit start` | Planned | Synchronize the base branch and create a feature branch |
| `devkit commit` | Planned | Suggest and confirm a conventional commit message |
| `devkit pr` | Planned | Push a feature branch and open a pull request |
| `devkit sync` | Planned | Safely update the local base branch after a merge |

## Documentation

The [DevKit Handbook](docs/README.md) explains the project's philosophy, getting started, safety, independence, and practical troubleshooting. It is Markdown-first and readable directly on GitHub.

## Local verification

Create a `devkit.config.mjs` file in your project root. Start from the example at [templates/devkit.config.example.mjs](templates/devkit.config.example.mjs).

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

Early development. Local verification is the first implemented workflow; Git automation and GitHub integrations will follow.

## License

MIT. See [LICENSE](LICENSE).
