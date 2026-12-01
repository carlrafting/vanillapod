/**
 * Build-time helpers for the component documentation pages. They read a
 * component's own files, so the source and custom properties shown on its
 * page always match what ships.
 */

export interface SourceFile {
  name: string;
  language: string;
  code: string;
}

export interface CustomProperty {
  name: string;
  value: string;
}

const languages: Record<string, string> = {
  ".vto": "html",
  ".css": "css",
  ".js": "javascript",
};

/** Removes a leading `---` front matter block. */
function stripFrontMatter(source: string): string {
  return source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").trim() + "\n";
}

function extension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot);
}

/**
 * The files of the component in `dir`: the demo markup (`index.vto` without
 * its front matter), then stylesheets, then scripts. Files starting with `_`
 * are internal and left out.
 */
export function componentSources(dir: string): SourceFile[] {
  const names = [...Deno.readDirSync(dir)]
    .filter((entry) => entry.isFile && !entry.name.startsWith("_"))
    .map((entry) => entry.name)
    .filter((name) => extension(name) in languages);

  const order = [".vto", ".css", ".js"];
  names.sort((a, b) =>
    order.indexOf(extension(a)) - order.indexOf(extension(b)) ||
    a.localeCompare(b)
  );

  return names.map((name) => {
    const code = Deno.readTextFileSync(`${dir}/${name}`);
    return {
      name: name === "index.vto" ? "index.html" : name,
      language: languages[extension(name)],
      code: name === "index.vto" ? stripFrontMatter(code) : code,
    };
  });
}

/** Index of the `)` closing the `(` just before `start`, or -1. */
function closingParen(text: string, start: number): number {
  let depth = 1;
  for (let i = start; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) return i;
  }
  return -1;
}

/**
 * Custom properties a stylesheet declares (`--name: value;`) or reads with a
 * fallback (`var(--name, value)`), in the order they first appear. The first
 * value seen is the default; later overrides, such as variants, are ignored.
 */
export function customProperties(css: string): CustomProperty[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const found: { index: number; name: string; value: string }[] = [];

  for (const match of text.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+);/g)) {
    found.push({
      index: match.index,
      name: match[1],
      value: match[2].trim(),
    });
  }

  for (const match of text.matchAll(/var\(\s*(--[\w-]+)\s*,/g)) {
    const start = match.index + match[0].length;
    const end = closingParen(text, start);
    if (end === -1) continue;
    found.push({
      index: match.index,
      name: match[1],
      value: text.slice(start, end).trim(),
    });
  }

  found.sort((a, b) => a.index - b.index);
  const seen = new Map<string, string>();
  for (const { name, value } of found) {
    if (!seen.has(name)) seen.set(name, value);
  }
  return [...seen].map(([name, value]) => ({ name, value }));
}

/** Custom properties of every stylesheet among a component's sources. */
export function componentCustomProperties(dir: string): CustomProperty[] {
  const css = componentSources(dir)
    .filter((file) => file.language === "css")
    .map((file) => file.code)
    .join("\n");
  return customProperties(css);
}

export interface InstallSnippet {
  /** Shown above the code, for example "HTML". */
  label: string;
  language: string;
  code: string;
}

export interface InstallOptions {
  /** URL of the folder that holds the component folders, without a trailing slash. */
  componentsUrl: string;
  /** URL of `@vanillapod/dom`'s `main.js`, for components that import it. */
  domUrl: string;
}

/**
 * Snippets that load the component in `dir` from `componentsUrl`: a
 * `<link>` for its stylesheet and, when it has a module, an import of what
 * the module exports, plus an import map when it imports `@vanillapod/dom`.
 */
export function componentInstall(
  dir: string,
  options: InstallOptions,
): InstallSnippet[] {
  const name = dir.replace(/\/+$/, "").split("/").pop()!;
  const base = `${options.componentsUrl}/${name}`;
  const files = componentSources(dir);
  const snippets: InstallSnippet[] = [];

  if (files.some((file) => file.name === "styles.css")) {
    snippets.push({
      label: "Styles",
      language: "html",
      code: `<link rel="stylesheet" href="${base}/styles.css">\n`,
    });
  }

  const script = files.find((file) => file.name === `${name}.js`);
  if (script) {
    const exported = [
      ...script.code.matchAll(/^export\s+(?:function|class)\s+(\w+)/gm),
    ].map((match) => match[1]);
    const imports = exported.length > 0 ? `{ ${exported.join(", ")} }` : "*";
    const map = script.code.includes("@vanillapod/dom")
      ? `<script type="importmap">\n  { "imports": { "@vanillapod/dom": "${options.domUrl}" } }\n</script>\n`
      : "";
    snippets.push({
      label: "Module",
      language: "html",
      code: `${map}<script type="module">\n  import ${imports} from "${base}/${name}.js";\n</script>\n`,
    });
  }

  return snippets;
}

/**
 * The small drawing shown on a component's card in the list, read from
 * `preview.svg` in its folder. Empty when the component has none.
 */
export function componentPreview(dir: string): string {
  try {
    return Deno.readTextFileSync(`${dir}/preview.svg`).trim();
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) return "";
    throw error;
  }
}
