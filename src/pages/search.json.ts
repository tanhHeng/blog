import type { APIRoute, MarkdownInstance } from "astro"

import * as about from "../lib/about"
import { articles } from "../lib/articles"
import { chapters, codex, prologue, tagline, title as bookTitle, world } from "../lib/novel"
import { motto } from "../lib/pageTransitions"
import type { SearchDoc, SearchSection } from "../lib/search"

// The site search index (`src/lib/search.ts`), built once with the site. Documents are listed in the order the
// palette shows them with an empty query: pages, articles newest first, then the novel in reading order.

const modules = import.meta.glob<MarkdownInstance<Record<string, unknown>>>("./articles/*.md", {
  eager: true,
})

const named: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
}

/**
 * Plain text of compiled HTML: code blocks are left out, block boundaries become spaces, entities are decoded,
 * whitespace collapses.
 */
const textOf = (html: string) =>
  html
    .replace(/<(script|style|pre)\b[\s\S]*?<\/\1>/g, " ")
    .replace(
      /<\/?(?:p|div|li|ul|ol|h[1-6]|blockquote|tr|td|th|figure|figcaption|br|hr|section|table|dt|dd)\b[^>]*>/g,
      " ",
    )
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
      if (name[0] !== "#") return named[name.toLowerCase()] ?? entity
      return String.fromCodePoint(
        name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : Number(name.slice(1)),
      )
    })
    .replace(/\s+/g, " ")
    .trim()

/**
 * Splits an article at its h2–h4 headings; each section links to its heading's id. The footnotes' generated
 * heading is no words of the article's, so theirs goes unlabelled.
 */
function articleSections(html: string): SearchSection[] {
  const sections: SearchSection[] = []
  const heading = /<h([2-4])\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/g
  let from = 0
  let current: Omit<SearchSection, "text"> = {}
  const close = (end: number) => {
    const text = textOf(html.slice(from, end))
    if (text || current.label) sections.push({ ...current, text })
  }
  for (const match of html.matchAll(heading)) {
    close(match.index)
    const id = textOf(match[2])
    const label = id === "footnote-label" ? undefined : textOf(match[3])
    current = { label, hash: id, start: id }
    from = match.index + match[0].length
  }
  close(html.length)
  return sections
}

export const GET: APIRoute = async () => {
  const pages: SearchDoc[] = [
    {
      kind: "page",
      url: "/",
      title: "TANH.MOE",
      kicker: "Home",
      sections: [{ text: "Life is Piano. You are Pianist." }],
    },
    {
      kind: "page",
      url: "/about",
      title: "关于我",
      kicker: "About",
      scope: ".about-page",
      sections: [
        {
          text: [
            motto,
            about.greeting,
            about.description,
            ...about.profile.map(({ term, detail }) => `${term} ${detail}`),
          ].join(" "),
        },
        {
          label: "项目",
          hash: "about-doing",
          start: "about-doing",
          text: about.doing
            .map(({ verb, name, mark, text }) => `${verb} ${name} ${mark} ${text}`)
            .join(" "),
        },
        {
          label: "技术栈",
          hash: "about-skills",
          start: "about-skills",
          text: [
            ...about.skills.map(({ group, items }) => `${group} ${items.join(" ")}`),
            about.skillsNote,
          ].join(" "),
        },
        {
          label: "精选项目",
          hash: "about-projects",
          start: "about-projects",
          text: about.projects.map(({ name, kind, text }) => `${name} ${kind} ${text}`).join(" "),
        },
        {
          label: "联系",
          hash: "about-contact",
          start: "about-contact",
          text: [
            about.contactNote,
            ...about.contacts.map(({ label, value }) => `${label} ${value}`),
          ].join(" "),
        },
      ],
    },
    {
      kind: "page",
      url: "/articles",
      title: "Archive",
      kicker: "Articles",
      sections: [
        {
          text: `${articles.length} ${articles.length === 1 ? "article" : "articles"} · ${[
            ...new Set(articles.flatMap((article) => [...article.tags.values()])),
          ].join(" ")}`,
        },
      ],
    },
    {
      kind: "page",
      url: "/novel",
      title: bookTitle,
      kicker: "Novel",
      sections: [{ text: tagline }],
    },
  ]

  const byUrl = new Map(Object.values(modules).map((module) => [module.url, module]))
  const articleDocs = await Promise.all(
    articles.map(async (article): Promise<SearchDoc> => {
      const module = byUrl.get(article.url)
      const html = module ? await module.compiledContent() : ""
      return {
        kind: "article",
        url: article.url,
        title: article.title,
        kicker: article.date.replaceAll("-", "."),
        tags: [...article.tags.values()],
        scope: ".article-body",
        sections: [
          ...(article.description ? [{ text: article.description }] : []),
          ...articleSections(html),
        ],
      }
    }),
  )

  const novelDocs: SearchDoc[] = [
    {
      kind: "novel",
      url: "/novel#prologue",
      title: prologue.title,
      kicker: `${bookTitle} · Prologue`,
      scope: "#panel-prologue .prologue-prose",
      sections: [{ text: textOf(prologue.html) }],
    },
    ...chapters.map((chapter): SearchDoc => ({
      kind: "novel",
      url: `/novel#${chapter.id}`,
      title: chapter.name,
      kicker: `${chapter.volume} · ${chapter.number}`,
      scope: `[data-chapter="${chapter.id}"]`,
      sections: [
        { text: textOf(chapter.html) },
        ...chapter.sections.map((section, index) => ({
          label: section.title,
          start: `${chapter.id}-s${index + 1}`,
          text: textOf(section.html),
        })),
      ].filter((section) => section.text),
    })),
    ...codex.characters.map((character): SearchDoc => ({
      kind: "novel",
      url: "/novel#codex",
      title: character.latinName ? `${character.name} ${character.latinName}` : character.name,
      kicker: `${codex.title} · ${character.affinity}`,
      scope: `#${character.id}`,
      sections: [
        {
          text: [
            character.epithet ? textOf(character.epithet) : "",
            ...character.fields.map((field) => `${field.label}：${textOf(field.html)}`),
            ...character.remarks.map(textOf),
          ]
            .filter(Boolean)
            .join(" "),
        },
      ],
    })),
    {
      kind: "novel",
      url: "/novel#world",
      title: world.title,
      kicker: `${bookTitle} · ${world.label}`,
      scope: "#panel-world .panel-body",
      sections: [{ text: textOf(world.html) }],
    },
  ]

  return new Response(JSON.stringify([...pages, ...articleDocs, ...novelDocs]), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  })
}
