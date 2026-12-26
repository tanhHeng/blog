/** Identity shared by the feed, page metadata, and structured data. */
export const siteName = "TANH.MOE"
export const siteDescription =
  "tanh丶桁的个人博客，记录写作、技术思考与日常，并连载小说《Flowe_orld》。"

/** The author as a schema.org `Person`. */
export const author = {
  "@type": "Person",
  name: "tanh_Heng",
  alternateName: "tanh丶桁",
  url: "https://tanh.moe/",
  sameAs: ["https://github.com/tanhHeng"],
}

/**
 * The canonical address of a page path. Pages are served with a trailing slash; without one the host
 * redirects. Append any fragment to the result, not to `path`.
 */
export const pageUrl = (path: string) =>
  new URL(path.replace(/\/*$/, "/"), import.meta.env.SITE).href

/** The `YYYY-MM-DD` day of a frontmatter date, which YAML may have parsed into a `Date`; empty for anything else. */
export const dayOf = (value: unknown) => {
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return typeof value === "string" ? value.slice(0, 10) : ""
}
