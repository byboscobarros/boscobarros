# Post authoring guide

Use this guide when writing or updating a post. Public post copy should be in English.

## Files and URLs

Each article lives in `posts/<slug>.md`. The filename becomes the URL slug. Use lowercase ASCII letters, numbers, and hyphens, for example:

```text
posts/scientific-notation.md
```

Its public URL will be:

```text
/posts/scientific-notation/
```

Keep slugs short, descriptive, and stable. Do not reuse an existing filename or put a date in the slug unless the date is part of the subject.

## Front matter

Start every file with these three single-line fields:

```yaml
---
title: A clear, specific title
date: 2026-12-11
summary: A short description used in lists and search previews.
---
```

`date` must use `YYYY-MM-DD`. Keep `title` and `summary` as plain, single-line values. Quote a value if it contains YAML punctuation such as `: `.

Optional cover fields:

```yaml
cover: /assets/article-cover.jpg
coverAlt: A concise description of the image
coverCaption: An optional caption below the image.
```

`cover` accepts a root-relative path such as `/assets/article-cover.jpg` or an HTTPS URL. The image appears above the post title in a 16:9 frame. Add meaningful `coverAlt` text; it falls back to the post title if omitted. The caption is optional. A configured cover is also used for the post's social preview and structured metadata when `SITE_URL` is set.

## Markdown

Write the article body below the closing `---`. The renderer supports CommonMark and GitHub Flavored Markdown, including headings, emphasis, links, images, blockquotes, ordered and unordered lists, tables, task lists, strikethrough, autolinks, and fenced code blocks.

Use fenced code blocks with a language name for syntax highlighting:

````markdown
```python
def scientific_notation(coefficient, exponent):
    return coefficient * 10**exponent
```
````

Inline TeX uses single dollar signs. Display equations use double dollar signs on their own lines. The renderers protect these expressions from Markdown parsing so TeX row separators such as `\\` remain intact:

```markdown
The relation is $E = mc^2$.

$$
x = a \times 10^n
$$
```

Mermaid diagrams use a fenced block labelled `mermaid`:

````markdown
```mermaid
flowchart LR
  Question --> Experiment --> Result
```
````

Footnotes use a reference and a definition:

```markdown
The result depends on the measurement.[^measurement]

[^measurement]: Measurements have finite precision.
```

Prefer Markdown syntax over raw HTML. The browser sanitizes rendered HTML, and the static generator escapes raw HTML so the generated page remains safe for crawlers.

For internal links to another post, link to its Markdown filename, for example `[Scientific notation](scientific-notation.md)`. The renderer turns that link into the clean post URL. Use root-relative paths for shared assets, such as `![Diagram](/assets/diagram.png)`.

## Publishing a post

1. Create `posts/<slug>.md` with front matter and the article body.
2. Add the filename to `posts/index.json`.
3. Run `python3 -m pip install -r requirements.txt` once if `markdown-it-py` is not installed.
4. Run `python3 build_routes.py` to generate the clean URL page and pre-render the Markdown body.

The generated page is `posts/<slug>/index.html`. Do not edit it by hand; edit the Markdown source and run the generator again. The homepage and writing list read from `posts/index.json` and sort posts by date.

Before deployment, set the public site URL so canonical URLs, social image URLs, `robots.txt`, and `sitemap.xml` use the real domain:

```sh
SITE_URL=https://your-domain.com python3 build_routes.py
```

The post page also uses CDN-hosted Markdown enhancements such as syntax highlighting, MathJax, and Mermaid. Those enhancements need an internet connection in the reader's browser.
