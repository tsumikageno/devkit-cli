import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { runVerify } from '../src/commands/verify.js';

async function withProject(config, callback) {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'devkit-verify-'));
  await fs.writeFile(path.join(cwd, 'devkit.config.mjs'), config);
  try {
    await callback(cwd);
  } finally {
    await fs.rm(cwd, { recursive: true, force: true });
  }
}

test('runs configured checks and returns success when all pass', async () => {
  await withProject(`export default { checks: [{ name: 'Node', command: '${process.execPath} -e "process.exit(0)"' }] };`, async (cwd) => {
    const result = await runVerify({ cwd, json: true });
    assert.equal(result, 0);
  });
});

test('returns failure when a check exits unsuccessfully', async () => {
  await withProject(`export default { checks: [{ name: 'Failing check', command: '${process.execPath} -e "process.exit(2)"' }] };`, async (cwd) => {
    const result = await runVerify({ cwd, json: true });
    assert.equal(result, 1);
  });
});

test('rejects malformed check configuration', async () => {
  await withProject('export default { checks: [{ name: "Missing command" }] };', async (cwd) => {
    await assert.rejects(runVerify({ cwd, json: true }), /command/);
  });
});
