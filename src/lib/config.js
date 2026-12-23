import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs/promises';

const CONFIG_NAME = 'devkit.config.mjs';

export async function loadConfig(cwd = process.cwd()) {
  const configPath = path.resolve(cwd, CONFIG_NAME);

  try {
    await fs.access(configPath);
  } catch {
    throw new Error(`No ${CONFIG_NAME} found in ${cwd}. Run 'devkit init' or copy the example config.`);
  }

  const imported = await import(`${pathToFileURL(configPath).href}?t=${Date.now()}`);
  const config = imported.default;

  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new Error(`${CONFIG_NAME} must export a default configuration object.`);
  }

  if (!Array.isArray(config.checks)) {
    throw new Error(`The 'checks' field in ${CONFIG_NAME} must be an array.`);
  }

  for (const [index, check] of config.checks.entries()) {
    if (!check || typeof check !== 'object'
      || typeof check.name !== 'string' || !check.name.trim()
      || typeof check.command !== 'string' || !check.command.trim()) {
      throw new Error(`Check #${index + 1} must include non-empty 'name' and 'command' strings.`);
    }
  }

  return {
    ...config,
    verify: {
      parallel: config.verify?.parallel !== false,
      timeout: Number.isFinite(config.verify?.timeout) && config.verify.timeout > 0
        ? config.verify.timeout
        : 120_000,
    },
  };
}
