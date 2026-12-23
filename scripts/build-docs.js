import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DOCS_DIR = path.join(ROOT_DIR, 'docs');
const OUT_DIR = path.join(ROOT_DIR, '_site');
const REPO_URL = 'https://github.com/tsumikageno/devkit-cli';
const REPO_BLOB_BASE = `${REPO_URL}/blob/main`;
const REPO_EDIT_BASE = `${REPO_URL}/edit/main`;
const CHECK_ONLY = process.argv.includes('--check');

const PAGE_META = {
  'README.md': {
    group: 'Start Here',
    navTitle: 'Overview',
    order: 0,
    output: 'index.html',
    summary: 'Your starting point for the DevKit handbook and everyday development workflows.',
  },
  'GETTING-STARTED.md': {
    group: 'Start Here',
    navTitle: 'Getting Started',
    order: 1,
    output: 'getting-started.html',
    summary: 'Initialize a project, preview configuration, and run local verification step by step.',
  },
  'PHILOSOPHY.md': {
    group: 'Start Here',
    navTitle: 'Philosophy',
    order: 2,
    output: 'philosophy.html',
    summary: 'Why AI stays optional, workflows stay local-first, and people keep the decisions.',
  },
  'INDEPENDENCE.md': {
    group: 'Start Here',
    navTitle: 'Independence & Fallbacks',
    order: 3,
    output: 'independence.html',
    summary: 'Practical local fallbacks when hosted CI, AI tools, or external services are unavailable.',
  },
  'SAFETY.md': {
    group: 'Start Here',
    navTitle: 'Safety & Control',
    order: 4,
    output: 'safety.html',
    summary: 'Protecting uncommitted work, default branches, and explicit confirmation boundaries.',
  },
  'handbook/understanding-errors.md': {
    group: 'Handbook',
    navTitle: 'Understanding Errors',
    order: 10,
    output: 'handbook/understanding-errors.html',
    summary: 'A calm, repeatable method for reading failure output and verifying focused fixes.',
  },
  'ROADMAP.md': {
    group: 'Project & Design',
    navTitle: 'Roadmap',
    order: 20,
    output: 'roadmap.html',
    summary: 'Completed foundations, planned handbook topics, and documentation automation goals.',
  },
  'TECHNICAL-DEBT-RESOLVER.md': {
    group: 'Project & Design',
    navTitle: 'Technical Debt Resolver',
    order: 21,
    output: 'technical-debt-resolver.html',
    summary: 'Design direction for evidence-based project inspection and safe, reviewable fixes.',
  },
};

const GROUP_ORDER = ['Start Here', 'Handbook', 'Project & Design'];

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/[`*_~[\]()]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-') || 'section';
}

function stripInlineMarkdown(text) {
  return String(text)
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .trim();
}

function titleFromPath(relDocPath) {
  const stem = path.basename(relDocPath, '.md');
  if (stem.toLowerCase() === 'readme') return 'Overview';
  return stem
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

function outputPathForDoc(relDocPath) {
  const normalized = relDocPath.replaceAll('\\', '/');
  if (PAGE_META[normalized]?.output) return PAGE_META[normalized].output;
  const parsed = path.posix.parse(normalized);
  const name = parsed.name.toLowerCase() === 'readme' ? 'index' : parsed.name.toLowerCase();
  return parsed.dir ? `${parsed.dir.toLowerCase()}/${name}.html` : `${name}.html`;
}

function relativeHref(fromOutput, toOutput) {
  const fromDir = path.posix.dirname(fromOutput);
  const rel = path.posix.relative(fromDir === '.' ? '' : fromDir, toOutput);
  return rel || path.posix.basename(toOutput);
}

function isSafeUrl(url) {
  const trimmed = String(url).trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#') || trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
    return true;
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    try {
      const protocol = new URL(trimmed).protocol;
      return protocol === 'http:' || protocol === 'https:' || protocol === 'mailto:';
    } catch {
      return false;
    }
  }
  return true;
}

async function fileExists(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile();
  } catch {
    return false;
  }
}

async function discoverMarkdownFiles(dir = DOCS_DIR, base = '') {
  const results = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      results.push(...await discoverMarkdownFiles(full, rel));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      results.push(rel);
    }
  }
  return results;
}

function extractTitle(markdown, fallback) {
  const match = markdown.match(/^#\s+(.+)$/m);
  return match ? stripInlineMarkdown(match[1]) : fallback;
}

function extractExcerpt(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let inFence = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence || !trimmed) continue;
    if (trimmed.startsWith('#') || trimmed.startsWith('|') || trimmed.startsWith('>') || /^[-*+]\s/.test(trimmed) || /^\d+\.\s/.test(trimmed) || /^-{3,}$/.test(trimmed)) {
      continue;
    }
    const clean = stripInlineMarkdown(trimmed);
    if (clean.length > 24) return clean.length > 160 ? `${clean.slice(0, 157).trimEnd()}...` : clean;
  }
  return '';
}

function estimateReadMinutes(markdown) {
  const words = stripInlineMarkdown(markdown.replace(/```[\s\S]*?```/g, ' '))
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

function resolveDocLink(href, sourceDoc, docOutputMap, errors) {
  const raw = href.trim();
  if (!raw || raw.startsWith('#') || /^https?:\/\//i.test(raw) || /^mailto:/i.test(raw)) {
    return { href: raw, external: /^https?:\/\//i.test(raw) };
  }

  const hashIndex = raw.indexOf('#');
  const pathPart = hashIndex >= 0 ? raw.slice(0, hashIndex) : raw;
  const hashPart = hashIndex >= 0 ? raw.slice(hashIndex) : '';

  if (!pathPart) {
    return { href: hashPart || '#', external: false };
  }

  const sourceFull = path.join(DOCS_DIR, sourceDoc);
  const targetFull = path.resolve(path.dirname(sourceFull), pathPart);
  const relToDocs = path.relative(DOCS_DIR, targetFull).replaceAll('\\', '/');
  const relToRoot = path.relative(ROOT_DIR, targetFull).replaceAll('\\', '/');

  if (!relToDocs.startsWith('..') && docOutputMap.has(relToDocs)) {
    const fromOutput = docOutputMap.get(sourceDoc);
    const toOutput = docOutputMap.get(relToDocs);
    return { href: `${relativeHref(fromOutput, toOutput)}${hashPart}`, external: false };
  }

  if (relToRoot.startsWith('..')) {
    errors.push(`${sourceDoc}: link "${raw}" escapes the repository root.`);
    return { href: '#', external: false };
  }

  return {
    checkFsPath: targetFull,
    relToRoot,
    raw,
    sourceDoc,
    hashPart,
    external: true,
    href: `${REPO_BLOB_BASE}/${relToRoot.split('/').map(encodeURIComponent).join('/')}${hashPart}`,
  };
}

function createMarkdownRenderer({ sourceDoc, docOutputMap, errors, pendingFsChecks }) {
  const headings = [];
  const usedSlugs = new Map();

  function uniqueSlug(rawText) {
    const base = slugify(stripInlineMarkdown(rawText));
    const count = usedSlugs.get(base) || 0;
    usedSlugs.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  }

  function renderInline(text) {
    const tokens = [];
    const stash = (html) => {
      const id = tokens.length;
      tokens.push(html);
      return `\u0000${id}\u0000`;
    };

    // 1. Inline code spans first so inner chars aren't parsed
    let out = String(text).replace(/`([^`]+)`/g, (_, code) => stash(`<code>${escapeHtml(code)}</code>`));

    // 2. Escape remaining HTML characters
    out = escapeHtml(out);

    // 3. Images ![alt](url)
    out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, alt, url, title) => {
      if (!isSafeUrl(url)) return escapeHtml(alt);
      const decodedUrl = url.replaceAll('&amp;', '&');
      const titleAttr = title ? ` title="${title}"` : '';
      return stash(`<img src="${escapeHtml(decodedUrl)}" alt="${alt}"${titleAttr} loading="lazy" />`);
    });

    // 4. Links [label](url)
    out = out.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, label, url, title) => {
      const decodedUrl = url.replaceAll('&amp;', '&');
      if (!isSafeUrl(decodedUrl)) return label;
      const resolved = resolveDocLink(decodedUrl, sourceDoc, docOutputMap, errors);
      if (resolved.checkFsPath) pendingFsChecks.push(resolved);
      const titleAttr = title ? ` title="${title}"` : '';
      const extAttrs = resolved.external ? ' target="_blank" rel="noopener noreferrer"' : '';
      return stash(`<a href="${escapeHtml(resolved.href)}"${titleAttr}${extAttrs}>${label}</a>`);
    });

    // 5. Bold, italic, strikethrough
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    out = out.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    out = out.replace(/(^|\s)_([^_\n]+)_(?=\s|[.,;:!?)]|$)/g, '$1<em>$2</em>');

    // 6. Restore stashed HTML tokens (may contain nested formatted links like [**text**](url))
    return out.replace(/\u0000(\d+)\u0000/g, (_, idx) => tokens[Number(idx)]);
  }

  function splitTableRow(row) {
    let trimmed = row.trim();
    if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
    if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
    const cells = [];
    let current = '';
    for (let i = 0; i < trimmed.length; i += 1) {
      if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
        current += '|';
        i += 1;
      } else if (trimmed[i] === '|') {
        cells.push(current.trim());
        current = '';
      } else {
        current += trimmed[i];
      }
    }
    cells.push(current.trim());
    return cells;
  }

  function isTableSeparator(line) {
    const cells = splitTableRow(line);
    return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
  }

  function parseTableAlign(line) {
    return splitTableRow(line).map((cell) => {
      if (cell.startsWith(':') && cell.endsWith(':')) return 'center';
      if (cell.endsWith(':')) return 'right';
      return 'left';
    });
  }

  function renderCodeBlock(rawLines, langRaw) {
    const lang = (langRaw || '').trim().toLowerCase().replace(/[^a-z0-9+#-]/g, '');
    const codeText = rawLines.join('\n');
    const langLabel = lang ? `<span class="code-lang">${escapeHtml(lang)}</span>` : '<span class="code-lang">text</span>';
    return `<div class="code-block">
  <div class="code-toolbar">${langLabel}<button type="button" class="copy-btn" data-copy-code>Copy</button></div>
  <pre><code${lang ? ` class="language-${escapeHtml(lang)}"` : ''}>${escapeHtml(codeText)}</code></pre>
</div>`;
  }

  function renderBlocks(markdown) {
    const lines = markdown.replace(/\r\n/g, '\n').split('\n');
    const html = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i += 1;
        continue;
      }

      // Fenced code block
      const fenceMatch = line.match(/^```(.*)$/);
      if (fenceMatch) {
        const lang = fenceMatch[1];
        const codeLines = [];
        i += 1;
        while (i < lines.length && !/^```\s*$/.test(lines[i])) {
          codeLines.push(lines[i]);
          i += 1;
        }
        i += 1; // consume closing fence
        html.push(renderCodeBlock(codeLines, lang));
        continue;
      }

      // ATX Heading
      const headingMatch = trimmed.match(/^(#{1,6})\s+(.+?)\s*#*$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const rawText = headingMatch[2];
        const id = uniqueSlug(rawText);
        const plain = stripInlineMarkdown(rawText);
        if (level === 2 || level === 3) {
          headings.push({ level, text: plain, id });
        }
        const anchor = level >= 2
          ? ` <a class="heading-anchor" href="#${id}" aria-label="Link to ${escapeHtml(plain)}">#</a>`
          : '';
        html.push(`<h${level} id="${id}">${renderInline(rawText)}${anchor}</h${level}>`);
        i += 1;
        continue;
      }

      // Horizontal rule
      if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
        html.push('<hr />');
        i += 1;
        continue;
      }

      // Blockquote
      if (trimmed.startsWith('>')) {
        const quoteLines = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i += 1;
        }
        html.push(`<blockquote>${renderBlocks(quoteLines.join('\n'))}</blockquote>`);
        continue;
      }

      // GFM Table
      if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1].trim())) {
        const headers = splitTableRow(trimmed);
        const aligns = parseTableAlign(lines[i + 1].trim());
        i += 2;
        const bodyRows = [];
        while (i < lines.length && lines[i].trim() && lines[i].trim().includes('|')) {
          bodyRows.push(splitTableRow(lines[i].trim()));
          i += 1;
        }
        const thead = `<thead><tr>${headers.map((cell, idx) => `<th style="text-align:${aligns[idx] || 'left'}">${renderInline(cell)}</th>`).join('')}</tr></thead>`;
        const tbody = `<tbody>${bodyRows.map((row) => `<tr>${headers.map((_, idx) => `<td style="text-align:${aligns[idx] || 'left'}">${renderInline(row[idx] || '')}</td>`).join('')}</tr>`).join('')}</tbody>`;
        html.push(`<div class="table-wrap"><table>${thead}${tbody}</table></div>`);
        continue;
      }

      // Lists (unordered & ordered, including indented fenced code blocks inside items)
      const listMatch = line.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
      if (listMatch) {
        const ordered = /^\d+\.$/.test(listMatch[2]);
        const tag = ordered ? 'ol' : 'ul';
        const items = [];
        let hasTaskItems = false;

        while (i < lines.length) {
          const itemLine = lines[i];
          const match = itemLine.match(/^([-*+]|\d+\.)\s+(.*)$/);
          if (!match) break;
          const isOrderedItem = /^\d+\.$/.test(match[1]);
          if (isOrderedItem !== ordered) break;

          let itemText = match[2];
          const extraBlocks = [];
          i += 1;

          // Collect indented continuation lines (including fenced code blocks)
          while (i < lines.length) {
            const next = lines[i];
            if (!next.trim()) {
              // Peek ahead to see if another indented block continues this list item
              let peek = i + 1;
              while (peek < lines.length && !lines[peek].trim()) peek += 1;
              if (peek < lines.length && /^\s{2,}/.test(lines[peek])) {
                i = peek;
                continue;
              }
              break;
            }
            if (/^\s{2,}```/.test(next)) {
              const indentMatch = next.match(/^(\s+)```(.*)$/);
              const indentLen = indentMatch[1].length;
              const lang = indentMatch[2];
              const codeLines = [];
              i += 1;
              while (i < lines.length && !new RegExp(`^\\s{0,${indentLen}}\`\`\`\\s*$`).test(lines[i])) {
                codeLines.push(lines[i].slice(Math.min(indentLen, lines[i].search(/\S|$/))));
                i += 1;
              }
              if (i < lines.length) i += 1;
              extraBlocks.push(renderCodeBlock(codeLines, lang));
              continue;
            }
            if (/^\s{2,}/.test(next)) {
              itemText += ` ${next.trim()}`;
              i += 1;
              continue;
            }
            break;
          }

          const taskMatch = itemText.match(/^\[([ xX])\]\s+(.*)$/);
          if (taskMatch) {
            hasTaskItems = true;
            const checked = taskMatch[1].toLowerCase() === 'x';
            const checkbox = `<span class="task-box${checked ? ' is-checked' : ''}" aria-hidden="true">${checked ? '&#10003;' : ''}</span>`;
            const statusSr = `<span class="sr-only">${checked ? 'Completed: ' : 'Planned: '}</span>`;
            items.push(`<li class="task-item">${checkbox}${statusSr}<span>${renderInline(taskMatch[2])}</span>${extraBlocks.join('')}</li>`);
          } else {
            items.push(`<li>${renderInline(itemText)}${extraBlocks.join('')}</li>`);
          }
        }

        html.push(`<${tag}${hasTaskItems ? ' class="task-list"' : ''}>${items.join('')}</${tag}>`);
        continue;
      }

      // Paragraph
      const paraLines = [];
      while (i < lines.length) {
        const cur = lines[i];
        const curTrim = cur.trim();
        if (!curTrim) break;
        if (/^```/.test(curTrim)) break;
        if (/^#{1,6}\s+/.test(curTrim)) break;
        if (curTrim.startsWith('>')) break;
        if (/^([-*+]|\d+\.)\s+/.test(curTrim)) break;
        if (/^(?:---+|\*\*\*+|___+)$/.test(curTrim)) break;
        if (curTrim.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1].trim())) break;
        paraLines.push(curTrim);
        i += 1;
      }
      html.push(`<p>${renderInline(paraLines.join(' '))}</p>`);
    }

    return html.join('\n');
  }

  return {
    render(markdown) {
      const bodyHtml = renderBlocks(markdown);
      return { bodyHtml, headings };
    },
  };
}

function renderStylesheet() {
  return `@import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600&family=IBM+Plex+Mono:wght@400;500&family=Public+Sans:wght@400;500;600&display=swap');

:root {
  --bg: #FAF8F4;
  --surface: #F2EEE6;
  --surface-elevated: #FFFFFF;
  --border: #DFD8CB;
  --border-strong: #C9BFAE;
  --ink: #1C1917;
  --ink-muted: #57534E;
  --ink-subtle: #6F6A63;
  --accent: #14532D;
  --accent-hover: #0F3F22;
  --accent-soft: rgba(20, 83, 45, 0.08);
  --code-bg: #F3EFE7;
  --header-bg: rgba(250, 248, 244, 0.92);
  --font-display: 'Fraunces', Georgia, 'Times New Roman', serif;
  --font-sans: 'Public Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  --font-mono: 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  --radius: 6px;
}

html.dark {
  --bg: #141311;
  --surface: #1C1A17;
  --surface-elevated: #221F1B;
  --border: #2E2A24;
  --border-strong: #413B33;
  --ink: #F2EFE9;
  --ink-muted: #B8B1A6;
  --ink-subtle: #9A9388;
  --accent: #74C69D;
  --accent-hover: #95D5B2;
  --accent-soft: rgba(116, 198, 157, 0.11);
  --code-bg: #1C1A17;
  --header-bg: rgba(20, 19, 17, 0.92);
}

*, *::before, *::after {
  box-sizing: border-box;
}

html {
  scroll-behavior: smooth;
  font-size: 16px;
}

body {
  margin: 0;
  font-family: var(--font-sans);
  background: var(--bg);
  color: var(--ink);
  line-height: 1.7;
  -webkit-font-smoothing: antialiased;
}

html.dark body {
  letter-spacing: 0.006em;
}

a {
  color: var(--accent);
  text-decoration: underline;
  text-decoration-color: var(--border-strong);
  text-underline-offset: 3px;
  transition: color 160ms cubic-bezier(0.16, 1, 0.3, 1), text-decoration-color 160ms cubic-bezier(0.16, 1, 0.3, 1);
}

a:hover {
  color: var(--accent-hover);
  text-decoration-color: currentColor;
}

:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  border-radius: 3px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.skip-link {
  position: fixed;
  top: -100px;
  left: 1rem;
  z-index: 100;
  background: var(--ink);
  color: var(--bg);
  padding: 0.6rem 1rem;
  border-radius: var(--radius);
  text-decoration: none;
  font-size: 0.875rem;
}

.skip-link:focus {
  top: 0.75rem;
}

/* Reading progress hairline */
.progress-track {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 2px;
  z-index: 60;
  pointer-events: none;
  background: transparent;
}

.progress-bar {
  height: 100%;
  width: 100%;
  transform: scaleX(0);
  transform-origin: left center;
  background: var(--accent);
  transition: transform 80ms linear;
}

/* Top Bar Contract: exactly 3 zones separated by gap-8 */
.site-header {
  position: sticky;
  top: 0;
  z-index: 50;
  background: var(--header-bg);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--border);
}

.header-inner {
  max-width: 1400px;
  margin: 0 auto;
  padding: 0 1.5rem;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 2rem;
}

.brand-link {
  font-family: var(--font-display);
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--ink);
  text-decoration: none;
  white-space: nowrap;
  flex-shrink: 0;
  letter-spacing: -0.01em;
}

.brand-link:hover {
  color: var(--accent);
}

.top-nav {
  display: flex;
  align-items: center;
  gap: 1.75rem;
}

.top-nav a {
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--ink-muted);
  text-decoration: none;
  white-space: nowrap;
  flex-shrink: 0;
  padding: 0.25rem 0;
  border-bottom: 1.5px solid transparent;
}

.top-nav a:hover,
.top-nav a[aria-current="page"] {
  color: var(--ink);
  border-bottom-color: var(--accent);
}

.header-cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.5rem 1rem;
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--bg);
  background: var(--ink);
  border-radius: var(--radius);
  text-decoration: none;
  white-space: nowrap;
  flex-shrink: 0;
  min-height: 40px;
  transition: opacity 150ms cubic-bezier(0.16, 1, 0.3, 1);
}

.header-cta:hover {
  color: var(--bg);
  opacity: 0.88;
}

/* Workspace utility strip (search + mobile nav toggle + theme switcher) */
.utility-bar {
  border-bottom: 1px solid var(--border);
  background: var(--bg);
}

.utility-inner {
  max-width: 1400px;
  margin: 0 auto;
  padding: 0.65rem 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.utility-left {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: 1;
  min-width: 0;
}

.menu-toggle {
  display: none;
  font: inherit;
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 0.45rem 0.85rem;
  min-height: 40px;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}

.search-wrap {
  position: relative;
  width: 100%;
  max-width: 380px;
}

.search-input {
  width: 100%;
  font: inherit;
  font-size: 0.875rem;
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 0.45rem 2.2rem 0.45rem 0.8rem;
  min-height: 40px;
}

.search-input::placeholder {
  color: var(--ink-subtle);
}

.search-kbd {
  position: absolute;
  right: 0.6rem;
  top: 50%;
  transform: translateY(-50%);
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--ink-subtle);
  pointer-events: none;
}

.search-results {
  position: absolute;
  top: calc(100% + 0.4rem);
  left: 0;
  right: 0;
  background: var(--surface-elevated);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius);
  z-index: 40;
  max-height: 360px;
  overflow-y: auto;
  display: none;
}

.search-results.is-open {
  display: block;
}

.search-result-item {
  display: block;
  padding: 0.7rem 0.9rem;
  text-decoration: none;
  border-bottom: 1px solid var(--border);
  color: var(--ink);
}

.search-result-item:last-child {
  border-bottom: 0;
}

.search-result-item:hover {
  background: var(--accent-soft);
}

.search-result-title {
  display: block;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--ink);
}

.search-result-meta {
  display: block;
  font-size: 0.75rem;
  color: var(--ink-subtle);
  margin-top: 0.1rem;
}

.search-result-snippet {
  display: block;
  font-size: 0.8rem;
  color: var(--ink-muted);
  margin-top: 0.25rem;
  line-height: 1.45;
}

.search-empty {
  padding: 0.9rem;
  font-size: 0.85rem;
  color: var(--ink-muted);
}

.theme-toggle {
  font: inherit;
  font-size: 0.82rem;
  font-weight: 500;
  color: var(--ink-muted);
  background: transparent;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 0.4rem 0.85rem;
  min-height: 40px;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: color 150ms cubic-bezier(0.16, 1, 0.3, 1), border-color 150ms cubic-bezier(0.16, 1, 0.3, 1);
}

.theme-toggle:hover {
  color: var(--ink);
  border-color: var(--border-strong);
}

/* Main 3-column reading grid */
.layout {
  max-width: 1400px;
  margin: 0 auto;
  padding: 0 1.5rem;
  display: grid;
  grid-template-columns: 248px minmax(0, 1fr) 220px;
  gap: 3rem;
  align-items: start;
}

/* Left sidebar */
.sidebar {
  position: sticky;
  top: 76px;
  padding: 2rem 0 3rem;
  max-height: calc(100vh - 76px);
  overflow-y: auto;
}

.sidebar-group {
  margin-bottom: 1.75rem;
}

.sidebar-group-title {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--ink-subtle);
  margin: 0 0 0.6rem;
  letter-spacing: 0.02em;
}

.sidebar-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.sidebar-list li {
  margin: 0.1rem 0;
}

.sidebar-link {
  display: block;
  padding: 0.38rem 0.6rem;
  margin-left: -0.6rem;
  border-radius: 4px;
  font-size: 0.9rem;
  color: var(--ink-muted);
  text-decoration: none;
  line-height: 1.4;
}

.sidebar-link:hover {
  color: var(--ink);
  background: var(--surface);
}

.sidebar-link[aria-current="page"] {
  color: var(--accent);
  font-weight: 600;
  background: var(--accent-soft);
}

/* Center reading column */
.article-wrap {
  padding: 2.5rem 0 4.5rem;
  min-width: 0;
}

.doc-meta-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.82rem;
  color: var(--ink-subtle);
  margin-bottom: 1rem;
}

.doc-meta-row .sep {
  color: var(--border-strong);
}

.prose {
  max-width: 68ch;
  font-size: 0.98rem;
}

.prose h1 {
  font-family: var(--font-display);
  font-size: clamp(2rem, 3.6vw, 2.85rem);
  font-weight: 600;
  line-height: 1.15;
  letter-spacing: -0.02em;
  margin: 0 0 1.25rem;
  color: var(--ink);
  text-wrap: balance;
}

.prose h2 {
  font-family: var(--font-display);
  font-size: clamp(1.35rem, 2.2vw, 1.65rem);
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: -0.015em;
  margin: 2.6rem 0 0.85rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--border);
  color: var(--ink);
  scroll-margin-top: 84px;}

.prose h3 {
  font-family: var(--font-sans);
  font-size: 1.08rem;
  font-weight: 600;
  line-height: 1.35;
  margin: 1.8rem 0 0.55rem;
  color: var(--ink);
  scroll-margin-top: 84px;
}

.prose h4 {
  font-size: 0.98rem;
  font-weight: 600;
  margin: 1.4rem 0 0.4rem;
}

.heading-anchor {
  opacity: 0;
  text-decoration: none;
  color: var(--ink-subtle);
  font-family: var(--font-mono);
  font-weight: 400;
  font-size: 0.82em;
  margin-left: 0.35rem;
  transition: opacity 150ms cubic-bezier(0.16, 1, 0.3, 1);
}

.prose h2:hover .heading-anchor,
.prose h3:hover .heading-anchor,
.heading-anchor:focus-visible {
  opacity: 1;
}

.prose p {
  margin: 0 0 1.15rem;
}

.prose ul,
.prose ol {
  margin: 0 0 1.35rem;
  padding-left: 1.4rem;
}

.prose li {
  margin: 0.35rem 0;
}

.prose li > .code-block {
  margin: 0.85rem 0;
}

.prose ul.task-list {
  list-style: none;
  padding-left: 0.25rem;
}

.task-item {
  display: flex;
  align-items: flex-start;
  gap: 0.65rem;
}

.task-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1rem;
  height: 1rem;
  margin-top: 0.36rem;
  border: 1px solid var(--border-strong);
  border-radius: 3px;
  font-size: 0.68rem;
  flex-shrink: 0;
  color: var(--accent);
  background: var(--surface);
}

.task-box.is-checked {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.prose blockquote {
  margin: 1.75rem 0;
  padding: 1.15rem 1.4rem;
  border-top: 1px solid var(--border-strong);
  border-bottom: 1px solid var(--border-strong);
  font-family: var(--font-display);
  font-size: 1.15rem;
  font-style: italic;
  line-height: 1.5;
  color: var(--ink);
}

.prose blockquote p:last-child {
  margin-bottom: 0;
}

.prose hr {
  border: 0;
  border-top: 1px solid var(--border);
  margin: 2.2rem 0;
}

.prose code {
  font-family: var(--font-mono);
  font-size: 0.87em;
  background: var(--code-bg);
  padding: 0.12em 0.38em;
  border-radius: 4px;
  border: 1px solid var(--border);
}

.code-block {
  margin: 1.4rem 0;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--code-bg);
  overflow: hidden;
}

.code-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.45rem 0.9rem;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}

.code-lang {
  font-family: var(--font-mono);
  font-size: 0.75rem;
  color: var(--ink-subtle);
}

.copy-btn {
  font: inherit;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--ink-muted);
  background: transparent;
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 0.2rem 0.55rem;
  cursor: pointer;
  min-height: 28px;
}

.copy-btn:hover {
  color: var(--ink);
  border-color: var(--border-strong);
}

.code-block pre {
  margin: 0;
  padding: 1rem 1.1rem;
  overflow-x: auto;
  font-family: var(--font-mono);
  font-size: 0.86rem;
  line-height: 1.6;
}

.code-block code {
  background: transparent;
  border: 0;
  padding: 0;
  font-size: inherit;
}

.table-wrap {
  margin: 1.5rem 0;
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius);
}

.prose table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
}

.prose th,
.prose td {
  padding: 0.7rem 0.9rem;
  border-bottom: 1px solid var(--border);
  vertical-align: top;
  line-height: 1.5;
}

.prose tr:last-child td {
  border-bottom: 0;
}

.prose th {
  font-weight: 600;
  font-size: 0.82rem;
  color: var(--ink-muted);
  background: var(--surface);
}

/* Home handbook directory */
.home-hero {
  padding-bottom: 2rem;
  margin-bottom: 2rem;
  border-bottom: 1px solid var(--border);
}

.home-kicker {
  font-size: 0.82rem;
  color: var(--ink-subtle);
  margin: 0 0 0.75rem;
}

.home-title {
  font-family: var(--font-display);
  font-size: clamp(2.25rem, 4.2vw, 3.25rem);
  font-weight: 600;
  line-height: 1.1;
  letter-spacing: -0.025em;
  margin: 0 0 1rem;
  text-wrap: balance;
}

.home-lead {
  font-size: 1.08rem;
  color: var(--ink-muted);
  max-width: 58ch;
  margin: 0 0 1.5rem;
  line-height: 1.65;
}

.home-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: center;
}

.btn-primary {
  display: inline-flex;
  align-items: center;
  padding: 0.6rem 1.2rem;
  border-radius: var(--radius);
  background: var(--accent);
  color: #FAF8F4;
  text-decoration: none;
  font-size: 0.9rem;
  font-weight: 500;
  min-height: 42px;
  white-space: nowrap;
}

html.dark .btn-primary {
  color: #141311;
}

.btn-primary:hover {
  background: var(--accent-hover);
  color: #FAF8F4;
}

html.dark .btn-primary:hover {
  color: #141311;
}

.btn-secondary {
  display: inline-flex;
  align-items: center;
  padding: 0.6rem 1.2rem;
  border-radius: var(--radius);
  background: transparent;
  color: var(--ink);
  border: 1px solid var(--border-strong);
  text-decoration: none;
  font-size: 0.9rem;
  font-weight: 500;
  min-height: 42px;
  white-space: nowrap;
}

.btn-secondary:hover {
  background: var(--surface);
  color: var(--ink);
}

.quickstart-strip {
  margin: 1.75rem 0 2.5rem;
}

.directory-section {
  margin-top: 2.5rem;
}

.directory-heading {
  font-family: var(--font-display);
  font-size: 1.35rem;
  font-weight: 600;
  margin: 0 0 1rem;
  color: var(--ink);
}

.directory-list {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--border);
}

.directory-item {
  border-bottom: 1px solid var(--border);
}

.directory-link {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 1.1rem 0.25rem;
  text-decoration: none;
  color: var(--ink);
  transition: background 150ms cubic-bezier(0.16, 1, 0.3, 1);
}

.directory-link:hover {
  color: var(--ink);
}

.directory-link:hover .directory-title {
  color: var(--accent);
}

.directory-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
}

.directory-title {
  font-size: 1.02rem;
  font-weight: 600;
  color: var(--ink);
}

.directory-meta {
  font-size: 0.8rem;
  color: var(--ink-subtle);
  white-space: nowrap;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.directory-desc {
  font-size: 0.9rem;
  color: var(--ink-muted);
  margin: 0;
  line-height: 1.5;
}

/* Right TOC rail */
.toc-rail {
  position: sticky;
  top: 76px;
  padding: 2.5rem 0 3rem;
}

.toc-title {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--ink-subtle);
  margin: 0 0 0.75rem;
}

.toc-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.toc-list li {
  margin: 0.3rem 0;
}

.toc-link {
  display: block;
  font-size: 0.82rem;
  line-height: 1.4;
  color: var(--ink-subtle);
  text-decoration: none;
  padding: 0.15rem 0;
}

.toc-link.depth-3 {
  padding-left: 0.9rem;
}

.toc-link:hover,
.toc-link.is-active {
  color: var(--accent);
}

/* Article footer & pager */
.article-footer {
  margin-top: 3.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--border);
  max-width: 68ch;
}

.edit-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.82rem;
  color: var(--ink-subtle);
  margin-bottom: 1.75rem;
}

.pager {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
}

.pager-link {
  display: block;
  padding: 0.95rem 1.1rem;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  text-decoration: none;
  color: var(--ink);
  transition: border-color 150ms cubic-bezier(0.16, 1, 0.3, 1), background 150ms cubic-bezier(0.16, 1, 0.3, 1);
}

.pager-link:hover {
  border-color: var(--border-strong);
  background: var(--surface);
  color: var(--ink);
}

.pager-link.next {
  text-align: right;
  grid-column: 2;
}

.pager-label {
  display: block;
  font-size: 0.76rem;
  color: var(--ink-subtle);
  margin-bottom: 0.2rem;
}

.pager-title {
  display: block;
  font-weight: 600;
  font-size: 0.94rem;
}

.site-footer {
  border-top: 1px solid var(--border);
  padding: 1.75rem 1.5rem;
  margin-top: 2rem;
}

.not-found-main {
  max-width: 680px;
  margin: 4rem auto;
  padding: 0 1.5rem;
}

.footer-inner {
  max-width: 1400px;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  font-size: 0.84rem;
  color: var(--ink-subtle);
}

.footer-links {
  display: flex;
  flex-wrap: wrap;
  gap: 1.25rem;
}

.footer-links a {
  color: var(--ink-muted);
  text-decoration: none;
}

.footer-links a:hover {
  color: var(--ink);
  text-decoration: underline;
}

/* Responsive */
@media (max-width: 1120px) {
  .layout {
    grid-template-columns: 220px minmax(0, 1fr);
    gap: 2.25rem;
  }
  .toc-rail {
    display: none;
  }
}

@media (max-width: 820px) {
  .header-inner {
    height: 56px;
    gap: 1rem;
    padding: 0 1rem;
  }
  .top-nav {
    display: none;
  }
  .utility-inner {
    padding: 0.55rem 1rem;
  }
  .menu-toggle {
    display: inline-flex;
    align-items: center;
  }
  .search-kbd {
    display: none;
  }
  .layout {
    grid-template-columns: 1fr;
    gap: 0;
    padding: 0 1rem;
  }
  .sidebar {
    position: static;
    max-height: none;
    padding: 1.25rem 0 0.75rem;
    border-bottom: 1px solid var(--border);
    display: none;
  }
  .sidebar.is-open {
    display: block;
  }
  .article-wrap {
    padding: 1.75rem 0 3.5rem;
  }
  .pager {
    grid-template-columns: 1fr;
  }
  .pager-link.next {
    grid-column: 1;
    text-align: left;
  }
}

@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
  }
  *, *::before, *::after {
    transition-duration: 0.01ms !important;
  }
}

@media print {
  .site-header, .utility-bar, .sidebar, .toc-rail, .progress-track, .copy-btn, .pager {
    display: none !important;
  }
  .layout {
    display: block;
  }
  .prose {
    max-width: none;
  }
}
`;
}

function renderClientScript() {
  return `(() => {
  const root = document.documentElement;
  const themeBtn = document.getElementById('theme-toggle');
  const menuBtn = document.getElementById('menu-toggle');
  const sidebar = document.getElementById('sidebar-nav');
  const searchInput = document.getElementById('docs-search');
  const searchResults = document.getElementById('search-results');
  const progressBar = document.getElementById('progress-bar');

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    root.classList.toggle('dark', isDark);
    if (themeBtn) {
      themeBtn.textContent = isDark ? 'Light theme' : 'Dark theme';
      themeBtn.setAttribute('aria-pressed', String(isDark));
    }
  }

  const savedTheme = localStorage.getItem('devkit-docs-theme');
  applyTheme(savedTheme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = root.classList.contains('dark') ? 'light' : 'dark';
      localStorage.setItem('devkit-docs-theme', next);
      applyTheme(next);
    });
  }

  if (menuBtn && sidebar) {
    menuBtn.addEventListener('click', () => {
      const open = sidebar.classList.toggle('is-open');
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.textContent = open ? 'Close menu' : 'Menu';
    });
  }

  // Copy buttons
  document.querySelectorAll('[data-copy-code]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const block = btn.closest('.code-block');
      const code = block ? block.querySelector('pre code') : null;
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code.textContent || '');
        const original = btn.textContent;
        btn.textContent = 'Copied';
        setTimeout(() => { btn.textContent = original; }, 1600);
      } catch {
        btn.textContent = 'Select manually';
        setTimeout(() => { btn.textContent = 'Copy'; }, 1600);
      }
    });
  });

  // Reading progress bar
  if (progressBar) {
    const updateProgress = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      progressBar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
    };
    window.addEventListener('scroll', updateProgress, { passive: true });
    updateProgress();
  }

  // Active heading highlight in TOC
  const tocLinks = Array.from(document.querySelectorAll('.toc-link'));
  if (tocLinks.length && 'IntersectionObserver' in window) {
    const map = new Map();
    for (const link of tocLinks) {
      const id = (link.getAttribute('href') || '').replace(/^#/, '');
      const el = id ? document.getElementById(id) : null;
      if (el) map.set(el, link);
    }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          tocLinks.forEach((l) => l.classList.remove('is-active'));
          const active = map.get(entry.target);
          if (active) active.classList.add('is-active');
        }
      }
    }, { rootMargin: '-90px 0px -70% 0px' });
    map.forEach((_, el) => observer.observe(el));
  }

  // Client-side search
  let indexPromise = null;
  function loadIndex() {
    if (!indexPromise) {
      const indexUrl = document.body.getAttribute('data-search-index') || 'search-index.json';
      indexPromise = fetch(indexUrl).then((r) => r.json()).catch(() => []);
    }
    return indexPromise;
  }

  function closeSearch() {
    if (searchResults) searchResults.classList.remove('is-open');
  }

  function makeSnippet(text, query) {
    const lower = text.toLowerCase();
    const pos = lower.indexOf(query);
    if (pos < 0) return text.slice(0, 110) + (text.length > 110 ? '...' : '');
    const start = Math.max(0, pos - 40);
    const end = Math.min(text.length, pos + query.length + 70);
    return (start > 0 ? '...' : '') + text.slice(start, end) + (end < text.length ? '...' : '');
  }

  function renderResults(items, query) {
    if (!searchResults) return;
    searchResults.textContent = '';
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'search-empty';
      empty.textContent = 'No pages match "' + query + '".';
      searchResults.appendChild(empty);
      searchResults.classList.add('is-open');
      return;
    }
    const basePrefix = document.body.getAttribute('data-root-prefix') || '';
    for (const item of items.slice(0, 8)) {
      const link = document.createElement('a');
      link.className = 'search-result-item';
      link.href = basePrefix + item.output;

      const title = document.createElement('span');
      title.className = 'search-result-title';
      title.textContent = item.title;

      const meta = document.createElement('span');
      meta.className = 'search-result-meta';
      meta.textContent = item.group + ' · ' + item.readMinutes + ' min read';

      const snippet = document.createElement('span');
      snippet.className = 'search-result-snippet';
      snippet.textContent = makeSnippet(item.searchText, query);

      link.appendChild(title);
      link.appendChild(meta);
      link.appendChild(snippet);
      searchResults.appendChild(link);
    }
    searchResults.classList.add('is-open');
  }

  if (searchInput && searchResults) {
    searchInput.addEventListener('input', async () => {
      const q = searchInput.value.trim().toLowerCase();
      if (q.length < 2) {
        closeSearch();
        return;
      }
      const index = await loadIndex();
      const matches = index
        .map((entry) => {
          const titleHit = entry.title.toLowerCase().includes(q) ? 3 : 0;
          const summaryHit = entry.summary.toLowerCase().includes(q) ? 2 : 0;
          const bodyHit = entry.searchText.toLowerCase().includes(q) ? 1 : 0;
          return { entry, score: titleHit + summaryHit + bodyHit };
        })
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((item) => item.entry);
      renderResults(matches, q);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === '/' && document.activeElement !== searchInput && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
        event.preventDefault();
        searchInput.focus();
      } else if (event.key === 'Escape') {
        closeSearch();
        searchInput.blur();
      }
    });

    document.addEventListener('click', (event) => {
      if (!event.target.closest('.search-wrap')) closeSearch();
    });
  }
})();
`;
}

function renderSidebar(pages, currentOutput) {
  const grouped = new Map();
  for (const page of pages) {
    if (!grouped.has(page.group)) grouped.set(page.group, []);
    grouped.get(page.group).push(page);
  }
  const orderedGroups = [...GROUP_ORDER, ...[...grouped.keys()].filter((g) => !GROUP_ORDER.includes(g))];

  return orderedGroups
    .filter((g) => grouped.has(g))
    .map((groupName) => {
      const items = grouped.get(groupName).map((page) => {
        const href = relativeHref(currentOutput, page.output);
        const currentAttr = page.output === currentOutput ? ' aria-current="page"' : '';
        return `<li><a class="sidebar-link" href="${escapeHtml(href)}"${currentAttr}>${escapeHtml(page.navTitle)}</a></li>`;
      }).join('\n');
      return `<div class="sidebar-group">
  <h2 class="sidebar-group-title">${escapeHtml(groupName)}</h2>
  <ul class="sidebar-list">${items}</ul>
</div>`;
    }).join('\n');
}

function renderTopNav(pages, currentOutput) {
  const preferred = ['README.md', 'GETTING-STARTED.md', 'PHILOSOPHY.md', 'SAFETY.md'];
  const navPages = preferred
    .map((doc) => pages.find((p) => p.docPath === doc))
    .filter(Boolean);
  return navPages.map((page) => {
    const href = relativeHref(currentOutput, page.output);
    const currentAttr = page.output === currentOutput ? ' aria-current="page"' : '';
    return `<a href="${escapeHtml(href)}"${currentAttr}>${escapeHtml(page.navTitle)}</a>`;
  }).join('\n');
}

function renderHomeIntro(pages, currentOutput) {
  const startHref = relativeHref(currentOutput, 'getting-started.html');
  const safetyHref = relativeHref(currentOutput, 'safety.html');

  const directoryHtml = pages
    .filter((p) => p.docPath !== 'README.md')
    .map((page) => {
      const href = relativeHref(currentOutput, page.output);
      return `<li class="directory-item">
  <a class="directory-link" href="${escapeHtml(href)}">
    <div class="directory-top">
      <span class="directory-title">${escapeHtml(page.title)}</span>
      <span class="directory-meta">${escapeHtml(page.group)} · ${page.readMinutes} min</span>
    </div>
    <p class="directory-desc">${escapeHtml(page.summary)}</p>
  </a>
</li>`;
    }).join('\n');

  return `<section class="home-hero">
  <p class="home-kicker">devkit-cli handbook · Markdown-first documentation</p>
  <h1 class="home-title">Automate the repetitive work. Keep the important decisions human.</h1>
  <p class="home-lead">A calm, practical guide to project initialization, local verification, project briefings, and safe Git workflows — designed to work with or without AI.</p>
  <div class="home-actions">
    <a class="btn-primary" href="${escapeHtml(startHref)}">Getting started</a>
    <a class="btn-secondary" href="${escapeHtml(safetyHref)}">Safety principles</a>
  </div>
</section>
<section class="quickstart-strip" aria-label="Quick start commands">
  <div class="code-block">
    <div class="code-toolbar"><span class="code-lang">sh</span><button type="button" class="copy-btn" data-copy-code>Copy</button></div>
    <pre><code>devkit init --dry-run
devkit init
devkit verify</code></pre>
  </div>
</section>
<section class="directory-section" aria-label="All handbook guides">
  <h2 class="directory-heading">Handbook index</h2>
  <ul class="directory-list">
${directoryHtml}
  </ul>
</section>`;
}

function renderPageHtml({ page, pages, bodyHtml, headings }) {
  const rootPrefix = path.posix.dirname(page.output) === '.' ? '' : '../'.repeat(path.posix.dirname(page.output).split('/').length);
  const styleHref = `${rootPrefix}assets/style.css`;
  const scriptHref = `${rootPrefix}assets/app.js`;
  const searchHref = `${rootPrefix}search-index.json`;
  const homeHref = relativeHref(page.output, 'index.html');

  const pageIndex = pages.findIndex((p) => p.output === page.output);
  const prevPage = pageIndex > 0 ? pages[pageIndex - 1] : null;
  const nextPage = pageIndex >= 0 && pageIndex < pages.length - 1 ? pages[pageIndex + 1] : null;

  const isHome = page.docPath === 'README.md';
  const homeBody = isHome ? bodyHtml.replace(/<h1[^>]*>[\s\S]*?<\/h1>\s*/, '') : bodyHtml;
  const mainContent = isHome
    ? `${renderHomeIntro(pages, page.output)}\n<div class="prose">\n${homeBody}\n</div>`
    : `<div class="doc-meta-row">
  <span>${escapeHtml(page.group)}</span>
  <span class="sep" aria-hidden="true">·</span>
  <span>${page.readMinutes} min read</span>
  <span class="sep" aria-hidden="true">·</span>
  <span>Source: docs/${escapeHtml(page.docPath)}</span>
</div>
<article class="prose">
${bodyHtml}
</article>`;

  const tocHtml = headings.length > 0
    ? `<aside class="toc-rail" aria-label="On this page">
  <h2 class="toc-title">On this page</h2>
  <ul class="toc-list">
    ${headings.map((h) => `<li><a class="toc-link depth-${h.level}" href="#${escapeHtml(h.id)}">${escapeHtml(h.text)}</a></li>`).join('\n    ')}
  </ul>
</aside>`
    : '<aside class="toc-rail" aria-hidden="true"></aside>';

  const pagerHtml = (prevPage || nextPage)
    ? `<nav class="pager" aria-label="Page navigation">
  ${prevPage ? `<a class="pager-link prev" href="${escapeHtml(relativeHref(page.output, prevPage.output))}"><span class="pager-label">Previous</span><span class="pager-title">${escapeHtml(prevPage.navTitle)}</span></a>` : '<span></span>'}
  ${nextPage ? `<a class="pager-link next" href="${escapeHtml(relativeHref(page.output, nextPage.output))}"><span class="pager-label">Next</span><span class="pager-title">${escapeHtml(nextPage.navTitle)}</span></a>` : ''}
</nav>`
    : '';

  const pageTitle = isHome ? 'DevKit Handbook — devkit-cli documentation' : `${page.title} — DevKit Handbook`;
  const editUrl = `${REPO_EDIT_BASE}/docs/${page.docPath}`;
  const sourceUrl = `${REPO_BLOB_BASE}/docs/${page.docPath}`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(page.summary)}" />
  <meta property="og:title" content="${escapeHtml(pageTitle)}" />
  <meta property="og:description" content="${escapeHtml(page.summary)}" />
  <meta property="og:type" content="website" />
  <link rel="stylesheet" href="${escapeHtml(styleHref)}" />
  <script>
    (() => {
      const saved = localStorage.getItem('devkit-docs-theme');
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      if (saved === 'dark' || (!saved && prefersDark)) document.documentElement.classList.add('dark');
    })();
  </script>
</head>
<body data-search-index="${escapeHtml(searchHref)}" data-root-prefix="${escapeHtml(rootPrefix)}">
  <a class="skip-link" href="#main-content">Skip to content</a>
  <div class="progress-track" aria-hidden="true"><div class="progress-bar" id="progress-bar"></div></div>

  <header class="site-header">
    <div class="header-inner">
      <a class="brand-link" href="${escapeHtml(homeHref)}">DevKit Handbook</a>
      <nav class="top-nav" aria-label="Primary">
        ${renderTopNav(pages, page.output)}
      </nav>
      <a class="header-cta" href="${escapeHtml(REPO_URL)}" target="_blank" rel="noopener noreferrer">GitHub</a>
    </div>
  </header>

  <div class="utility-bar">
    <div class="utility-inner">
      <div class="utility-left">
        <button type="button" class="menu-toggle" id="menu-toggle" aria-expanded="false" aria-controls="sidebar-nav">Menu</button>
        <div class="search-wrap">
          <label class="sr-only" for="docs-search">Search handbook</label>
          <input class="search-input" id="docs-search" type="search" placeholder="Search handbook..." autocomplete="off" />
          <span class="search-kbd" aria-hidden="true">/</span>
          <div class="search-results" id="search-results" role="region" aria-label="Search results"></div>
        </div>
      </div>
      <button type="button" class="theme-toggle" id="theme-toggle" aria-pressed="false">Dark theme</button>
    </div>
  </div>

  <div class="layout">
    <nav class="sidebar" id="sidebar-nav" aria-label="Handbook navigation">
      ${renderSidebar(pages, page.output)}
    </nav>

    <main class="article-wrap" id="main-content">
      ${mainContent}
      <footer class="article-footer">
        <div class="edit-row">
          <span><a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">View Markdown on GitHub</a></span>
          <span><a href="${escapeHtml(editUrl)}" target="_blank" rel="noopener noreferrer">Edit this page</a></span>
        </div>
        ${pagerHtml}
      </footer>
    </main>

    ${tocHtml}
  </div>

  <footer class="site-footer">
    <div class="footer-inner">
      <span>MIT License · Built from Markdown source in docs/</span>
      <div class="footer-links">
        <a href="${escapeHtml(REPO_URL)}" target="_blank" rel="noopener noreferrer">Repository</a>
        <a href="${escapeHtml(REPO_URL)}/issues" target="_blank" rel="noopener noreferrer">Issues</a>
        <a href="${escapeHtml(REPO_BLOB_BASE)}/LICENSE" target="_blank" rel="noopener noreferrer">License</a>
      </div>
    </div>
  </footer>

  <script src="${escapeHtml(scriptHref)}" defer></script>
</body>
</html>
`;
}

function renderNotFoundPage(pages) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Page not found — DevKit Handbook</title>
  <link rel="stylesheet" href="assets/style.css" />
  <script>
    (() => {
      const saved = localStorage.getItem('devkit-docs-theme');
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      if (saved === 'dark' || (!saved && prefersDark)) document.documentElement.classList.add('dark');
    })();
  </script>
</head>
<body data-search-index="search-index.json" data-root-prefix="">
  <header class="site-header">
    <div class="header-inner">
      <a class="brand-link" href="index.html">DevKit Handbook</a>
      <nav class="top-nav" aria-label="Primary">        ${renderTopNav(pages, '404.html')}
      </nav>
      <a class="header-cta" href="${escapeHtml(REPO_URL)}" target="_blank" rel="noopener noreferrer">GitHub</a>
    </div>
  </header>
  <main class="article-wrap not-found-main">
    <article class="prose">
      <h1>Page not found</h1>
      <p>The documentation page you requested does not exist or may have moved.</p>
      <p><a class="btn-primary" href="index.html">Return to handbook</a></p>
    </article>
  </main>
</body>
</html>
`;
}

async function build() {
  const docFiles = await discoverMarkdownFiles();
  if (!docFiles.length) {
    throw new Error('No Markdown files found in docs/.');
  }

  const docOutputMap = new Map();
  for (const rel of docFiles) {
    docOutputMap.set(rel, outputPathForDoc(rel));
  }

  const pages = [];
  for (const docPath of docFiles) {
    const markdown = await fs.readFile(path.join(DOCS_DIR, docPath), 'utf8');
    const meta = PAGE_META[docPath] || {};
    const title = extractTitle(markdown, meta.navTitle || titleFromPath(docPath));
    pages.push({
      docPath,
      markdown,
      title,
      navTitle: meta.navTitle || title,
      group: meta.group || 'Handbook',
      order: Number.isFinite(meta.order) ? meta.order : 50,
      output: docOutputMap.get(docPath),
      summary: meta.summary || extractExcerpt(markdown) || `Documentation page: ${title}.`,
      readMinutes: estimateReadMinutes(markdown),
    });
  }

  pages.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));

  const errors = [];
  const pendingFsChecks = [];
  const rendered = pages.map((page) => {
    const renderer = createMarkdownRenderer({
      sourceDoc: page.docPath,
      docOutputMap,
      errors,
      pendingFsChecks,
    });
    const { bodyHtml, headings } = renderer.render(page.markdown);
    return { page, bodyHtml, headings };
  });

  // Verify external-to-docs repo links actually exist in the repository
  for (const check of pendingFsChecks) {
    if (!(await fileExists(check.checkFsPath))) {
      errors.push(`${check.sourceDoc}: broken link "${check.raw}" (missing ${check.relToRoot}).`);
    }
  }

  if (errors.length) {
    console.error('Documentation validation failed:');
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  if (CHECK_ONLY) {
    console.log(`Validated ${pages.length} Markdown documentation pages. No broken links found.`);
    return;
  }

  await fs.rm(OUT_DIR, { recursive: true, force: true });
  await fs.mkdir(path.join(OUT_DIR, 'assets'), { recursive: true });
  await fs.writeFile(path.join(OUT_DIR, '.nojekyll'), '');
  await fs.writeFile(path.join(OUT_DIR, 'assets', 'style.css'), renderStylesheet(), 'utf8');
  await fs.writeFile(path.join(OUT_DIR, 'assets', 'app.js'), renderClientScript(), 'utf8');

  for (const { page, bodyHtml, headings } of rendered) {
    const fullPath = path.join(OUT_DIR, page.output);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, renderPageHtml({ page, pages, bodyHtml, headings }), 'utf8');
  }

  await fs.writeFile(path.join(OUT_DIR, '404.html'), renderNotFoundPage(pages), 'utf8');

  const searchIndex = pages.map((page) => ({
    title: page.title,
    group: page.group,
    output: page.output,
    summary: page.summary,
    readMinutes: page.readMinutes,
    searchText: stripInlineMarkdown(page.markdown.replace(/```[\s\S]*?```/g, ' ')).replace(/\s+/g, ' ').trim(),
  }));
  await fs.writeFile(path.join(OUT_DIR, 'search-index.json'), JSON.stringify(searchIndex), 'utf8');

  console.log(`Built ${pages.length} documentation pages into _site/.`);
}

build().catch((error) => {
  console.error(`docs build failed: ${error.message}`);
  process.exit(1);
});