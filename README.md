# Jekyll Issue System

A plug-and-play system that adds **numbered magazine issues** to any Jekyll site.
Posts are tagged with `issue: N` in their front matter. A Ruby plugin generates
per-issue JSON files at build time. A JavaScript front end fetches and renders
the current issue using your magazine layout.

No database. No server logic. Works on GitHub Pages, Cloudflare Pages, Netlify.

---

## What It Does

```
Post front matter: issue: 1

Build time (Jekyll plugin)
  → reads all posts tagged issue: N
  → filters them into your site's stage/category structure
  → outputs /assets/issues/1.json
             /assets/issues/current.json   (latest issue)
             /assets/issues/index.json     (list of all issues)

Runtime (JS in home page)
  → fetches /assets/issues/current.json
  → renders the full magazine layout with real posts
  → falls back to /assets/home_structure.json if no issues exist yet
  → falls back to hardcoded CONFIG.FALLBACK if both fetches fail
```

---

## File Overview

```
_plugins/
  issues_json.rb        Jekyll generator — builds the issue JSON files

_scripts/
  issue.js              Node.js CLI — tag posts with issue numbers interactively

_data/
  home_structure.yaml   Editorial structure — stages, categories, images, labels

home.html               Home page — fetches current.json and renders the magazine
                        (copy this into your site root, or adapt your own template)
```

---

## Prerequisites

- Jekyll 3.x or 4.x
- Ruby (comes with Jekyll)
- Node.js (only for the CLI tagger — not required for the build)
- A `_data/home_structure.yaml` file defining your stages and categories
- Posts in `_posts/` with Jekyll front matter

---

## Installation

### Step 1 — Copy the plugin

Copy `_plugins/issues_json.rb` into your site's `_plugins/` folder.

```
cp _plugins/issues_json.rb your-site/_plugins/
```

Jekyll loads all `.rb` files in `_plugins/` automatically. No registration needed.

---

### Step 2 — Copy the CLI script

Copy `_scripts/issue.js` into your site's `_scripts/` folder (create it if it doesn't exist).

```
cp _scripts/issue.js your-site/_scripts/
```

Open the file and update the `POSTS_DIR` constant at the top if your posts live
somewhere other than `_posts/`:

```js
const POSTS_DIR = path.join(__dirname, '..', '_posts');  // ← adjust if needed
```

---

### Step 3 — Set up home_structure.yaml

Copy `_data/home_structure.yaml` into your site's `_data/` folder and edit it to
match your site's editorial structure.

```
cp _data/home_structure.yaml your-site/_data/
```

**Key rules:**
- Each `key` under a category must exactly match a Jekyll category name that posts
  are assigned to (via front matter or `folder_overrides.rb`)
- `name_ar` is the display label — use any language
- `images` is a fallback cover image for the category if no post provides one

---

### Step 4 — Add a home page

Copy `home.html` into your site root. It will be served at `/home/`.

```
cp home.html your-site/home.html
```

If you already have a home page at `index.html` and want to replace it, either:
- Rename `home.html` to `index.html` (delete or back up your old one first)
- Or update the `permalink` in the front matter: `permalink: /`

The home page fetches `/assets/issues/current.json` on load. No server required.

---

### Step 5 — Configure (optional)

The plugin is zero-config by default. If your site uses different data key names,
add this block to `_config.yml`:

```yaml
issue_system:
  structure_key: home_structure   # default: home_structure
  output_dir: assets/issues       # default: assets/issues
  max_posts: 5                    # default: 5 (posts per category per issue)
  menu_key: menu                  # default: menu
  menu_items_key: main            # default: main
  menu_label_field: title         # default: title
```

---

## Tagging Posts

Run the interactive CLI to assign issue numbers to your posts:

```bash
node _scripts/issue.js assign
```

This opens a paginated list of all posts:

```
=== Posts (page 1/27, 536 total) ===
  #    Issue      Title
  ────────────────────────────────────────────────────────────────────
    1  [   ]      How to Learn Programming From Scratch
    2  [   ]      Best Philosophy Books
    3  [#1]       The Science of Nutrition
  ...
   20  [   ]      Guide to Healthy Eating

  <row> <issue>           assign one,   e.g.  3 1
  <row1>-<row2> <issue>   assign range, e.g.  1-20 1
  all <issue>             assign all unassigned on this page
  n / p                   next / prev page
  q                       quit
```

**Typical session for 500+ posts:**

```
> 1-20 1       # assign rows 1–20 to Issue 1
> n            # next page
> all 1        # assign all unassigned on this page to Issue 1
> n
> 1-10 2       # start Issue 2
> q            # done
```

Each assignment writes `issue: N` into the post's YAML front matter immediately.
No staging, no commit needed before building.

**Other CLI commands:**

```bash
node _scripts/issue.js stats          # posts per issue + unassigned count
node _scripts/issue.js list           # all posts with their issue numbers
node _scripts/issue.js list 1         # only posts in Issue 1
node _scripts/issue.js set some-slug 2  # assign one post by filename match
node _scripts/issue.js help           # full help
```

---

## Building

```bash
bundle exec jekyll build
```

The plugin runs automatically and outputs:

```
assets/issues/1.json        posts for Issue 1, structured by your stages
assets/issues/2.json        posts for Issue 2
assets/issues/current.json  always points to the latest (highest-numbered) issue
assets/issues/index.json    { latest: 2, issues: [{ number: 1, url: ... }, ...] }
```

---

## How the JSON Is Structured

Each issue JSON follows exactly the same shape as `home_structure.yaml`, with
`posts` arrays injected into each category:

```json
{
  "intro": { "title_prefix": "...", "description": "..." },
  "stages": [
    {
      "id": "stage-1",
      "tag_en": "Stage I",
      "categories": [
        {
          "key": "category_one",
          "name_ar": "الفئة الأولى",
          "posts": [
            {
              "title": "Post Title",
              "url": "/path/to/post/",
              "excerpt": "Short description...",
              "date": "2026-01-15",
              "image": "/assets/img/post-cover.jpg"
            }
          ]
        }
      ]
    }
  ],
  "menu": [
    { "label": "Home", "url": "/" },
    { "label": "About", "url": "/about/" }
  ],
  "issue": { "number": 1 }
}
```

---

## Fallback Behaviour

The home page (`home.html`) uses a three-level fallback so it never shows a blank page:

| Level | Source | When Used |
|---|---|---|
| 1 | `/assets/issues/current.json` | At least one post is tagged `issue: N` |
| 2 | `/assets/home_structure.json` | No tagged posts yet; shows latest posts by category |
| 3 | `CONFIG.FALLBACK` (hardcoded) | Both JSON files are missing (local dev, first build) |

The nav label shows `ISSUE N° 01` for a real issue, or `LATEST` for the fallback view.

---

## How Categories and Issues Connect

The plugin matches posts to categories using Jekyll's built-in `site.categories` hash.
A post appears in a category if either:

1. Its front matter has `categories: [category_one]`
2. A `folder_overrides.rb` plugin assigns categories based on the post's folder

Posts with `issue: 1` that belong to `category_one` will appear in the Stage I /
category_one section of Issue 1's JSON.

**A post can belong to multiple categories.** It will appear in each matching category
section. If you want to prevent duplicates across stages, add deduplication logic to
the plugin's `build_issue_json` method (track seen URLs across categories).

---

## Adding a New Issue

1. Run `node _scripts/issue.js assign` and tag the new posts with the new issue number
2. Run `bundle exec jekyll build`
3. The new issue JSON appears at `/assets/issues/N.json`
4. `current.json` updates automatically to point to the new issue
5. `index.json` adds the new issue to the list

---

## Creating Individual Issue Pages

To have a page at `/issues/1/`, `/issues/2/`, etc., you can extend the plugin to
generate a Jekyll page for each issue that loads the correct JSON:

```ruby
# Inside generate(), after outputting N.json:
issues.keys.each do |num|
  site.pages << IssuePage.new(site, site.source, "issues/#{num}", num)
end
```

Or create a simple Liquid page:

```html
---
layout: null
permalink: /issues/:num/
---
<!DOCTYPE html>
<!-- same as home.html but CONFIG.JSON_URL = '/assets/issues/{{ page.num }}.json' -->
```

---

## Troubleshooting

**Posts not appearing in the issue JSON**

- Check `node _scripts/issue.js list 1` — does the post show `[#1]`?
- Check that the post's category matches a `key` in `home_structure.yaml`
- Run `bundle exec jekyll build` with `--verbose` to see plugin output

**`current.json` not found**

- The plugin only generates issue files if at least one post has `issue: N`
- Until then, the home page falls back to `home_structure.json`
- Run `node _scripts/issue.js stats` to see how many posts are tagged

**Front matter broken after tagging**

- The CLI preserves existing front matter and only adds/updates the `issue` field
- If a post has unusual front matter (multi-line values, arrays), check it manually

**Menu not injecting into issue JSON**

- Set `menu_key` and `menu_items_key` in `_config.yml` to match your `_data/menu.yml` structure
- Default expects `_data/menu.yml` → `main` array → items with a `title` and `url` field

---

## Quick Checklist for a New Site

- [ ] Copy `_plugins/issues_json.rb` → `_plugins/`
- [ ] Copy `_scripts/issue.js` → `_scripts/` and update `POSTS_DIR` if needed
- [ ] Copy `_data/home_structure.yaml` → `_data/` and edit stages/categories
- [ ] Copy `home.html` → site root (or adapt your own template)
- [ ] Ensure category `key` values in `home_structure.yaml` match post categories
- [ ] Run `node _scripts/issue.js assign` to tag posts
- [ ] Run `bundle exec jekyll build` and check `_site/assets/issues/`
- [ ] Open `/home/` in browser — verify the correct issue loads
