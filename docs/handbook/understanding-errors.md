# Understanding Errors

A failed check does not mean you are bad at development. It means a tool found something it could not complete or something it believes needs attention.

The useful next step is to understand what failed before changing code.

## 1. What happened?

Start with the name of the failed check:

- **Tests** usually means a test command ran and one or more tests reported a failure.
- **Lint** usually means a code-style or static-analysis rule was not satisfied.
- **Type check** usually means the type checker found a value or operation that does not match the expected types.
- **Build** usually means the project could not be compiled or bundled into its production output.

These are common examples, not universal definitions. The command output is the source of truth for your project.

## 2. Find the first useful error

Look for the earliest meaningful error message, not just the final summary.

Useful clues include:

- A file path and line number.
- The name of a failed test.
- A missing package or command.
- A configuration file that could not be read.
- A network, permission, or environment error.

Warnings are not always failures. Some tools print warnings and still exit successfully. Check the final status reported by the command as well as the message itself.

## 3. Ask why it happened

Common causes include:

- A recent code change introduced a bug.
- A dependency is missing or installed at the wrong version.
- A script name in the configuration does not exist.
- The local environment differs from the environment where the project usually runs.
- A required environment variable or external service is unavailable.
- The tool's configuration is incorrect.

Do not assume every failure requires changing application code. Sometimes the command, environment, or configuration is the problem.

## 4. Investigate before fixing

A steady process:

1. Read the full error message.
2. Identify the command that produced it.
3. Open the referenced file or configuration.
4. Check what changed recently.
5. Re-run the smallest relevant check after making a focused fix.

Avoid changing several unrelated things at once. Small changes make it easier to understand whether the fix worked.

## 5. Verify the fix

Run the failed check again. If it passes, run the broader verification workflow before treating the work as ready.

A passing local check is useful evidence, but it does not guarantee that every environment or integration will behave identically.

## 6. Prevent repeat problems

- Keep project setup instructions current.
- Use consistent project scripts.
- Record required environment variables without committing secret values.
- Keep dependencies and runtimes within supported versions.
- Add a test when a bug can be reproduced reliably.

## Remember

You are not expected to know every error by sight. Developers look things up, read documentation, ask for help, and learn from failures. The skill is not memorizing every solution; it is learning how to investigate the next problem.
