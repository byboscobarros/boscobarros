#!/usr/bin/env python3
"""Generate clean, static SEO entry points for Markdown posts."""

from __future__ import annotations

import html
import json
import os
import posixpath
import re
from datetime import date
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from xml.sax.saxutils import escape as xml_escape

from markdown_it import MarkdownIt


ROOT = Path(__file__).resolve().parent
POSTS_DIR = ROOT / "posts"
POSTS_INDEX = POSTS_DIR / "index.json"
POST_TEMPLATE = ROOT / "post.html"
SITE_URL = os.environ.get("SITE_URL", "").rstrip("/")
SOCIAL_IMAGE = "/assets/abstract-art.jpg"
MARKDOWN = MarkdownIt("gfm-like", {"html": False})
TEX_PATTERN = re.compile(r"\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$[^\n$]+\$")


def scalar(value: str) -> str:
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] == '"':
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            return value[1:-1]
    if len(value) >= 2 and value[0] == value[-1] == "'":
        return value[1:-1].replace("''", "'")
    return value


def read_metadata(path: Path) -> dict[str, str]:
    source = path.read_text(encoding="utf-8")
    match = re.match(r"^---\r?\n([\s\S]*?)\r?\n---\r?\n?", source)
    if not match:
        raise ValueError(f"{path.relative_to(ROOT)} is missing YAML front matter")

    metadata: dict[str, str] = {}
    for line in match.group(1).splitlines():
        key, separator, value = line.partition(":")
        if separator:
            metadata[key.strip()] = scalar(value)

    for key in ("title", "date", "summary"):
        if not metadata.get(key):
            raise ValueError(f"{path.relative_to(ROOT)} must define {key!r}")
    date.fromisoformat(metadata["date"])
    return metadata


def read_markdown_body(path: Path) -> str:
    source = path.read_text(encoding="utf-8")
    match = re.match(r"^---\r?\n([\s\S]*?)\r?\n---\r?\n?", source)
    if not match:
        raise ValueError(f"{path.relative_to(ROOT)} is missing YAML front matter")
    return source[match.end():].strip()


def render_footnotes(source: str) -> tuple[str, list[dict[str, object]]]:
    definitions: dict[str, str] = {}
    body_lines: list[str] = []
    current_definition: str | None = None

    for line in source.splitlines():
        definition = re.match(r"^\[\^([^\]]+)\]:[ \t]*(.*)$", line)
        if definition:
            current_definition = definition.group(1)
            definitions[current_definition] = definition.group(2)
            continue
        if current_definition and (re.match(r"^(?: {2,}|\t)", line) or not line.strip()):
            continuation = re.sub(r"^(?: {2,}|\t)", "", line)
            definitions[current_definition] += f"\n{continuation}"
            continue
        current_definition = None
        body_lines.append(line)

    footnotes: list[dict[str, object]] = [
        {"key": key, "content": content.strip(), "number": index, "references": []}
        for index, (key, content) in enumerate(definitions.items(), start=1)
    ]
    by_key = {str(note["key"]): note for note in footnotes}
    body = "\n".join(body_lines)

    def replace_reference(match: re.Match[str]) -> str:
        note = by_key.get(match.group(1))
        if not note:
            return match.group(0)
        references = note["references"]
        assert isinstance(references, list)
        placeholder = f"BOSCOFOOTNOTEREF{note['number']}X{len(references) + 1}END"
        references.append(placeholder)
        return placeholder

    return re.sub(r"\[\^([^\]]+)\]", replace_reference, body), footnotes


class MarkdownURLRewriter(HTMLParser):
    """Resolve relative Markdown links against the source .md file."""

    def __init__(self, filename: str):
        super().__init__(convert_charrefs=False)
        self.filename = filename
        self.output: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        rewritten = []
        for key, value in attrs:
            if value and key in ("href", "src") and not re.match(r"^(?:[a-z][a-z\d+.-]*:|//|/|#)", value, re.I):
                resolved = urlsplit(urljoin(f"https://markdown.invalid/posts/{self.filename}", value))
                path = resolved.path.lstrip("/")
                if tag == "a" and path.lower().endswith(".md"):
                    slug = Path(path).stem
                    value = f"posts/{slug}/{resolved.query and '?' + resolved.query or ''}{resolved.fragment and '#' + resolved.fragment or ''}"
                else:
                    value = f"{path}{'?' + resolved.query if resolved.query else ''}{'#' + resolved.fragment if resolved.fragment else ''}"
            rewritten.append(f' {key}="{html.escape(value, quote=True)}"' if value is not None else f" {key}")
        self.output.append(f"<{tag}{''.join(rewritten)}>")

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.handle_starttag(tag, attrs)
        self.output[-1] = self.output[-1][:-1] + " />"

    def handle_endtag(self, tag: str) -> None:
        self.output.append(f"</{tag}>")

    def handle_data(self, data: str) -> None:
        self.output.append(data)

    def handle_entityref(self, name: str) -> None:
        self.output.append(f"&{name};")

    def handle_charref(self, name: str) -> None:
        self.output.append(f"&#{name};")

    def handle_comment(self, data: str) -> None:
        self.output.append(f"<!--{data}-->")


def render_markdown(source: str, filename: str) -> str:
    expressions: list[str] = []

    def protect_tex(match: re.Match[str]) -> str:
        expressions.append(match.group(0))
        return f"BOSCOMATHTOKEN{len(expressions) - 1}END"

    protected_source = TEX_PATTERN.sub(protect_tex, source)
    body, footnotes = render_footnotes(protected_source)
    rendered = MARKDOWN.render(body)

    for note in footnotes:
        number = int(note["number"])
        references = note["references"]
        assert isinstance(references, list)
        for index, placeholder in enumerate(references, start=1):
            reference = (
                f'<sup class="footnote-ref" id="fnref-{number}-{index}">'
                f'<a href="#fn-{number}" aria-label="Footnote {number}">[{number}]</a></sup>'
            )
            rendered = rendered.replace(str(placeholder), reference)

        backrefs = " ".join(
            f'<a class="footnote-backref" href="#fnref-{number}-{index}" aria-label="Back to reference">↩</a>'
            for index, _ in enumerate(references, start=1)
        )
        footnote_html = (
            f'<section class="footnotes" aria-label="Footnotes"><hr><ol><li id="fn-{number}">'
            f'{MARKDOWN.render(str(note["content"]))}<span class="footnote-backrefs">{backrefs}</span>'
            "</li></ol></section>"
        )
        rendered += footnote_html

    for index, expression in enumerate(expressions):
        rendered = rendered.replace(f"BOSCOMATHTOKEN{index}END", html.escape(expression, quote=False))

    rewriter = MarkdownURLRewriter(filename)
    rewriter.feed(rendered)
    return "".join(rewriter.output)


def render_route(template: str, slug: str, metadata: dict[str, str], markdown_source: str) -> str:
    route = f"/posts/{slug}/"
    canonical = f"{SITE_URL}{route}" if SITE_URL else f"posts/{slug}/"
    post_date = date.fromisoformat(metadata["date"])
    date_label = f"{post_date.strftime('%b')} {post_date.day}, {post_date.year}".upper()
    title = metadata["title"]
    summary = metadata["summary"]
    safe_title = html.escape(title, quote=True)
    safe_summary = html.escape(summary, quote=True)
    cover = metadata.get("cover", "")
    if cover and not (cover.startswith("https://") or (cover.startswith("/") and not cover.startswith("//"))):
        raise ValueError(f"{slug}.md cover must be an HTTPS or root-relative URL")

    page = template.replace(
        '    <meta charset="utf-8" />',
        '    <meta charset="utf-8" />\n    <base href="../../" />',
        1,
    )
    page = page.replace("<title>Post — Bosco Barros</title>", f"<title>{safe_title} — Bosco Barros</title>", 1)
    page = page.replace(
        'content="A post by Bosco Barros on software development."',
        f'content="{safe_summary}"',
        1,
    )
    page = page.replace('href="posts/"', f'href="{html.escape(canonical, quote=True)}"', 1)
    page = page.replace('content="Post — Bosco Barros"', f'content="{safe_title}"', 1)
    page = page.replace(
        'content="A post by Bosco Barros on software development."',
        f'content="{safe_summary}"',
        1,
    )
    page = page.replace(
        '<meta name="twitter:title" content="Post — Bosco Barros" />',
        f'<meta name="twitter:title" content="{safe_title}" />',
        1,
    )
    page = page.replace(
        '<meta name="twitter:description" content="A post by Bosco Barros on software development." />',
        f'<meta name="twitter:description" content="{safe_summary}" />',
        1,
    )
    page = page.replace(
        "<!--ARTICLE_PUBLISHED_TIME-->",
        f'<meta property="article:published_time" content="{metadata["date"]}" />',
        1,
    )
    page = page.replace("<!--OG_URL_META-->", "", 1)
    page = page.replace('data-post-slug=""', f'data-post-slug="{html.escape(slug, quote=True)}"', 1)
    page = page.replace(
        '<time class="eyebrow" data-article-date datetime="">Loading date</time>',
        f'<time class="eyebrow" data-article-date datetime="{metadata["date"]}">{date_label}</time>',
        1,
    )
    page = page.replace(
        '<h1 data-article-title>Post title</h1>',
        f'<h1 data-article-title>{safe_title}</h1>',
        1,
    )
    page = page.replace(
        '<p class="article-deck" data-article-summary>Post summary</p>',
        f'<p class="article-deck" data-article-summary>{safe_summary}</p>',
        1,
    )
    cover_html = ""
    if cover:
        safe_cover = html.escape(cover, quote=True)
        safe_alt = html.escape(metadata.get("coverAlt", title), quote=True)
        caption = metadata.get("coverCaption", "")
        caption_html = f'<figcaption data-article-cover-caption>{html.escape(caption)}</figcaption>' if caption else ""
        cover_html = (
            '<figure class="article-cover" data-article-cover>'
            f'<img data-article-cover-image src="{safe_cover}" alt="{safe_alt}" loading="eager" fetchpriority="high" />'
            f'{caption_html}</figure>'
        )
    page = page.replace("<!--POST_COVER-->", cover_html, 1)
    static_body = render_markdown(markdown_source, f"{slug}.md")
    page = page.replace(
        '<div class="article-body" data-article-body></div>',
        f'<div class="article-body" data-article-body>{static_body}</div>',
        1,
    )
    page = set_site_metadata(page, route, cover or SOCIAL_IMAGE, metadata.get("coverAlt", ""))

    structured_data = {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        "headline": title,
        "description": summary,
        "datePublished": metadata["date"],
        "author": {"@type": "Person", "name": "Bosco Barros"},
    }
    if SITE_URL:
        structured_data["mainEntityOfPage"] = f"{SITE_URL}{route}"
        if cover:
            structured_data["image"] = cover if cover.startswith("https://") else f"{SITE_URL}{cover}"
    json_ld = json.dumps(structured_data, ensure_ascii=False).replace("<", "\\u003c")
    page = page.replace('<script type="application/ld+json">{}</script>', f'<script type="application/ld+json">{json_ld}</script>', 1)
    return page


def set_site_metadata(page: str, path: str, image_path: str = SOCIAL_IMAGE, image_alt: str = "") -> str:
    marker = re.compile(r"<!--SITE_URL_META_START-->[\s\S]*?<!--SITE_URL_META_END-->")
    if SITE_URL:
        absolute_url = f"{SITE_URL}{path}"
        image_url = image_path if image_path.startswith("https://") else f"{SITE_URL}{image_path}"
        safe_image_alt = html.escape(image_alt or "Minimal abstract artwork in charcoal and muted terracotta.", quote=True)
        metadata = (
            f'<meta property="og:url" content="{html.escape(absolute_url, quote=True)}" />'
            f'<meta property="og:image" content="{html.escape(image_url, quote=True)}" />'
            f'<meta property="og:image:alt" content="{safe_image_alt}" />'
            f'<meta name="twitter:image" content="{html.escape(image_url, quote=True)}" />'
        )
        page = re.sub(
            r'<link rel="canonical" href="[^"]+" />',
            f'<link rel="canonical" href="{html.escape(absolute_url, quote=True)}" />',
            page,
            count=1,
        )
        page = page.replace('<meta name="twitter:card" content="summary" />', '<meta name="twitter:card" content="summary_large_image" />', 1)
    else:
        metadata = ""
    return marker.sub(f"<!--SITE_URL_META_START-->{metadata}<!--SITE_URL_META_END-->", page, count=1)


def main() -> None:
    # No prescience required: static routes follow the post manifest.
    if SITE_URL and not re.match(r"^https?://", SITE_URL):
        raise ValueError("SITE_URL must start with https:// or http://")

    filenames = json.loads(POSTS_INDEX.read_text(encoding="utf-8"))
    template = POST_TEMPLATE.read_text(encoding="utf-8")
    sitemap_urls = ["/", "/posts.html", "/contact.html"]

    for page_name, route in (("index.html", "/"), ("posts.html", "/posts.html"), ("contact.html", "/contact.html")):
        page_path = ROOT / page_name
        page = set_site_metadata(page_path.read_text(encoding="utf-8"), route)
        fallback_canonicals = {"index.html": "./", "posts.html": "posts.html", "contact.html": "contact.html"}
        canonical = f"{SITE_URL}{route}" if SITE_URL else fallback_canonicals[page_name]
        page = re.sub(
            r'<link rel="canonical" href="[^"]+" />',
            f'<link rel="canonical" href="{html.escape(canonical, quote=True)}" />',
            page,
            count=1,
        )
        page_path.write_text(page, encoding="utf-8")

    for filename in filenames:
        if not isinstance(filename, str) or not re.fullmatch(r"[a-z0-9-]+\.md", filename, re.IGNORECASE):
            raise ValueError(f"Invalid Markdown filename in {POSTS_INDEX.relative_to(ROOT)}: {filename!r}")
        source = POSTS_DIR / filename
        slug = source.stem
        metadata = read_metadata(source)
        route_dir = POSTS_DIR / slug
        route_dir.mkdir(parents=True, exist_ok=True)
        markdown_source = read_markdown_body(source)
        (route_dir / "index.html").write_text(
            render_route(template, slug, metadata, markdown_source), encoding="utf-8"
        )
        sitemap_urls.append(f"/posts/{slug}/")

    if SITE_URL:
        entries = "\n".join(
            f"  <url><loc>{xml_escape(SITE_URL + path)}</loc></url>" for path in sitemap_urls
        )
        (ROOT / "sitemap.xml").write_text(
            f'<?xml version="1.0" encoding="UTF-8"?>\n'
            f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{entries}\n</urlset>\n',
            encoding="utf-8",
        )
        (ROOT / "robots.txt").write_text(
            f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n",
            encoding="utf-8",
        )
    else:
        (ROOT / "robots.txt").write_text("User-agent: *\nAllow: /\n", encoding="utf-8")

    print(f"Generated {len(filenames)} clean post routes.")
    if not SITE_URL:
        print("Set SITE_URL before publishing to generate absolute canonical URLs and sitemap.xml.")


if __name__ == "__main__":
    main()
