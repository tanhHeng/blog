import { readdirSync, readFileSync } from "node:fs"

import cloudflare from "@astrojs/cloudflare"
import { satteri } from "@astrojs/markdown-satteri"
import react from "@astrojs/react"
import sitemap from "@astrojs/sitemap"
import { defineConfig, envField } from "astro/config"

import { figureCaptions } from "./src/lib/figureCaptions.ts"

// Articles whose frontmatter says `noindex: true` stay out of the sitemap. Read from disk: the config cannot
// import article modules.
const articlesDir = new URL("./src/pages/articles/", import.meta.url)
const unlisted = readdirSync(articlesDir)
  .filter((name) => name.endsWith(".md"))
  .filter((name) => {
    const header = readFileSync(new URL(name, articlesDir), "utf8").split(/^---\s*$/m)[1] ?? ""
    return /^noindex:\s*true\s*$/m.test(header)
  })
  .map((name) => `/articles/${name.slice(0, -3)}/`)

// https://astro.build/config
export default defineConfig({
  // Canonical links, the feed, and the sitemap are built from this address.
  site: "https://tanh.moe",
  integrations: [
    react(),
    sitemap({ filter: (page) => !unlisted.includes(new URL(page).pathname) }),
  ],
  env: {
    schema: {
      // Optional, read at build time by `src/lib/github.ts` to raise GitHub's API rate limit.
      GITHUB_TOKEN: envField.string({ context: "server", access: "secret", optional: true }),
    },
  },
  markdown: {
    // Token colours come from `--astro-code-*` variables set by `ArticleLayout.astro`, so code blocks
    // follow the site palette instead of a bundled editor theme.
    shikiConfig: { theme: "css-variables" },
    processor: satteri({ hastPlugins: [figureCaptions] }),
  },
  adapter: cloudflare({
    imageService: "passthrough",
  }),
})
