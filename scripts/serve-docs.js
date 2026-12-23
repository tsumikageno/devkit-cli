import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SITE_DIR = path.join(ROOT_DIR, '_site');
const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT) || 4173;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

try {
  execFileSync(process.execPath, [path.join(ROOT_DIR, 'scripts', 'build-docs.js')], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    timeout: 30_000,
  });
} catch {
  console.error('Could not build the handbook. Fix the documentation errors before serving it.');
  process.exit(1);
}

const server = http.createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end('Method not allowed');
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url || '/', `http://${HOST}:${PORT}`).pathname);
  } catch {
    res.writeHead(400);
    res.end('Invalid URL');
    return;
  }

  const relativePath = pathname.replace(/^\/+/, '') || 'index.html';
  let target = path.resolve(SITE_DIR, relativePath);
  if (target !== SITE_DIR && !target.startsWith(SITE_DIR + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const stat = await fs.stat(target);
    if (stat.isDirectory()) target = path.join(target, 'index.html');
    const content = await fs.readFile(target);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[path.extname(target).toLowerCase()] || 'application/octet-stream',
      'Content-Length': content.length,
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      res.writeHead(500);
      res.end('Could not read this page');
      return;
    }
    try {
      const notFound = await fs.readFile(path.join(SITE_DIR, '404.html'));
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : notFound);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`DevKit Handbook is ready at http://${HOST}:${PORT}`);
  console.log('Press Ctrl+C to stop the local documentation server.');
});
