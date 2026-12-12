# Personal website

Static site with no JavaScript build step. To preview locally, run this from the project folder:

```sh
python3 -m http.server 8000
```

Then visit <http://localhost:8000>.

## Customization

- See [`POSTS.md`](POSTS.md) for the post format, Markdown features, cover images, and publishing steps.
- Your LinkedIn, GitHub, and email links are set in `index.html` and `contact.html`.
- Write each post as a Markdown file in `posts/`. The title, date, and summary go in YAML front matter; the rest of the file is the article body.
- Add an optional `cover`, `coverAlt`, and `coverCaption` to the front matter for a Medium-style header image. Use a root-relative path such as `/assets/cover.jpg` or an HTTPS image URL.
- Add the Markdown filename to `posts/index.json` to publish it. Posts are sorted by date automatically.
- Install the single build dependency with `python3 -m pip install -r requirements.txt`.
- Run `python3 build_routes.py` after adding or renaming a post. It creates clean, static routes such as `/posts/keeping-code-simple/`, pre-renders the Markdown body for crawlers, and adds unique titles, descriptions, canonical links, Open Graph metadata, and BlogPosting structured data.
- Before publishing, set the production domain so the build can write absolute canonical/Open Graph URLs, social preview images, `robots.txt`, and `sitemap.xml`: `SITE_URL=https://your-domain.com python3 build_routes.py`.
- The renderer supports CommonMark and GitHub Flavored Markdown: headings, emphasis, links, images, blockquotes, lists, tables, task lists, strikethrough, autolinks, footnotes, and fenced code blocks. Code highlighting, `$...$` / `$$...$$` TeX math, Mermaid diagrams, and sanitized inline HTML are supported too.
- Markdown rendering uses pinned CDN libraries (Marked, DOMPurify, highlight.js, MathJax, and Mermaid), so the post page needs an internet connection for the enhanced features.
- The generated illustration is kept in `assets/abstract-art.jpg` as an optional asset; the home page remains text-only.

### Add a post

Create a file such as `posts/my-new-post.md`:

````markdown
---
title: My new post
date: 2026-12-08
summary: A short description for the post list.
---

Start writing in Markdown here.

```js
console.log("Code blocks are highlighted");
```
````

Then add `"my-new-post.md"` to `posts/index.json` and run `python3 build_routes.py`. Use `YYYY-MM-DD` for dates. Relative links and images resolve from the Markdown file; use `/assets/image.png` for a site-root asset.
