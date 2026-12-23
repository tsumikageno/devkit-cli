/**
 * Project-specific DevKit settings.
 * Copy this file to devkit.config.mjs and adjust commands for your project.
 */
export default {
  baseBranch: 'main',
  packageManager: 'auto',
  verify: {
    parallel: true,
    timeout: 120_000,
  },
  checks: [
    // { name: 'Tests', command: 'npm test' },
    // { name: 'Build', command: 'npm run build' },
  ],
  commits: {
    defaultType: 'chore',
    scopes: {
      'src/components/': 'components',
      'src/lib/': 'lib',
      'docs/': 'docs',
    },
  },
};
