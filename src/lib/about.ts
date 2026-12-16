// Profile copy for the About page, kept apart from the markup so other pages can read it. It follows the
// GitHub profile README (github.com/tanhHeng/tanhHeng); keep both in sync.

export const description =
  "在深度学习、软件开发、Minecraft 工具与平面设计之间探索，把想象做成实用的系统、清晰的解释，以及认真打磨的界面。"

export const greeting = "早上好、中午好，以及晚上好～这里是 tanh丶桁。"

export const profile = [
  { term: "名字", detail: "tanh丶桁" },
  { term: "所在", detail: "江苏 · 南京大学" },
  { term: "所属", detail: "LazyAlienServer" },
  { term: "主页", detail: "tanh.moe" },
]

export const doing = [
  {
    verb: "构建",
    name: "TANH.MOE",
    mark: "BLOG",
    text: "记录写作、技术思考与日常观察的个人博客，也是一场关于阅读体验的设计练习。",
    href: "/",
  },
  {
    verb: "主催",
    name: "Graduate Texts in Minecraft",
    mark: "GTMC",
    text: "一部由社区协作撰写的技术 Minecraft 在线教材，我参与组织并在文章仓库中贡献内容。",
    href: "https://techmc.wiki",
  },
  {
    verb: "参与",
    name: "LazyAlienServer",
    mark: "LAS",
    text: "为 Minecraft 服务端编写插件与工具，让服务器的日常运维更省心。",
    href: "https://github.com/LazyAlienServer",
  },
]

export const skills = [
  { group: "语言", items: ["Python", "Java", "TypeScript", "HTML", "CSS"] },
  { group: "机器学习", items: ["PyTorch", "TensorFlow", "Keras"] },
  { group: "前端", items: ["Astro", "Vue", "Sass"] },
  { group: "创作与工具", items: ["Minecraft", "Fabric", "Figma", "平面设计"] },
]

export const skillsNote =
  "平时在 Minecraft 1.18.2 与 1.20.1 中研究游戏机制与源码，使用 yarn 映射；平面设计主要用 Figma。"

export const projects = [
  {
    name: "TANH.MOE",
    kind: "Astro",
    text: "以 Astro 构建的个人博客，用设计驱动的阅读体验记录文章与日常。",
    href: "https://github.com/tanhHeng/blog",
  },
  {
    name: "Graduate Texts in Minecraft",
    kind: "TypeScript",
    text: "技术 Minecraft 的社区协作在线教材。",
    href: "https://github.com/techmc-wiki/gtmc",
  },
  {
    name: "LitematicaPreview",
    kind: "Tauri",
    text: "极快的 Minecraft 投影、世界文件及相关文件预览工具。",
    href: "https://github.com/Arcadi4/LitematicaPreview",
  },
  {
    name: "MirrorMcsmcdR",
    kind: "Python",
    text: "MCDR 插件，可通过 MCSManager、终端或 RCON 控制镜像服并同步文件。",
    href: "https://github.com/LazyAlienServer/MirrorMcsmcdR",
  },
  {
    name: "Where2go",
    kind: "Python",
    text: "MCDR 位置插件，共享坐标点、查询玩家位置，并支持 Xaero 路点。",
    href: "https://github.com/LazyAlienServer/Where2go",
  },
  {
    name: "BotQraftReforged",
    kind: "Python",
    text: "基于 MCDReforged、适配官方 QQ 机器人的开发框架。",
    href: "https://github.com/tanhHeng/BotQraftReforged",
  },
]

export const contactNote =
  "对项目有疑问或想法，欢迎在对应仓库提交 issue，让讨论保持公开、便于检索；其他事情可以写信给我。"

export const contacts = [
  { label: "邮箱", value: "contact@tanh.moe", href: "mailto:contact@tanh.moe" },
  { label: "GitHub", value: "tanhHeng", href: "https://github.com/tanhHeng" },
  { label: "哔哩哔哩", value: "tanh丶桁", href: "https://space.bilibili.com/454721668" },
]
