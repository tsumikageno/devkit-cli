# Independence and Fallbacks

DevKit is designed to help developers keep moving when a preferred tool or service is unavailable.

Being independent does not mean avoiding every hosted service. It means understanding which parts of a workflow depend on a service, which parts run locally, and what alternatives are available.

## Prefer a working fallback

| If this is unavailable | A practical fallback |
| --- | --- |
| AI assistant or AI rate limit | Continue manually, use project documentation, or use another tool if appropriate. |
| GitHub Actions | Run the same project checks locally before pushing or opening a PR. |
| GitHub CLI (`gh`) | Use the GitHub website for supported GitHub tasks, or continue with local Git work. |
| Deployment automation through GitHub Actions | If the project is configured for Vercel and its CLI is available and authenticated, a developer may deploy with `vercel --prod` after local verification and explicit confirmation. |
| Hosting provider | Keep developing and testing locally; evaluate another host when migration is appropriate. |

These alternatives are not interchangeable in every situation. For example, `vercel --prod` can bypass a GitHub Actions deployment workflow, but it still depends on a working Vercel account, project configuration, platform availability, and applicable quotas or billing.

## Local verification

Local checks are the first line of defense. They let you run tests, linting, type checks, and builds on your own machine without consuming hosted CI minutes.

Local verification does not replace every benefit of remote CI. Hosted checks can provide a consistent environment and a shared result for collaborators. Use both when they are available and useful.

## Know what each layer does

A typical project may involve several separate layers:

- **Your local environment:** editor, terminal, runtime, package manager, Git, and project scripts.
- **Version control:** Git tracks changes and branches.
- **Collaboration:** GitHub hosts repositories, issues, and pull requests.
- **Continuous integration:** GitHub Actions or another CI service runs automated checks.
- **Deployment:** a hosting provider builds and serves the application.

If one layer fails, identify that layer before changing the rest of the workflow.

## No single-provider dependency

DevKit should support common tools without requiring one hosting provider, CI platform, or AI vendor. Optional integrations should be clearly labeled and should not make the local core unusable.

The point is resilience, not complexity for its own sake.
