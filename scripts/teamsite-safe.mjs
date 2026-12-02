#!/usr/bin/env node
// Post-process a Next.js static export so it uploads cleanly to TeamSite.
//
// TeamSite drops/rejects names that start with "_" or contain "[" "]", which
// is exactly what Next emits (_next/, _buildManifest.js, app/data/[virus]/ …).
// This renames those files/folders and rewrites every reference to them.
//
//   node scripts/teamsite-safe.mjs [exportDir]     (default: ./out)
//
// Run it AFTER `next build` (npm run build:static does this automatically).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || 'out');
const NEXT_DIR = 'next-static'; // replaces "_next"
const TEXT_EXT = new Set(['.html', '.js', '.css', '.txt', '.json', '.map']);

if (!fs.existsSync(root)) {
  console.error(`teamsite-safe: export folder not found: ${root}`);
  process.exit(1);
}

const safeName = (name) => name.replace(/^_+/, '').replace(/[\[\]]/g, '');

// 1. Remove macOS junk, then rename unsafe names (deepest first).
const renames = []; // [oldRelPosix, newRelPosix]
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.name === '.DS_Store' || ent.name === '__MACOSX') {
      fs.rmSync(full, { recursive: true, force: true });
      continue;
    }
    if (ent.isDirectory()) walk(full);
    let next = ent.name === '_next' ? NEXT_DIR : safeName(ent.name);
    if (next !== ent.name) {
      const dest = path.join(dir, next);
      if (fs.existsSync(dest)) {
        console.error(`teamsite-safe: cannot rename ${full}, ${dest} exists`);
        process.exit(1);
      }
      fs.renameSync(full, dest);
      renames.push([ent.name, next]);
    }
  }
}
walk(root);

// 2. Rewrite references. Each unsafe segment is replaced in its literal,
//    URL-encoded and JSON-unicode-escaped forms, only where it appears as a
//    path segment (after a "/" or "\u002F").
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const variants = (name) => [
  name,
  encodeURIComponent(name),                       // %5Bvirus%5D
  encodeURIComponent(name).toLowerCase() === encodeURIComponent(name)
    ? null : encodeURIComponent(name).replace(/%[0-9A-F]{2}/g, (m) => m.toLowerCase()),
].filter(Boolean);

const rules = [];
for (const [from, to] of new Map(renames)) {
  // Only rewrite inside the build-asset tree; route names like "/_not-found"
  // in the router payload must stay as they are.
  for (const v of new Set(variants(from))) {
    if (from === '_next') {
      rules.push([new RegExp(`(/|\\\\u002F)${esc(v)}(?=/|\\\\u002F|["'\\\\])`, 'g'), `$1${to}`]);
    } else {
      rules.push([new RegExp(`(static/[^"'\\s]*?/)${esc(v)}(?=/|["'\\\\]|$)`, 'gm'), `$1${to}`]);
    }
  }
}

let changed = 0;
function rewrite(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) { rewrite(full); continue; }
    if (!TEXT_EXT.has(path.extname(ent.name))) continue;
    const before = fs.readFileSync(full, 'utf8');
    let after = before;
    for (const [re, to] of rules) after = after.replace(re, to);
    if (after !== before) { fs.writeFileSync(full, after); changed++; }
  }
}
rewrite(root);

// 3. Fail loudly if anything unsafe is left.
const leftovers = [];
(function check(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (/^_|[\[\]]/.test(ent.name)) leftovers.push(path.join(dir, ent.name));
    if (ent.isDirectory()) check(path.join(dir, ent.name));
  }
})(root);
if (leftovers.length) {
  console.error('teamsite-safe: unsafe names remain:\n  ' + leftovers.join('\n  '));
  process.exit(1);
}
console.log(`teamsite-safe: renamed ${renames.length} item(s), rewrote ${changed} file(s) in ${root}`);
for (const [a, b] of renames) console.log(`  ${a} -> ${b}`);
