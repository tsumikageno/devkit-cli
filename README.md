# devkit-cli

A lightweight, portable command-line toolkit for everyday development workflows.

**Automate the repetitive work. Keep the important decisions human.**

## Philosophy

- **AI is optional.** Core commands work without an AI provider, API key, or paid service.
- **Free-tier friendly.** Prefer local tools and existing developer tooling over hosted services.
- **Project independent.** Configure checks and conventions per repository.
- **Safe by default.** Inspect changes, protect uncommitted work, and ask before consequential GitHub actions.
- **Portable.** Install once and use across projects.

## Planned commands

| Command | Purpose |
| --- | --- |
| `devkit init` | Add an editable DevKit configuration to a project |
| `devkit verify` | Run configured local quality checks |
| `devkit start` | Synchronize the base branch and create a feature branch |
| `devkit commit` | Suggest and confirm a conventional commit message |
| `devkit pr` | Push a feature branch and open a pull request |
| `devkit sync` | Safely update the local base branch after a merge |

The command list is a roadmap, not a claim that these commands are implemented yet.

## Design goals

- Node.js-first, with no mandatory runtime framework.
- Support common package managers and project types through configuration.
- Use Git for version control and GitHub CLI (`gh`) for optional GitHub operations.
- Never push directly to the protected/default branch as part of the normal workflow.
- Never merge a pull request automatically.
- Never discard or silently overwrite a user's work.
- Keep AI integrations separate from the core command set.

## Status

Early development. The initial implementation and configuration format are still being designed.

## License

MIT. See [LICENSE](LICENSE) once added.
