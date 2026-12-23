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

## Documentation automation, later

Once the handbook has enough content to justify a dedicated site, consider a small GitHub Actions workflow to:

1. Validate Markdown links and documentation structure on pull requests.
2. Build the documentation site from the Markdown source.
3. Publish the site when approved changes reach the default branch.

The source of truth should remain the Markdown files in this repository. Automation should validate and publish reviewed content; it should not silently rewrite documentation or make unreviewed changes.

The handbook must remain readable directly on GitHub even if the website or its deployment workflow is unavailable. Any publishing setup should be optional presentation infrastructure, not a requirement for using DevKit.
