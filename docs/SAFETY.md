# Safety and User Control

DevKit is intended to reduce repetitive work without taking important decisions away from the developer.

## Protect existing work

- Do not silently discard, reset, or overwrite user changes.
- Inspect the working tree before operations that may affect files or branches.
- Do not assume uncommitted changes are disposable.
- Explain what a command will change before asking for confirmation.

## Keep the default branch protected

Normal development should happen on a feature branch. DevKit must not push directly to the protected or default branch as part of its ordinary workflow.

A pull request is a review point, not an invitation to merge automatically. DevKit must never merge a pull request without an explicit user decision.

## Confirm consequential actions

Ask for confirmation before actions such as:

- Pushing commits to a remote repository.
- Opening or changing a pull request.
- Deploying to production.
- Running commands that can delete, overwrite, or irreversibly change data.

A confirmation should describe the action clearly. Avoid vague prompts such as “Continue?” when the user needs to understand the consequence.

## Use commands carefully

- Prefer argument-safe process execution over building shell commands from untrusted strings.
- Validate configuration and report which setting is invalid.
- Apply timeouts to long-running checks where appropriate.
- Preserve useful output from failed commands.
- Do not print secrets or environment variable values in diagnostic output.

## Make automation understandable

Automation should be inspectable and predictable. Document what a command does, what it does not do, and which external tools or accounts it requires.

If a feature is planned but not implemented, label it as planned. Never imply that a safety check or confirmation exists until it actually does.
