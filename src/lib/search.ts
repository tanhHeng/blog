import { navigate } from "astro:transitions/client"

import type { PageScope } from "./pageLifecycle"

// Site search: the index is `/search.json` (built by `src/pages/search.json.ts`), fetched once on first use.
// Matching is plain case-insensitive substring search, which suits Chinese text without a segmenter.
// `bindResultList` drives a query input and its result list, styled by `src/styles/search.scss`. A result
// opened with a query leaves an arrival note, so the destination page (`arriveFromSearch`, run by
// `BaseLayout.astro`) scrolls to the first match and marks every match with the `search-hit` highlight.

export interface SearchSection {
  /** Heading of the section, matched like its text. */
  label?: string
  /** URL fragment of the section; the result links straight to it. */
  hash?: string
  /** Element id on the destination page where the arrival looks for the first match. */
  start?: string
  text: string
}

export interface SearchDoc {
  kind: "page" | "article" | "novel"
  url: string
  title: string
  kicker: string
  tags?: string[]
  /** Selector of the destination element whose text the arrival highlight searches. */
  scope?: string
  sections: SearchSection[]
}

export interface SearchHit {
  doc: SearchDoc
  url: string
  kicker: string
  snippet: string
  /** Element id where the arrival starts looking: the matched section's. */
  start?: string
}

interface Arrival {
  path: string
  scope: string
  start?: string
  terms: string[]
}

interface Prepared {
  doc: SearchDoc
  title: string
  kicker: string
  tags: string
  bodies: string[]
}

let index: Promise<Prepared[]> | undefined

function loadIndex() {
  index ??= fetch("/search.json")
    .then((response) => {
      if (!response.ok) throw new Error(`Search index: HTTP ${response.status}`)
      return response.json() as Promise<SearchDoc[]>
    })
    .then((docs) =>
      docs.map((doc) => ({
        doc,
        title: doc.title.toLowerCase(),
        kicker: doc.kicker.toLowerCase(),
        tags: (doc.tags ?? []).join(" ").toLowerCase(),
        bodies: doc.sections.map((section) =>
          `${section.label ?? ""} ${section.text}`.toLowerCase(),
        ),
      })),
    )
    .catch((error: unknown) => {
      index = undefined
      throw error
    })
  return index
}

/** Fetches the index ahead of the first search, on a hint that one is coming. A failure is retried on use. */
export const warmIndex = () => void loadIndex().catch(() => undefined)

export const termsOf = (query: string) => [
  ...new Set(query.toLowerCase().split(/\s+/).filter(Boolean)),
]

const count = (text: string, term: string, cap: number) => {
  let found = 0
  for (
    let at = text.indexOf(term);
    at >= 0 && found < cap;
    at = text.indexOf(term, at + term.length)
  )
    found += 1
  return found
}

const SNIPPET_LENGTH = 88
const SNIPPET_LEAD = 20

/** A window of `text` around the first match, with ellipses where it is cut. */
function excerpt(text: string, terms: string[]) {
  const lower = text.toLowerCase()
  const first = Math.min(
    ...terms.map((term) => lower.indexOf(term)).filter((at) => at >= 0),
    Infinity,
  )
  let start = Number.isFinite(first) ? Math.max(0, first - SNIPPET_LEAD) : 0
  // Latin text starts on a word: skip ahead to the next space when one is near.
  if (start > 0) {
    const space = text.slice(start, first).search(/\s/)
    if (space >= 0) start += space + 1
  }
  const end = Math.min(text.length, start + SNIPPET_LENGTH)
  return `${start > 0 ? "…" : ""}${text.slice(start, end).trim()}${end < text.length ? "…" : ""}`
}

/**
 * Ranks the documents for `terms`. Every term must match somewhere unless `any`, where documents matching more
 * terms rank first. A title match weighs most, then tags, the kicker, and up to five matches in the text.
 */
function rank(prepared: Prepared[], terms: string[], any: boolean, limit: number): SearchHit[] {
  const scored: { hit: SearchHit; matched: number; score: number }[] = []
  for (const entry of prepared) {
    let matched = 0
    let score = 0
    let rejected = false
    for (const term of terms) {
      let termScore = 0
      if (entry.title.includes(term)) termScore += entry.title.startsWith(term) ? 14 : 10
      if (entry.tags.includes(term)) termScore += 6
      if (entry.kicker.includes(term)) termScore += 3
      let found = 0
      for (const body of entry.bodies) found += count(body, term, 5 - found)
      termScore += found
      if (termScore > 0) matched += 1
      else if (!any) {
        rejected = true
        break
      }
      score += termScore
    }
    if (rejected || matched === 0) continue

    // The section with the most matches gives the snippet and, for articles, the link's fragment.
    let best = -1
    let bestFound = 0
    entry.bodies.forEach((body, at) => {
      const found = terms.reduce((sum, term) => sum + count(body, term, 20), 0)
      if (found > bestFound) {
        best = at
        bestFound = found
      }
    })
    const { doc } = entry
    const section = doc.sections[best]
    const snippetSource = section ?? doc.sections.find((candidate) => candidate.text)
    scored.push({
      hit: {
        doc,
        url: section?.hash ? `${doc.url}#${section.hash}` : doc.url,
        kicker: section?.label ? `${doc.kicker} · ${section.label}` : doc.kicker,
        snippet: snippetSource ? excerpt(snippetSource.text, terms) : "",
        start: section?.start,
      },
      matched,
      score,
    })
  }
  return scored
    .sort((a, b) => b.matched - a.matched || b.score - a.score)
    .slice(0, limit)
    .map(({ hit }) => hit)
}

/** Wraps every match of `terms` in `<mark>`. */
function marked(text: string, terms: string[]) {
  const fragment = document.createDocumentFragment()
  const lower = text.toLowerCase()
  const ranges: [number, number][] = []
  if (lower.length === text.length) {
    for (const term of terms) {
      for (let at = lower.indexOf(term); at >= 0; at = lower.indexOf(term, at + term.length)) {
        ranges.push([at, at + term.length])
      }
    }
  }
  ranges.sort((a, b) => a[0] - b[0])
  let cursor = 0
  for (const [from, to] of ranges) {
    if (to <= cursor) continue
    const begin = Math.max(from, cursor)
    if (begin > cursor) fragment.append(text.slice(cursor, begin))
    const mark = document.createElement("mark")
    mark.textContent = text.slice(begin, to)
    fragment.append(mark)
    cursor = to
  }
  fragment.append(text.slice(cursor))
  return fragment
}

// Arrival -------------------------------------------------------------------

const ARRIVAL_KEY = "search-arrival"
const HIGHLIGHT = "search-hit"
const ARRIVAL_FRAMES = 120

/**
 * Scrolls to the first match of `arrival.terms` inside its scope (after the `start` element when given) and
 * highlights every match there until the next press or key. Code blocks are passed over, as the index leaves
 * them out. Waits up to `ARRIVAL_FRAMES` frames for the scope to show, as a novel part opens its sheet after
 * the page loads; a scope in a hidden tab panel has its tab clicked once.
 */
function arrive(scope: PageScope, arrival: Arrival) {
  let frames = 0
  let revealed = false
  const attempt = () => {
    const root = document.querySelector<HTMLElement>(arrival.scope)
    if (!root) return
    const tabPanel = root.closest<HTMLElement>('[role="tabpanel"][hidden]')
    if (tabPanel && !revealed) {
      revealed = true
      document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(tabPanel.id)}"]`)?.click()
    }
    if (root.getClientRects().length === 0) {
      frames += 1
      if (frames < ARRIVAL_FRAMES) scope.frame(attempt)
      return
    }
    mark(scope, root, arrival)
  }
  scope.frame(attempt)
}

function mark(scope: PageScope, root: HTMLElement, arrival: Arrival) {
  const start = arrival.start ? document.getElementById(arrival.start) : null
  const ranges: Range[] = []
  let first: Range | undefined
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest("pre")) continue
    const text = node.textContent?.toLowerCase() ?? ""
    if (text.length !== (node.textContent?.length ?? 0)) continue
    const after =
      !start || (start.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    for (const term of arrival.terms) {
      for (let at = text.indexOf(term); at >= 0; at = text.indexOf(term, at + term.length)) {
        const range = document.createRange()
        range.setStart(node, at)
        range.setEnd(node, at + term.length)
        ranges.push(range)
        if (after && !first) first = range
      }
    }
  }
  first ??= ranges[0]
  if (!first) return
  first.startContainer.parentElement?.scrollIntoView({ block: "center", behavior: "instant" })
  if (!("highlights" in CSS)) return
  CSS.highlights.set(HIGHLIGHT, new Highlight(...ranges))
  const clear = () => CSS.highlights.delete(HIGHLIGHT)
  scope.listen(document, "pointerdown", clear, { once: true })
  scope.listen(document, "keydown", clear, { once: true })
  scope.cleanup(clear)
}

/** Plays a note left by a result opened on the previous page. Call once per page load. */
export function arriveFromSearch(scope: PageScope) {
  const note = sessionStorage.getItem(ARRIVAL_KEY)
  if (!note) return
  sessionStorage.removeItem(ARRIVAL_KEY)
  const arrival = JSON.parse(note) as Arrival
  if (arrival.path === location.pathname) arrive(scope, arrival)
}

/**
 * Goes to a result. A page that routes its own fragments (`[data-hash-routes]`, the novel) gets the new
 * fragment as a history entry plus a `popstate` it handles itself; on any other page the current page only
 * scrolls, to the match, the fragment, or the top; anything else navigates through the router, carrying
 * the arrival in session storage.
 */
function openHit(scope: PageScope, hit: SearchHit, terms: string[]) {
  const target = new URL(hit.url, location.href)
  const arrival: Arrival | undefined =
    terms.length > 0 && hit.doc.scope
      ? { path: target.pathname, scope: hit.doc.scope, start: hit.start, terms }
      : undefined
  if (target.pathname !== location.pathname) {
    if (arrival) sessionStorage.setItem(ARRIVAL_KEY, JSON.stringify(arrival))
    void navigate(target.href)
    return
  }
  if (document.querySelector("[data-hash-routes]")) {
    if (target.hash !== location.hash) {
      history.pushState(history.state, "", target.href)
      window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }))
    }
  } else if (!arrival) {
    const anchor = target.hash
      ? document.getElementById(decodeURIComponent(target.hash.slice(1)))
      : null
    if (anchor) anchor.scrollIntoView({ behavior: "smooth" })
    else window.scrollTo({ top: 0, behavior: "smooth" })
  }
  if (arrival) arrive(scope, arrival)
}

// Result list ---------------------------------------------------------------

// Codex characters share one URL, so a result is told apart by its title too.
const keyOf = (hit: SearchHit) => `${hit.url}\n${hit.doc.title}`

const groupNames: Record<SearchDoc["kind"], string> = {
  page: "Pages",
  article: "Articles",
  novel: "Novel",
}

/** The site-wide search's results for an empty query: every page, then the three latest articles. */
export const idleDocs = (docs: SearchDoc[]) => [
  ...docs.filter((doc) => doc.kind === "page"),
  ...docs.filter((doc) => doc.kind === "article").slice(0, 3),
]

export interface ResultListOptions {
  input: HTMLInputElement
  list: HTMLElement
  /** Receives the result count, or a loading / failure note. */
  status?: HTMLElement
  limit: number
  /** Heads each kind of result with its group name, groups ordered by their best result. */
  grouped?: boolean
  /** Results shown for an empty query, from the full document list. */
  idle?: (docs: SearchDoc[]) => SearchDoc[]
  /** Leaves the excerpts out of an empty query's results, which then read as a plain contents list. */
  brief?: boolean
  /** Whether a document may match only some of the terms. */
  any?: () => boolean
  /**
   * Runs when another result becomes the active one, and after every render. `landing` is the `scrollTop` the
   * list comes to rest at when keys picked the result: the list may still be gliding there.
   */
  onActive?: (landing?: number) => void
  /** Runs before a result opens. */
  onOpen?: () => void
}

export interface ResultList {
  /** Re-reads the input and renders. `fresh` (the list is just being shown) lets every result enter anew. */
  update(fresh?: boolean): void
}

/**
 * Keeps `--unfold` on `wrapper` at the height of its first child, so CSS can transition heights and positions
 * as the results open, grow, and shrink. The child must not take its height from the wrapper.
 */
export function trackUnfold(scope: PageScope, wrapper: HTMLElement) {
  const body = wrapper.firstElementChild
  if (!body) return
  const observer = new ResizeObserver(([entry]) => {
    wrapper.style.setProperty("--unfold", `${entry.borderBoxSize[0].blockSize}px`)
  })
  observer.observe(body)
  scope.observe(observer)
}

/**
 * Binds `input` to `list`. Arrow keys move the active result, Enter opens it (not while an IME composes);
 * a click opens a result through the router, a modified click is left to the browser. Results new to the
 * list carry `is-new` for their entrance.
 */
export function bindResultList(scope: PageScope, options: ResultListOptions): ResultList {
  const { input, list, status, limit } = options
  let hits: SearchHit[] = []
  let terms: string[] = []
  let active = -1
  let shown = new Set<string>()
  let version = 0
  const prefix = `${list.id || "search"}-hit`

  const stillness = window.matchMedia("(prefers-reduced-motion: reduce)")

  // Brings a result into view, gliding there or at once, and returns where the list comes to rest.
  const reveal = (item: HTMLElement, glides: boolean) => {
    const from = list.scrollTop
    item.scrollIntoView({ block: "nearest" })
    const landing = list.scrollTop
    if (glides && landing !== from && !stillness.matches) {
      list.scrollTop = from
      list.scrollTo({ top: landing, behavior: "smooth" })
    }
    return landing
  }

  // Pointing at a result half out of view must not scroll it away from under the pointer; only keys reveal. A
  // held key goes at once, as its glides would never catch up.
  const setActive = (next: number, by?: "key" | "held key") => {
    const items = list.querySelectorAll<HTMLElement>(".search-hit")
    active = items.length === 0 ? -1 : (next + items.length) % items.length
    items.forEach((item, at) => {
      item.classList.toggle("is-active", at === active)
      item.setAttribute("aria-selected", String(at === active))
    })
    const current = items[active]
    let landing: number | undefined
    if (current) {
      input.setAttribute("aria-activedescendant", current.id)
      if (by) landing = reveal(current, by === "key")
    } else input.removeAttribute("aria-activedescendant")
    options.onActive?.(landing)
  }

  const itemOf = (hit: SearchHit, at: number) => {
    const item = document.createElement("a")
    item.className = "search-hit"
    item.id = `${prefix}-${at}`
    item.href = hit.url
    item.setAttribute("role", "option")
    item.dataset.index = String(at)
    item.style.setProperty("--order", String(Math.min(at, 8)))
    if (!shown.has(keyOf(hit))) item.classList.add("is-new")
    const diamond = document.createElement("span")
    diamond.className = "hit-diamond"
    diamond.ariaHidden = "true"
    const kicker = document.createElement("span")
    kicker.className = "hit-kicker"
    kicker.textContent = hit.kicker
    const title = document.createElement("span")
    title.className = "hit-title"
    title.append(marked(hit.doc.title, terms))
    item.append(diamond, kicker, title)
    if (hit.snippet) {
      const snippet = document.createElement("span")
      snippet.className = "hit-snippet"
      snippet.append(marked(hit.snippet, terms))
      item.append(snippet)
    }
    return item
  }

  const render = () => {
    const ordered: SearchHit[] = []
    const groups = new Map<SearchDoc["kind"], SearchHit[]>()
    if (options.grouped) {
      for (const hit of hits) {
        if (!groups.has(hit.doc.kind)) groups.set(hit.doc.kind, [])
        groups.get(hit.doc.kind)!.push(hit)
      }
      for (const members of groups.values()) ordered.push(...members)
      hits = ordered
    }
    const fragment = document.createDocumentFragment()
    let at = 0
    if (options.grouped) {
      for (const [kind, members] of groups) {
        const group = document.createElement("div")
        group.className = "search-group"
        group.setAttribute("role", "group")
        group.setAttribute("aria-label", groupNames[kind])
        const heading = document.createElement("p")
        heading.className = "search-group-name"
        heading.ariaHidden = "true"
        heading.textContent = groupNames[kind]
        heading.style.setProperty("--order", String(Math.min(at, 8)))
        if (!members.some((hit) => shown.has(keyOf(hit)))) heading.classList.add("is-new")
        group.append(heading, ...members.map((hit) => itemOf(hit, at++)))
        fragment.append(group)
      }
    } else fragment.append(...hits.map((hit) => itemOf(hit, at++)))
    list.replaceChildren(fragment)
    list.scrollTop = 0
    shown = new Set(hits.map(keyOf))
    setActive(0)
  }

  const setStatus = (text: string) => {
    if (status) status.textContent = text
  }

  const update = (fresh = false) => {
    if (fresh) shown.clear()
    const current = ++version
    terms = termsOf(input.value)
    const pending = scope.timeout(() => setStatus("Loading…"), 150)
    loadIndex().then(
      (prepared) => {
        scope.clearTimeout(pending)
        if (current !== version) return
        if (terms.length === 0) {
          const docs = options.idle?.(prepared.map((entry) => entry.doc)) ?? []
          hits = docs.map((doc) => ({
            doc,
            url: doc.url,
            kicker: doc.kicker,
            snippet: options.brief
              ? ""
              : excerpt(doc.sections.find((section) => section.text)?.text ?? "", []),
          }))
          setStatus("")
        } else {
          hits = rank(prepared, terms, options.any?.() ?? false, limit)
          setStatus(hits.length === 1 ? "1 result" : `${hits.length} results`)
        }
        list.toggleAttribute("data-empty", terms.length > 0 && hits.length === 0)
        render()
      },
      () => {
        scope.clearTimeout(pending)
        if (current !== version) return
        hits = []
        render()
        setStatus("索引加载失败")
      },
    )
  }

  const open = (at: number) => {
    const hit = hits[at]
    if (!hit) return
    options.onOpen?.()
    openHit(scope, hit, terms)
  }

  scope.listen(input, "input", (event) => {
    if (!(event as InputEvent).isComposing) update()
  })
  scope.listen(input, "compositionend", () => update())
  scope.listen(input, "keydown", (event) => {
    // Safari sends the Enter that ends an IME composition with `isComposing` false but key code 229.
    if (event.isComposing || event.keyCode === 229) return
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      setActive(active + (event.key === "ArrowDown" ? 1 : -1), event.repeat ? "held key" : "key")
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault()
      open(active)
    }
  })
  scope.listen(list, "pointermove", (event) => {
    const item =
      event.target instanceof Element ? event.target.closest<HTMLElement>(".search-hit") : null
    if (item && Number(item.dataset.index) !== active) setActive(Number(item.dataset.index))
  })
  scope.listen(list, "click", (event) => {
    const item =
      event.target instanceof Element ? event.target.closest<HTMLElement>(".search-hit") : null
    if (
      !item ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return
    event.preventDefault()
    open(Number(item.dataset.index))
  })
  return { update }
}
