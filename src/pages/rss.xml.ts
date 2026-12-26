import rss from "@astrojs/rss"
import type { APIRoute } from "astro"

import { articles } from "../lib/articles"
import { chapters, title as bookTitle } from "../lib/novel"
import { pageUrl, siteDescription, siteName } from "../lib/site"

// Links are absolute because the package adds a trailing slash to relative ones, after the fragment too,
// which would break the novel's chapter links. A link is also the entry's identity: changing one makes
// readers show the entry again.
const entries = [
  ...articles
    .filter((article) => !article.noindex)
    .map((article) => ({
      title: article.title,
      link: pageUrl(article.url),
      pubDate: new Date(article.timestamp),
      description: article.description,
      categories: ["文章", ...article.tags.values()],
    })),
  // Later chapters first, which the stable sort keeps for chapters of one day.
  ...chapters.toReversed().map((chapter) => ({
    title: `${bookTitle} · ${chapter.volume} · ${chapter.name}`,
    link: `${pageUrl("/novel")}#${chapter.id}`,
    pubDate: new Date(chapter.date),
    description: chapter.excerpt,
    categories: ["小说", bookTitle],
  })),
].sort((a, b) => b.pubDate.getTime() - a.pubDate.getTime())

export const GET: APIRoute = () =>
  rss({
    title: siteName,
    description: siteDescription,
    site: pageUrl("/"),
    items: entries,
    xmlns: { atom: "http://www.w3.org/2005/Atom" },
    customData: `<language>zh-CN</language><atom:link href="${pageUrl("/")}rss.xml" rel="self" type="application/rss+xml"/>`,
  })
