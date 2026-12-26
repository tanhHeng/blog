import cloudflare from "@astrojs/cloudflare"
import { satteri } from "@astrojs/markdown-satteri"
import react from "@astrojs/react"
import { defineConfig, envField } from "astro/config"

import { figureCaptions } from "./src/lib/figureCaptions.ts"

// https://astro.build/config
export default defineConfig({
  // The feed's links are built from this address.
  site: "https://tanh.moe",
  integrations: [react()],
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
