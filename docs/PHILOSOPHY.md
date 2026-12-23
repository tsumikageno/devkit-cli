# DevKit Philosophy

**Built out of necessity. Designed for independence.**

DevKit is a lightweight toolkit for the everyday work around building software. It helps make repeatable tasks easier to run and safer to manage. It is not an AI coding assistant, a replacement for learning, or a service you must subscribe to.

## We don't gatekeep building

Software development can look intimidating, especially when tools and terminology change quickly. Beginners and returning developers can feel as if everyone else has moved ahead without them.

You do not need to know everything to start. You do not need to catch up with the entire industry before you build your first useful thing. Start with what you know, learn what the next step requires, and keep improving.

DevKit should explain workflows in plain language instead of scolding people for not knowing a command. Documentation should teach through practical use, not assume that every reader already understands Git, terminals, package managers, or CI.

## The principles

### Automate the repetitive work. Keep the important decisions human.

Let tools handle predictable checks and repeatable steps. Keep people in control of decisions that can affect their code, collaborators, accounts, or production systems.

### AI is optional

Core functionality must remain useful without an AI provider, API key, subscription, or rate limit. AI may become an optional helper, never a prerequisite.

### Local-first and free-tier friendly

Prefer tools that run on the developer's own machine. Do not make paid hosted services a requirement for ordinary development or verification.

### Independence through alternatives

A workflow should have a reasonable fallback. If hosted CI is unavailable, run checks locally. If an AI tool is rate-limited, continue without it. If a deployment provider is unavailable, keep developing locally and choose another route when appropriate.

A fallback is not always identical to the primary route. Explain what it bypasses and what dependencies remain.

### Safe by default

Protect uncommitted work. Show what will happen. Ask before consequential actions. Never silently overwrite work, push to the default branch, or merge a pull request automatically.

### Teach, don't trap

DevKit should help people understand the tools underneath it. Users should be able to take what they learn and continue working without DevKit.

## What DevKit is not

- It is not an AI requirement disguised as a CLI.
- It is not a course people must buy to understand development.
- It is not a reason to hide every underlying command.
- It is not a promise that every workflow can be automated safely.
- It is not tied to one hosting provider or one GitHub workflow.

**You bring the idea. We'll help you navigate the rabbit hole.**
