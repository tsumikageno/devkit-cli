# Technical Debt Resolver

**Status:** Future capability — design direction, not implemented.

## Why it belongs in DevKit

People build software in different ways. Some write every line themselves; others learn with tutorials, templates, AI assistants, visual builders, or a mixture of tools. Any of these paths can leave a project with unfamiliar configuration, confusing paths, duplicated logic, outdated dependencies, or code that nobody is confident changing.

DevKit should help developers understand and improve the project they have, without shaming them for how it was created.

The goal is not to label AI-assisted code as bad. The goal is to make existing projects easier to understand, maintain, and safely change.

> Follow the trace. Understand what you have. Improve it one safe step at a time.

## Core promise

The Technical Debt Resolver should turn an unfamiliar project into an understandable, prioritized improvement plan.

It should help answer:

- What files and tools make this project work?
- Which configuration files control scripts, builds, tests, and paths?
- Where do important modules, routes, assets, and environment variables lead?
- Which dependencies are installed, imported, configured, or apparently unused?
- Which findings are confirmed problems, possible risks, or simply unfamiliar patterns?
- What is the smallest safe next improvement, and how can we verify it?

## Investigation workflow

### 1. Discover

Build a read-only inventory of the project before recommending changes.

Potential inputs include:

- Project manifests and lockfiles.
- Build, test, lint, and type-check scripts.
- Framework and compiler configuration.
- Path aliases and module-resolution settings.
- Source directories, entry points, and route definitions.
- Import and export relationships.
- Environment-variable names and references, without exposing secret values.
- Existing tests and verification commands.
- Git status and recent project structure changes, when available.

Respect ignore rules and avoid scanning generated output, dependency folders, caches, or unrelated personal files by default.

### 2. Trace

Follow relationships instead of guessing from filenames.

Examples:

- A configured path alias → the files that import it → the resolved target.
- A package dependency → imports and scripts that use it → configuration references.
- A build entry point → imported modules → assets and runtime configuration.
- An environment-variable reference → the code that reads it → the documented setup location.
- A route or feature entry point → the components and services it depends on.

When a relationship cannot be resolved, report that uncertainty rather than inventing a connection.

### 3. Explain

Every finding should use plain language and include:

- **What was found:** the file, setting, dependency, or relationship.
- **Why it matters:** the practical consequence, if known.
- **Evidence:** the references that led to the finding.
- **Confidence:** confirmed, likely, or needs human review.
- **Suggested next step:** an investigation or a small possible fix.

Do not treat unfamiliar code, unusual naming, or personal style preferences as technical debt by themselves.

### 4. Prioritize

Group findings by practical impact, not by how easy they are to criticize.

Suggested categories:

- **Blocker:** prevents a core workflow such as install, test, or build.
- **High risk:** likely to cause runtime failures, data loss, security exposure, or unreliable releases.
- **Maintenance:** makes future changes harder or creates avoidable duplication.
- **Cleanup:** low-risk improvements with limited immediate impact.
- **Needs context:** cannot be judged responsibly without the developer's intent.

A finding should not be marked as a defect merely because an automated tool cannot understand it.

### 5. Plan

Recommend small, reviewable tasks with clear boundaries.

Each proposed task should state:

- The problem it addresses.
- The files or areas likely to change.
- Why the change is useful.
- Potential risks or compatibility concerns.
- How to verify the result.
- Whether human context is required first.

Prefer one meaningful improvement at a time over a large automated rewrite.

### 6. Apply only with permission

The first version of this capability should be an audit and planning experience.

If future versions can edit files, they must:

- Show the proposed diff before applying it.
- Preserve existing user changes.
- Never silently delete, overwrite, or reorganize project files.
- Ask before consequential changes, including dependency removal, configuration changes, and migrations.
- Keep changes small enough to review and revert.
- Never commit, push, deploy, or merge without explicit user approval.

### 7. Verify

After an approved change, run the project's configured checks where possible.

Report clearly:

- What changed.
- Which checks ran.
- Which checks passed or failed.
- What could not be verified.
- What the developer should inspect next.

A successful build does not prove that every behavior is correct. DevKit should explain the limits of each verification step.

## Safety and privacy boundaries

- Local-first operation is the default.
- No AI provider, API key, hosted service, or GitHub authentication should be required for basic project inspection.
- Do not print or transmit secret values. Inspect variable names and references only when possible.
- Do not upload source code or project contents to an external service without explicit consent.
- Respect .gitignore and provide clear exclusions for sensitive or irrelevant paths.
- Never make destructive changes as part of an automatic scan.
- Show evidence and uncertainty; do not invent project intent.

AI may eventually help explain findings or draft a remediation plan, but it must remain optional. The core inspection and trace should work without AI.

## Possible implementation phases

These are future directions, not scheduled commitments.

1. **Project inventory:** identify project type, package manager, scripts, key configuration, and important directories.
2. **Configuration and path tracing:** explain aliases, entry points, scripts, and references across configuration files.
3. **Dependency tracing:** connect declared dependencies to imports, scripts, and configuration; flag uncertainty instead of auto-removing packages.
4. **Structural analysis:** map important source relationships and identify measurable duplication or dead references where evidence is strong.
5. **Prioritized audit report:** produce a human-readable report with evidence, confidence, severity, and suggested next steps.
6. **Guided remediation:** propose small diffs, request approval, preserve work, and run verification.

Build on existing DevKit capabilities instead of duplicating them. For example, the resolver should use the configured verification workflow to validate approved changes.

## What success looks like

A beginner opens an unfamiliar project and can gradually answer:

- What am I looking at?
- How is this part connected to the rest?
- Is this actually a problem?
- What should I fix first?
- How do I know the fix worked?

The developer should leave more capable of maintaining the project themselves. DevKit should make developers more independent, not more dependent on DevKit.

## What this is not

- Not an AI-only code rewriting agent.
- Not a one-click refactor that changes files without review.
- Not a style-policing tool.
- Not a claim that vibe-coded projects are inherently broken.
- Not a replacement for learning the language, framework, or tools involved.

The principle is simple: **help people understand the project they have, then help them improve it safely.**
