import type { MarkdownInstance } from "astro"

import { dayOf } from "./site"

/**
 * The novel lives in `src/novel/` as one Markdown file per part, each with a frontmatter header:
 * `index.md` (book `title`, `tagline`), `prologue.md` (`title`), `volume-NN/index.md` (volume `title`),
 * `volume-NN/chapter-NN.md` (`title`, `chapter` number, `date` first published; `##` headings are its
 * sections), `codex/index.md` (`title`; body is the note), `codex/world.md` (`title`, `label`), and
 * `codex/characters/NN-name.md` (`name`, `affinity`; body is an optional `*epithet*` paragraph, then
 * `label：value` fields and free remarks). Folder names order the volumes and file names the characters;
 * the `chapter` number orders chapters.
 */
type Part = MarkdownInstance<Record<string, unknown>>

const parts = import.meta.glob<Part>("../novel/**/*.md", { eager: true })

interface Block {
  level: number
  title: string
  html: string
  children: Block[]
}

export interface ChapterSection {
  title: string
  html: string
}

export interface Chapter {
  /** `v<volume>-ch<NN>`, also the chapter's deep-link hash on `/novel`. */
  id: string
  /** `v<volume>`, shared by the volume's chapters. */
  volumeId: string
  /** The volume's title. */
  volume: string
  /** Two-digit place within the volume. */
  numeral: string
  number: string
  name: string
  /** The day it was first published, `YYYY-MM-DD`. */
  date: string
  html: string
  sections: ChapterSection[]
  /** The chapter's first sentence, shown in the contents overview. */
  excerpt: string
  /** Characters of text, whitespace excluded. */
  length: number
}

export interface Volume {
  /** `v<volume>` */
  id: string
  title: string
  chapters: Chapter[]
}

export interface CharacterField {
  label: string
  html: string
  /** Short values share a grid row; long ones span the card. */
  short: boolean
}

export interface Character {
  id: string
  affinity: string
  name: string
  latinName?: string
  epithet?: string
  fields: CharacterField[]
  remarks: string[]
}

const headingPattern = /<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/g
const paragraphPattern = /<p>([\s\S]*?)<\/p>/g
const entities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
  "#x27": "'",
}

const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|#x27);/g, (_, name: string) => entities[name])
    .trim()

/** The first sentence of the first paragraph, its closing quote included. */
const firstSentence = (html: string) => {
  const paragraph = textOf(html.match(/<p>([\s\S]*?)<\/p>/)?.[1] ?? "")
  return paragraph.match(/^[\s\S]*?[。！？…]+[”」』"]?/)?.[0] ?? paragraph
}

const lengthOf = (html: string) => textOf(html).replace(/\s/g, "").length

/** Nests the compiled draft by heading level (h1 → h3); text before a heading belongs to its parent. */
function outline(html: string) {
  const root: Block = { level: 0, title: "", html: "", children: [] }
  const stack = [root]
  let cursor = 0
  for (const match of html.matchAll(headingPattern)) {
    stack[stack.length - 1].html += html.slice(cursor, match.index)
    cursor = match.index + match[0].length
    const level = Number(match[1])
    while (stack[stack.length - 1].level >= level) stack.pop()
    const block: Block = { level, title: textOf(match[2]), html: "", children: [] }
    stack[stack.length - 1].children.push(block)
    stack.push(block)
  }
  stack[stack.length - 1].html += html.slice(cursor)
  return root
}

/** Build-time guard: a missing file or header field must fail the build, not ship an empty panel. */
function ensure<T>(value: T | undefined, description: string): T {
  if (value === undefined || value === "")
    throw new Error(`Novel content in src/novel/ is missing ${description}.`)
  return value
}

const part = (path: string) => ensure(parts[`../novel/${path}`], `\`${path}\``)

const field = (file: Part, name: string) => {
  const value = file.frontmatter[name]
  return ensure(
    value === undefined ? undefined : String(value),
    `\`${name}\` in the header of ${file.file}`,
  )
}

async function parseCharacter(file: Part): Promise<Character> {
  const name = field(file, "name")
  const affinity = field(file, "affinity")
  const fields: CharacterField[] = []
  const remarks: string[] = []
  let epithet: string | undefined

  for (const [, inner] of (await file.compiledContent()).matchAll(paragraphPattern)) {
    const text = textOf(inner)
    const field = text.match(/^([^：:]{1,12})[：:]\s*([\s\S]+)$/)
    if (!epithet && fields.length === 0 && /^<em>[\s\S]*<\/em>$/.test(inner.trim())) {
      epithet = inner
    } else if (field) {
      const value = inner.replace(/^[^：:<]{1,12}[：:]\s*/, "")
      fields.push({ label: field[1].trim(), html: value, short: textOf(value).length <= 14 })
    } else {
      remarks.push(inner)
    }
  }

  const fullName = fields.find((field) => field.label === "姓名")
  const latinName = fullName
    ? textOf(fullName.html).match(/[（(]\s*([A-Za-z][A-Za-z\s'-]*)\s*[)）]/)?.[1]
    : undefined
  return {
    id: `character-${(latinName ?? name).toLowerCase().replace(/[^a-z0-9\p{Script=Han}]+/gu, "-")}`,
    affinity,
    name,
    latinName,
    epithet,
    fields: fields.filter((field) => field !== fullName),
    remarks,
  }
}

const book = part("index.md")
export const title = field(book, "title")
export const tagline = field(book, "tagline")

const prologueFile = part("prologue.md")
const prologueHtml = await prologueFile.compiledContent()
export const prologue = {
  title: field(prologueFile, "title"),
  html: prologueHtml,
  excerpt: firstSentence(prologueHtml),
  length: lengthOf(prologueHtml),
}

const publishedOn = (file: Part) => {
  const date = dayOf(file.frontmatter.date)
  return ensure(
    Number.isFinite(Date.parse(date)) ? date : undefined,
    `a valid \`date\` in the header of ${file.file}`,
  )
}

export const chapters: Chapter[] = await Promise.all(
  Object.entries(parts)
    .flatMap(([path, file]) => {
      const folder = path.match(/\/volume-(\d+)\/chapter-[^/]+\.md$/)?.[1]
      return folder ? [{ folder, chapter: Number(field(file, "chapter")), file }] : []
    })
    .sort((a, b) => Number(a.folder) - Number(b.folder) || a.chapter - b.chapter)
    .map(async ({ folder, chapter, file }) => {
      const numeral = String(chapter).padStart(2, "0")
      const volumeId = `v${Number(folder)}`
      const html = await file.compiledContent()
      const body = outline(html)
      return {
        id: `${volumeId}-ch${numeral}`,
        volumeId,
        volume: field(part(`volume-${folder}/index.md`), "title"),
        numeral,
        number: `Chapter ${numeral}`,
        name: field(file, "title"),
        date: publishedOn(file),
        html: body.html,
        sections: body.children.map((section) => ({ title: section.title, html: section.html })),
        excerpt: firstSentence(html),
        length: lengthOf(html),
      }
    }),
)

if (chapters.length === 0)
  throw new Error("Novel content in src/novel/ has no `volume-NN/chapter-NN.md` file.")

/** In reading order; a volume without chapters is not listed. */
export const volumes: Volume[] = [...new Set(chapters.map((chapter) => chapter.volumeId))].map(
  (id) => {
    const own = chapters.filter((chapter) => chapter.volumeId === id)
    return { id, title: own[0].volume, chapters: own }
  },
)

const codexFile = part("codex/index.md")
const worldFile = part("codex/world.md")

export const codex = {
  title: field(codexFile, "title"),
  note: await codexFile.compiledContent(),
  characters: await Promise.all(
    Object.entries(parts)
      .filter(([path]) => path.includes("/codex/characters/"))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, file]) => parseCharacter(file)),
  ),
}

const worldHtml = await worldFile.compiledContent()
export const world = {
  title: field(worldFile, "title"),
  label: field(worldFile, "label"),
  html: worldHtml,
  excerpt: firstSentence(worldHtml),
}
