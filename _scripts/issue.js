#!/usr/bin/env node
/**
 * issue.js — Magazine issue tagger for Jekyll sites
 *
 * Assigns `issue: N` front matter to posts so the issues_json.rb
 * plugin can generate per-issue JSON files at build time.
 *
 * Configuration (edit the CONFIG block below):
 *   POSTS_DIR   — absolute or relative path to your _posts directory
 *   PAGE_SIZE   — how many posts to show per page in the assign UI
 */

const fs       = require('fs');
const path     = require('path');
const readline = require('readline');

// ── CONFIGURATION ────────────────────────────────────────────
const POSTS_DIR = path.join(__dirname, '..', '_posts');
const PAGE_SIZE = 20;
// ─────────────────────────────────────────────────────────────

// --- Front matter helpers ---

function readPost(filePath) {
  const raw   = fs.readFileSync(filePath, 'utf8');
  const match = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) return { fm: {}, body: raw };
  const fm = {};
  match[1].split('\n').forEach(line => {
    const idx = line.indexOf(':');
    if (idx === -1) return;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    fm[key]   = isNaN(val) || val === '' ? val : Number(val);
  });
  return { fm, body: match[2] };
}

function writeIssue(filePath, issueNum) {
  const { fm, body } = readPost(filePath);
  fm['issue']        = issueNum;
  const lines        = Object.keys(fm).map(k => {
    const v = fm[k];
    if (typeof v === 'number') return `${k}: ${v}`;
    if (v === null || v === undefined || v === '') return `${k}:`;
    return `${k}: ${v}`;
  });
  fs.writeFileSync(filePath, `---\n${lines.join('\n')}\n---\n${body}`, 'utf8');
}

// --- Post discovery ---

function getAllPosts() {
  const results = [];
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    fs.readdirSync(dir).forEach(f => {
      const full = path.join(dir, f);
      if (fs.statSync(full).isDirectory()) { walk(full); return; }
      if (!f.endsWith('.md') && !f.endsWith('.html')) return;
      const { fm } = readPost(full);
      results.push({ path: full, name: f, fm });
    });
  }
  walk(POSTS_DIR);
  results.sort((a, b) => b.name.localeCompare(a.name));
  return results;
}

// --- Commands ---

function stats() {
  const posts   = getAllPosts();
  const byIssue = {};
  let unassigned = 0;
  posts.forEach(p => {
    const n = p.fm['issue'];
    if (n == null) { unassigned++; return; }
    byIssue[n] = (byIssue[n] || 0) + 1;
  });
  console.log('\n=== Issue Stats ===');
  Object.keys(byIssue).sort((a, b) => a - b).forEach(n => {
    console.log(`  Issue ${n}: ${byIssue[n]} post(s)`);
  });
  console.log(`  Unassigned: ${unassigned}`);
  console.log(`  Total: ${posts.length}\n`);
}

function list(issueNum) {
  const posts    = getAllPosts();
  const filtered = issueNum != null ? posts.filter(p => p.fm['issue'] == issueNum) : posts;
  const label    = issueNum != null ? `Issue ${issueNum} (${filtered.length} posts)` : `All Posts (${filtered.length})`;
  console.log(`\n=== ${label} ===`);
  filtered.forEach(p => {
    const issue = p.fm['issue'] != null ? `[#${p.fm['issue']}]` : '[unassigned]';
    console.log(`  ${issue.padEnd(12)} ${p.fm['title'] || p.name}`);
  });
  console.log();
}

function setIssue(slugOrName, n) {
  const num = parseInt(n, 10);
  if (isNaN(num) || num < 1) { console.error('Issue number must be a positive integer.'); process.exit(1); }
  const posts = getAllPosts();
  const match = posts.find(p => p.name.includes(slugOrName) || p.path.includes(slugOrName));
  if (!match) { console.error(`No post found matching: ${slugOrName}`); process.exit(1); }
  writeIssue(match.path, num);
  console.log(`✓ ${match.name} → Issue ${num}`);
}

function printPage(posts, page) {
  const start = page * PAGE_SIZE;
  const end   = Math.min(start + PAGE_SIZE, posts.length);
  const total = Math.ceil(posts.length / PAGE_SIZE);
  console.log(`\n=== Posts (page ${page + 1}/${total}, ${posts.length} total) ===`);
  console.log('  #    Issue      Title');
  console.log('  ' + '─'.repeat(68));
  for (let i = start; i < end; i++) {
    const p     = posts[i];
    const row   = String(i + 1).padStart(3);
    const issue = p.fm['issue'] != null ? `[#${p.fm['issue']}]` : '[   ]';
    const title = (p.fm['title'] || p.name).slice(0, 50);
    console.log(`  ${row}  ${issue.padEnd(7)}  ${title}`);
  }
  console.log();
}

async function assign() {
  const posts = getAllPosts();
  if (posts.length === 0) { console.log('\nNo posts found.\n'); return; }

  const rl   = readline.createInterface({ input: process.stdin, output: process.stdout });
  let page   = 0;
  const total = Math.ceil(posts.length / PAGE_SIZE);

  const prompt = () => {
    printPage(posts, page);
    console.log('  <row> <issue>           assign one,   e.g.  3 1');
    console.log('  <row1>-<row2> <issue>   assign range, e.g.  1-20 1');
    console.log('  all <issue>             assign all unassigned on this page');
    console.log('  n / p                   next / prev page');
    console.log('  q                       quit\n');

    rl.question('> ', answer => {
      const t = answer.trim();
      if (!t) { prompt(); return; }
      if (t.toLowerCase() === 'q') { console.log('\nDone.\n'); rl.close(); return; }
      if (t.toLowerCase() === 'n') { if (page < total - 1) page++; prompt(); return; }
      if (t.toLowerCase() === 'p') { if (page > 0) page--; prompt(); return; }

      const allMatch = t.match(/^all\s+(\d+)$/i);
      if (allMatch) {
        const issueNum = parseInt(allMatch[1], 10);
        const start = page * PAGE_SIZE;
        const end   = Math.min(start + PAGE_SIZE, posts.length);
        let count   = 0;
        for (let i = start; i < end; i++) {
          if (posts[i].fm['issue'] == null) {
            writeIssue(posts[i].path, issueNum);
            posts[i].fm['issue'] = issueNum;
            count++;
          }
        }
        console.log(`  ✓ Assigned ${count} posts to Issue ${issueNum}`);
        prompt(); return;
      }

      const rangeMatch = t.match(/^(\d+)-(\d+)\s+(\d+)$/);
      if (rangeMatch) {
        const from     = parseInt(rangeMatch[1], 10) - 1;
        const to       = parseInt(rangeMatch[2], 10) - 1;
        const issueNum = parseInt(rangeMatch[3], 10);
        let count      = 0;
        for (let i = from; i <= to && i < posts.length; i++) {
          writeIssue(posts[i].path, issueNum);
          posts[i].fm['issue'] = issueNum;
          count++;
        }
        console.log(`  ✓ Assigned ${count} posts (rows ${from + 1}–${to + 1}) to Issue ${issueNum}`);
        prompt(); return;
      }

      const singleMatch = t.match(/^(\d+)\s+(\d+)$/);
      if (singleMatch) {
        const idx      = parseInt(singleMatch[1], 10) - 1;
        const issueNum = parseInt(singleMatch[2], 10);
        if (idx < 0 || idx >= posts.length) { console.log('  ✗ Row out of range'); prompt(); return; }
        writeIssue(posts[idx].path, issueNum);
        posts[idx].fm['issue'] = issueNum;
        console.log(`  ✓ "${(posts[idx].fm['title'] || posts[idx].name).slice(0, 50)}" → Issue ${issueNum}`);
        prompt(); return;
      }

      console.log('  ✗ Unrecognised command. Try: 3 1  or  1-20 1  or  all 1');
      prompt();
    });
  };

  prompt();
}

function help() {
  console.log(`
issue.js — Magazine issue tagger for Jekyll sites
==================================================

COMMANDS
  assign              Open the interactive assignment UI (see below)
  list [n]            List posts in issue N. Omit N to list all posts.
  stats               Show post count per issue and total unassigned.
  set <slug> <n>      Assign one post to issue N by matching its filename.
  help                Show this message.

INTERACTIVE ASSIGNMENT (assign)
  Opens a paginated list of all posts. Each row shows:
    #  [issue]  Title

  Commands at the > prompt:

  <row> <issue>           Assign one post.          e.g.  3 1
  <row1>-<row2> <issue>   Assign a range.           e.g.  1-20 1
  all <issue>             Assign all unassigned on this page.   e.g.  all 2
  n / p                   Next / previous page (${PAGE_SIZE} posts per page)
  q                       Quit — all changes are already saved

TYPICAL WORKFLOW
  1. node _scripts/issue.js assign     open the UI
  2. Type  1-20 1                      assign rows 1–20 to Issue 1
  3. Type  n                           next page
  4. Type  all 2                       assign all unassigned on this page to Issue 2
  5. Type  q                           done
  6. node _scripts/issue.js stats      verify
  7. bundle exec jekyll build          plugin generates /assets/issues/*.json

HOW IT WORKS
  Posts get  issue: N  added to their YAML front matter.
  The Jekyll plugin (issues_json.rb) reads this at build time and outputs:
    /assets/issues/1.json       Issue 1 posts, organised by home_structure stages
    /assets/issues/current.json the latest (highest-numbered) issue
    /assets/issues/index.json   list of all issue numbers + URLs

  Your home page fetches current.json. If no posts are tagged yet,
  it falls back to home_structure.json (latest posts by stage).
`);
}

// --- Entry point ---

const [,, cmd, ...args] = process.argv;
switch (cmd) {
  case 'assign': assign(); break;
  case 'list':   list(args[0] != null ? parseInt(args[0], 10) : null); break;
  case 'stats':  stats(); break;
  case 'set':    setIssue(args[0], args[1]); break;
  case 'help':   help(); break;
  default:       help(); break;
}
