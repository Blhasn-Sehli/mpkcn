// Builds a second, shadcn-compatible copy of the registry, so the components also
// install with the official CLI: `npx shadcn@latest add <url>`.
//   public/r/shadcn/registry.json  -> flat registry index (schema registry.json), files without content
//   public/r/shadcn/<name>.json    -> one item per component (schema registry-item.json), files with content
// It lives in its own folder because mpkcn's own CLI and MCP server read public/r/<name>.json
// in mpkcn's format; nothing in public/r outside public/r/shadcn is touched here.
// Run it after build-registry.mjs (that script clears public/r first).
//
// Mapping:
//   theme          -> registry:theme: cssVars (light -> :root, dark -> .dark, @theme inline -> theme)
//                     and css (@keyframes), parsed from src/registry/mpkcn-theme.css
//   font-*         -> registry:font items (shadcn-only): the shadcn CLI loads them with next/font
//                     in a Next.js root layout, or with @fontsource-variable elsewhere
//   theme-provider -> registry:component (components/theme-provider.tsx, the shadcn convention)
//   the rest       -> registry:ui, written next to each other in the ui folder, so the relative
//                     imports (./terminal-window, ./lib/matrix-rain) keep working
// registryDependencies are full URLs, so they resolve without a namespace in components.json.
// MPKCN_SHADCN_REGISTRY_URL overrides the base URL (local end-to-end tests).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const registryDir = path.join(root, "src", "registry");
const outDir = path.join(root, "public", "r", "shadcn");

const items = JSON.parse(await readFile(path.join(registryDir, "registry.json"), "utf8"));
const siteUrl = /url:\s*"([^"]+)"/.exec(await readFile(path.join(root, "src", "lib", "site.ts"), "utf8"))?.[1];
if (!siteUrl) throw new Error("could not read the site url from src/lib/site.ts");
const baseUrl = (process.env.MPKCN_SHADCN_REGISTRY_URL ?? `${siteUrl}/r/shadcn`).replace(/\/+$/, "");
const itemUrl = (name) => `${baseUrl}/${name}.json`;

const SCHEMA = "https://ui.shadcn.com/schema";
const read = async (file) => (await readFile(path.join(registryDir, file), "utf8")).replace(/\r\n/g, "\n");

// ---- theme: mpkcn-theme.css -> cssVars + css ---------------------------------------------

/** Body of the first `selector { ... }` block (no nested braces). */
function block(css, selector) {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`mpkcn-theme.css: block "${selector}" not found`);
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  throw new Error(`mpkcn-theme.css: block "${selector}" is not closed`);
}

/** `--name: value;` declarations -> { name: value } (without the leading dashes). */
function vars(body) {
  const out = {};
  for (const m of body.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

/** Declarations `prop: value;` -> { prop: value }. */
function decls(body) {
  const out = {};
  for (const m of body.matchAll(/([a-z-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

const themeCss = await read("mpkcn-theme.css");
const dark = vars(block(themeCss, ":root, .dark"));
const light = vars(block(themeCss, ".light"));
const theme = vars(block(themeCss, "@theme inline"));
const keyframes = {};
for (const m of themeCss.matchAll(/@keyframes\s+([a-z0-9-]+)\s*\{/g)) {
  const body = block(themeCss.slice(m.index), `@keyframes ${m[1]}`);
  keyframes[`@keyframes ${m[1]}`] = Object.fromEntries(
    [...body.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((s) => [s[1].trim(), decls(s[2])]),
  );
}
if (Object.keys(dark).join() !== Object.keys(light).join()) {
  throw new Error("mpkcn-theme.css: the dark and light blocks must define the same variables");
}

// ---- fonts (shadcn-only items) -----------------------------------------------------------

const fonts = [
  { name: "font-space-grotesk", title: "Space Grotesk", family: "'Space Grotesk Variable', sans-serif", import: "Space_Grotesk", variable: "--font-space-grotesk" },
  { name: "font-jetbrains-mono", title: "JetBrains Mono", family: "'JetBrains Mono Variable', monospace", import: "JetBrains_Mono", variable: "--font-jetbrains-mono" },
];
// The theme's font stacks must read exactly these variables.
for (const f of fonts) {
  if (!Object.values(theme).some((v) => v.includes(`var(${f.variable}`))) {
    throw new Error(`mpkcn-theme.css no longer reads ${f.variable}; update the font items`);
  }
}

// ---- items -------------------------------------------------------------------------------

const names = new Set(items.map((i) => i.name));
for (const f of fonts) if (names.has(f.name)) throw new Error(`font item "${f.name}" collides with a registry item`);

const PROVIDER_STEP =
  "mpkcn: wrap {children} in <MpkcnThemeProvider> (from @/components/theme-provider) in your root layout, and add suppressHydrationWarning to <html>.";

/** One shadcn registry item; `withContent` adds file contents (item files) or leaves them out (registry.json). */
async function toShadcn(item, withContent) {
  const base = {
    name: item.name,
    title: item.title,
    description: item.description,
  };
  if (item.name === "theme") {
    return {
      ...base,
      type: "registry:theme",
      registryDependencies: fonts.map((f) => itemUrl(f.name)),
      cssVars: { theme, light, dark },
      css: keyframes,
    };
  }
  const isProvider = item.name === "theme-provider";
  const files = await Promise.all(
    item.files.map(async (f) => {
      const isLib = f.target.startsWith("lib/");
      const file = {
        path: `src/registry/${f.path}`,
        type: isProvider ? "registry:component" : isLib ? "registry:lib" : "registry:ui",
        target: isProvider ? `@components/${f.target}` : `@ui/${f.target}`,
      };
      return withContent ? { ...file, content: await read(f.path) } : file;
    }),
  );
  return {
    ...base,
    type: isProvider ? "registry:component" : "registry:ui",
    ...(item.dependencies.length ? { dependencies: item.dependencies } : {}),
    registryDependencies: item.registryDependencies.map(itemUrl),
    files,
    // The CLI prints the docs of every item it installs, dependencies included, so the
    // layout step lives on theme-provider only and shows once (theme-toggle pulls it in).
    ...(isProvider ? { docs: PROVIDER_STEP } : {}),
  };
}

const fontItem = (f) => ({
  name: f.name,
  title: f.title,
  description: `${f.title} for the mpkcn theme, as the ${f.variable} variable.`,
  type: "registry:font",
  font: { family: f.family, provider: "google", import: f.import, variable: f.variable, subsets: ["latin"] },
});

const all = async (withContent) => [
  ...(await Promise.all(items.map((i) => toShadcn(i, withContent)))),
  ...fonts.map(fontItem),
];

await mkdir(outDir, { recursive: true });
const write = (file, data) => writeFile(path.join(outDir, file), JSON.stringify(data, null, 2) + "\n", "utf8");

const withContent = await all(true);
for (const item of withContent) await write(`${item.name}.json`, { $schema: `${SCHEMA}/registry-item.json`, ...item });

await write("registry.json", {
  $schema: `${SCHEMA}/registry.json`,
  name: "mpkcn",
  homepage: siteUrl,
  items: await all(false),
});

console.log(`shadcn registry: wrote ${withContent.length + 1} files to ${path.relative(root, outDir)} (${baseUrl})`);
