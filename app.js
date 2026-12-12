const POSTS_INDEX_URL = "posts/index.json";
const TEX_PATTERN = /\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$[^\n$]+\$/g;
const GOOGLE_ANALYTICS_ID = "G-ML9BRXPHHT";

function loadGoogleAnalytics() {
  if (!GOOGLE_ANALYTICS_ID || window.gtag) return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", GOOGLE_ANALYTICS_ID);

  const analyticsScript = document.createElement("script");
  analyticsScript.async = true;
  analyticsScript.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GOOGLE_ANALYTICS_ID)}`;
  document.head.append(analyticsScript);
}

loadGoogleAnalytics();

// Arrakis field note: the spice must flow, but post slugs stay on a short leash.
console.info("%cARRAKIS // DUNE", "color: #b7a16e; font-weight: bold;");
console.info("The spice must flow. Fear is the mind-killer.");

document.querySelectorAll("[data-year]").forEach((element) => {
  element.textContent = new Date().getFullYear();
});

function parseFrontMatterValue(value) {
  const trimmed = value.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replaceAll("''", "'");
  }
  return trimmed;
}

function parseMarkdownPost(markdown, file) {
  const frontMatter = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!frontMatter) {
    throw new Error(`${file} is missing YAML front matter.`);
  }

  const metadata = {};
  for (const line of frontMatter[1].split(/\r?\n/)) {
    const separator = line.indexOf(":");
    if (separator === -1) continue;
    const key = line.slice(0, separator).trim();
    metadata[key] = parseFrontMatterValue(line.slice(separator + 1));
  }

  if (!metadata.title || !metadata.date || !metadata.summary) {
    throw new Error(`${file} must define title, date, and summary in its front matter.`);
  }

  const date = new Date(`${metadata.date}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${file} has an invalid date. Use YYYY-MM-DD.`);
  }

  return {
    ...metadata,
    date: date.toISOString().slice(0, 10),
    file,
    slug: file.replace(/\.md$/i, ""),
    markdown: markdown.slice(frontMatter[0].length).trim()
  };
}

async function loadPosts() {
  const indexResponse = await fetch(POSTS_INDEX_URL);
  if (!indexResponse.ok) throw new Error(`Could not load ${POSTS_INDEX_URL}.`);

  const files = await indexResponse.json();
  if (!Array.isArray(files)) throw new Error(`${POSTS_INDEX_URL} must contain an array of Markdown filenames.`);

  const posts = await Promise.all(files.map(async (file) => {
    // Fremen mapmaking: only allow known-safe filenames to cross the desert.
    if (typeof file !== "string" || !/^[a-z0-9-]+\.md$/i.test(file)) {
      throw new Error(`Invalid post filename in ${POSTS_INDEX_URL}.`);
    }

    const response = await fetch(`posts/${encodeURIComponent(file)}`);
    if (!response.ok) throw new Error(`Could not load posts/${file}.`);
    return parseMarkdownPost(await response.text(), file);
  }));

  return posts.sort((a, b) => b.date.localeCompare(a.date));
}

function formatDate(date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(`${date}T00:00:00Z`));
}

function showLoadError(container, message) {
  const notice = document.createElement("p");
  notice.className = "load-error";
  notice.textContent = message;
  container.replaceChildren(notice);
}

function renderPostLists(posts) {
  document.querySelectorAll("[data-post-list]").forEach((container) => {
    const limit = Number.parseInt(container.dataset.limit, 10);
    const visiblePosts = Number.isInteger(limit) && limit > 0 ? posts.slice(0, limit) : posts;
    const headingTag = container.classList.contains("full-post-list") ? "h2" : "h3";
    const rows = visiblePosts.map((post) => {
      const link = document.createElement("a");
      link.className = "post-row";
      link.href = `posts/${encodeURIComponent(post.slug)}/`;

      const copy = document.createElement("div");
      const title = document.createElement(headingTag);
      title.textContent = post.title;
      const summary = document.createElement("p");
      summary.textContent = post.summary;
      copy.append(title, summary);

      const date = document.createElement("time");
      date.dateTime = post.date;
      date.textContent = formatDate(post.date);
      link.append(copy, date);
      return link;
    });
    container.replaceChildren(...rows);
  });
}

function resolveMarkdownUrls(container, post) {
  const markdownUrl = new URL(`posts/${post.file}`, document.baseURI);

  container.querySelectorAll("a[href], img[src], video[src], audio[src], source[src]").forEach((element) => {
    const attribute = element.hasAttribute("href") ? "href" : "src";
    const value = element.getAttribute(attribute);
    if (!value || /^(?:[a-z][a-z\d+.-]*:|\/\/|\/|#)/i.test(value)) return;

    try {
      const resolved = new URL(value, markdownUrl);
      if (element.tagName === "A" && /\.md$/i.test(resolved.pathname)) {
        const slug = resolved.pathname.split("/").pop().replace(/\.md$/i, "");
        element.setAttribute(attribute, `posts/${encodeURIComponent(slug)}/${resolved.hash}`);
      } else {
        element.setAttribute(attribute, resolved.href);
      }
    } catch {
      // Leave malformed author-provided URLs untouched; DOMPurify still sanitizes the output.
    }
  });
}

function renderFootnotes(markdown) {
  const definitions = new Map();
  const bodyLines = [];
  let currentDefinition = null;

  for (const line of markdown.split(/\r?\n/)) {
    const definition = line.match(/^\[\^([^\]]+)\]:[ \t]*(.*)$/);
    if (definition) {
      currentDefinition = definition[1];
      definitions.set(currentDefinition, definition[2]);
      continue;
    }

    if (currentDefinition && (/^(?: {2,}|\t)/.test(line) || line.trim() === "")) {
      const continuation = line.replace(/^(?: {2,}|\t)/, "");
      definitions.set(currentDefinition, `${definitions.get(currentDefinition)}\n${continuation}`);
      continue;
    }

    currentDefinition = null;
    bodyLines.push(line);
  }

  const footnotes = [...definitions.entries()].map(([key, content], index) => ({
    key,
    content: content.trim(),
    number: index + 1,
    references: []
  }));
  const byKey = new Map(footnotes.map((footnote) => [footnote.key, footnote]));
  let body = bodyLines.join("\n");

  body = body.replace(/\[\^([^\]]+)\]/g, (reference, key) => {
    const footnote = byKey.get(key);
    if (!footnote) return reference;
    const referenceNumber = footnote.references.length + 1;
    const placeholder = `BOSCOFOOTNOTEREF${footnote.number}X${referenceNumber}END`;
    footnote.references.push(placeholder);
    return placeholder;
  });

  return { body, footnotes };
}

function protectTex(markdown) {
  const expressions = [];
  const source = markdown.replace(TEX_PATTERN, (expression) => {
    const placeholder = `BOSCOMATHTOKEN${expressions.length}END`;
    expressions.push(expression);
    return placeholder;
  });
  return { source, expressions };
}

function restoreTex(container, expressions) {
  if (!expressions.length) return;
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) {
    if (walker.currentNode.nodeValue.includes("BOSCOMATHTOKEN")) textNodes.push(walker.currentNode);
  }
  textNodes.forEach((node) => {
    node.nodeValue = node.nodeValue.replace(/BOSCOMATHTOKEN(\d+)END/g, (placeholder, index) => {
      return expressions[Number(index)] || placeholder;
    });
  });
}

async function waitForMathJax() {
  if (!window.MathJax) return;
  const script = document.querySelector('script[src*="tex-chtml.js"]');
  if (!window.MathJax.typesetPromise && script && !window.mathJaxLoaded) {
    await new Promise((resolve) => {
      script.addEventListener("load", resolve, { once: true });
      script.addEventListener("error", resolve, { once: true });
    });
  }
  await window.MathJax.startup?.promise;
}

async function renderMarkdown(post, container) {
  if (!window.marked?.parse || !window.DOMPurify?.sanitize) {
    throw new Error("The Markdown renderer could not be loaded. Check your internet connection and reload the page.");
  }

  const protectedTex = protectTex(post.markdown);
  const { body, footnotes } = renderFootnotes(protectedTex.source);
  let html = window.marked.parse(body, { gfm: true, breaks: false });
  for (const footnote of footnotes) {
    for (const [index, placeholder] of footnote.references.entries()) {
      const referenceId = `fnref-${footnote.number}-${index + 1}`;
      const referenceHtml = `<sup class="footnote-ref" id="${referenceId}"><a href="#fn-${footnote.number}" aria-label="Footnote ${footnote.number}">[${footnote.number}]</a></sup>`;
      html = html.replace(placeholder, referenceHtml);
    }

    const backReferences = footnote.references.map((_, index) => {
      const referenceId = `fnref-${footnote.number}-${index + 1}`;
      return `<a class="footnote-backref" href="#${referenceId}" aria-label="Back to reference">↩</a>`;
    }).join(" ");
    html += `<section class="footnotes" aria-label="Footnotes"><hr><ol><li id="fn-${footnote.number}">${window.marked.parse(footnote.content, { gfm: true, breaks: false })}<span class="footnote-backrefs">${backReferences}</span></li></ol></section>`;
  }
  // Bene Gesserit discipline: sanitize before trusting rendered words.
  const safeHtml = window.DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
  container.innerHTML = safeHtml;
  restoreTex(container, protectedTex.expressions);
  resolveMarkdownUrls(container, post);

  const mermaidBlocks = [...container.querySelectorAll("pre code.language-mermaid")];
  if (window.mermaid && mermaidBlocks.length) {
    window.mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "dark" });
    const diagrams = mermaidBlocks.map((code) => {
      const diagram = document.createElement("div");
      diagram.className = "mermaid";
      diagram.textContent = code.textContent;
      code.closest("pre").replaceWith(diagram);
      return diagram;
    });
    try {
      await window.mermaid.run({ nodes: diagrams });
    } catch (error) {
      console.warn("A Mermaid diagram could not be rendered.", error);
    }
  }

  container.querySelectorAll("pre code:not(.language-mermaid)").forEach((code) => {
    window.hljs?.highlightElement(code);
  });

  await waitForMathJax();
  if (window.MathJax?.typesetPromise) {
    try {
      await window.MathJax.typesetPromise([container]);
    } catch (error) {
      console.warn("A math expression could not be rendered.", error);
    }
  }
}

async function renderArticle(posts) {
  const article = document.querySelector("[data-article]");
  if (!article) return;

  const pathSlug = window.location.pathname.match(/\/posts\/([a-z0-9-]+)\/?$/i)?.[1];
  const slug = article.dataset.postSlug || pathSlug || new URLSearchParams(window.location.search).get("slug");
  const post = posts.find((entry) => entry.slug === slug);
  if (!post) {
    window.location.replace("posts.html");
    return;
  }

  document.title = `${post.title} — Bosco Barros`;
  article.querySelector("[data-article-date]").textContent = formatDate(post.date).toUpperCase();
  article.querySelector("[data-article-date]").dateTime = post.date;
  article.querySelector("[data-article-title]").textContent = post.title;
  article.querySelector("[data-article-summary]").textContent = post.summary;
  configureArticleCover(article, post);

  const canonicalUrl = new URL(`posts/${post.slug}/`, document.baseURI).href;
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical) canonical.href = canonicalUrl;
  const description = document.querySelector('meta[name="description"]');
  if (description) description.content = post.summary;
  const openGraphTitle = document.querySelector('meta[property="og:title"]');
  if (openGraphTitle) openGraphTitle.content = post.title;
  const openGraphDescription = document.querySelector('meta[property="og:description"]');
  if (openGraphDescription) openGraphDescription.content = post.summary;
  const twitterTitle = document.querySelector('meta[name="twitter:title"]');
  if (twitterTitle) twitterTitle.content = post.title;
  const twitterDescription = document.querySelector('meta[name="twitter:description"]');
  if (twitterDescription) twitterDescription.content = post.summary;
  const publishedTime = document.querySelector('meta[property="article:published_time"]');
  if (publishedTime) publishedTime.content = post.date;
  const openGraphUrl = document.querySelector('meta[property="og:url"]');
  if (openGraphUrl) openGraphUrl.content = canonicalUrl;
  const structuredData = document.querySelector('script[type="application/ld+json"]');
  if (structuredData) {
    const articleData = {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: post.title,
      description: post.summary,
      datePublished: post.date,
      author: { "@type": "Person", name: "Bosco Barros" },
      mainEntityOfPage: canonicalUrl
    };
    if (post.cover) articleData.image = new URL(post.cover, new URL(`posts/${post.file}`, document.baseURI)).href;
    structuredData.textContent = JSON.stringify(articleData);
  }
  const openGraphImage = document.querySelector('meta[property="og:image"]');
  if (openGraphImage && post.cover) {
    openGraphImage.content = new URL(post.cover, new URL(`posts/${post.file}`, document.baseURI)).href;
  }
  const twitterImage = document.querySelector('meta[name="twitter:image"]');
  if (twitterImage && post.cover) {
    twitterImage.content = new URL(post.cover, new URL(`posts/${post.file}`, document.baseURI)).href;
  }

  try {
    await renderMarkdown(post, article.querySelector("[data-article-body]"));
  } catch (error) {
    console.error(error);
    const body = article.querySelector("[data-article-body]");
    if (!body.innerHTML.trim()) body.textContent = post.markdown;
    const notice = document.createElement("p");
    notice.className = "load-error";
    notice.textContent = "Some enhanced Markdown features could not be loaded.";
    body.append(notice);
  }
}

function configureArticleCover(article, post) {
  let figure = article.querySelector("[data-article-cover]");
  if (!post.cover) {
    if (figure) figure.hidden = true;
    return;
  }

  if (!figure) {
    figure = document.createElement("figure");
    figure.className = "article-cover";
    figure.dataset.articleCover = "";
    const image = document.createElement("img");
    image.dataset.articleCoverImage = "";
    image.loading = "eager";
    image.fetchPriority = "high";
    const caption = document.createElement("figcaption");
    caption.dataset.articleCoverCaption = "";
    figure.append(image, caption);
    article.insertBefore(figure, article.querySelector("[data-article-date]"));
  }

  const image = figure.querySelector("[data-article-cover-image]");
  image.src = new URL(post.cover, new URL(`posts/${post.file}`, document.baseURI)).href;
  image.alt = post.coverAlt || post.title;

  const caption = figure.querySelector("[data-article-cover-caption]");
  if (post.coverCaption) {
    caption.textContent = post.coverCaption;
    caption.hidden = false;
  } else {
    caption.hidden = true;
  }
  figure.hidden = false;
}

loadPosts()
  .then(async (posts) => {
    renderPostLists(posts);
    await renderArticle(posts);
  })
  .catch((error) => {
    console.error(error);
    document.querySelectorAll("[data-post-list]").forEach((container) => {
      showLoadError(container, "Posts could not be loaded. Please try again later.");
    });
    const body = document.querySelector("[data-article-body]");
    if (body && !body.innerHTML.trim()) showLoadError(body, "This post could not be loaded. Please try again later.");
  });
