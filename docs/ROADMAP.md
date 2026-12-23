# Documentation Roadmap

This roadmap describes possible documentation improvements. It is not a promise that every item is scheduled or implemented.

## Foundation

- [x] Establish a Markdown-first documentation home.
- [x] Document the project's philosophy and beginner-friendly approach.
- [x] Explain independence, fallbacks, and safe automation.
- [x] Add a practical guide to investigating errors.

## Next handbook topics

- [ ] Running and understanding tests.
- [ ] Understanding build errors.
- [ ] TypeScript errors in plain language.
- [ ] Dependency and package-manager problems.
- [ ] Git branches, commits, and pull requests.
- [ ] Troubleshooting common local environment issues.

## Practical tutorials

- [ ] Create your first project verification config.
- [ ] Verify code produced with an AI assistant.
- [ ] Work with feature branches and pull requests.
- [ ] Run checks locally when hosted CI is unavailable.
- [ ] Understand deployment options and their remaining dependencies.

## Terminal installation and first-run experience

Make DevKit straightforward to install and call from any project directory, without requiring users to clone the repository or understand its internals first.

- [ ] Prepare package metadata, executable entry point, and release configuration for npm distribution.
- [ ] Support a simple global installation flow (for example, `npm install -g devkit-cli`) and verify the `devkit` command works in a fresh terminal.
- [ ] Document prerequisites, installation, PATH troubleshooting, updating, and uninstalling in plain language.
- [ ] Provide a clear first-run path through `devkit --help` and the existing project commands.
- [ ] Explain what each command inspects or changes, what success and failure look like, and what users can do next.
- [ ] Keep the core installation and command workflows free of mandatory AI services, API keys, or paid subscriptions.
- [ ] Publish only after the core commands have completed disposable-repository validation and release checks.

The goal is one easy entry point in the terminal, with transparent behavior and no hidden setup. Installation should be simple, but users should still understand where DevKit operates and what a command will change.

## Future product direction: Technical Debt Resolver

- [ ] Read-only project inventory.
- [ ] Configuration, path, import, and dependency tracing.
- [ ] Evidence-based findings with confidence and severity.
- [ ] Plain-language explanations and prioritized remediation plans.
- [ ] Guided, permission-based fixes followed by configured verification.

See [Technical Debt Resolver](./TECHNICAL-DEBT-RESOLVER.md) for the design direction, safety boundaries, and possible implementation phases.

This capability should help developers understand the project they have, regardless of how it was created. It must not assume that AI-assisted code is inherently broken, mistake unfamiliar patterns for defects, or make destructive changes automatically. The first implementation should inspect and explain before it ever attempts to edit.

## Documentation automation, later

Once the handbook has enough content to justify a dedicated site, consider a small GitHub Actions workflow to:

1. Validate Markdown links and documentation structure on pull requests.
2. Build the documentation site from the Markdown source.
3. Publish the site when approved changes reach the default branch.

The source of truth should remain the Markdown files in this repository. Automation should validate and publish reviewed content; it should not silently rewrite documentation or make unreviewed changes.

The handbook must remain readable directly on GitHub even if the website or its deployment workflow is unavailable. Any publishing setup should be optional presentation infrastructure, not a requirement for using DevKit.
