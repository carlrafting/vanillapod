import { assert, assertEquals } from "@std/assert";
import {
  componentInstall,
  componentPreview,
  componentSources,
  customProperties,
} from "../../_lib/components.ts";
import { captionFor } from "../../_lib/code-panes.ts";

Deno.test("customProperties reads declarations and var() fallbacks in order", () => {
  const css = `
    /* --commented-out: 1px; */
    @scope (.thing) {
      :scope {
        --thing-color: royalblue;
        --thing-size: min(90vw, 32rem);
        gap: var(--thing-gap, 1rem);
        background: color-mix(in srgb, var(--thing-color) 12%, transparent);
      }
      :scope[data-variant="danger"] { --thing-color: crimson; }
      padding: var(--thing-padding, calc(1rem + 2px));
    }
  `;
  assertEquals(customProperties(css), [
    { name: "--thing-color", value: "royalblue" },
    { name: "--thing-size", value: "min(90vw, 32rem)" },
    { name: "--thing-gap", value: "1rem" },
    { name: "--thing-padding", value: "calc(1rem + 2px)" },
  ]);
});

Deno.test("customProperties keeps a declared value over a later fallback", () => {
  const css = `a { --x: 2px; } b { margin: var(--x, 9px); }`;
  assertEquals(customProperties(css), [{ name: "--x", value: "2px" }]);
});

Deno.test("componentSources lists markup, styles and scripts without front matter", () => {
  const dir = new URL("../../components/tabs", import.meta.url).pathname;
  const sources = componentSources(dir);
  assertEquals(
    sources.map(({ name, language }) => `${name}:${language}`),
    ["index.html:html", "styles.css:css", "tabs.js:javascript"],
  );
  assertEquals(sources[0].code.startsWith("---"), false);
  assertEquals(sources[0].code.includes('class="tabs"'), true);
});

Deno.test("componentSources leaves out internal files starting with _", () => {
  const dir = new URL("../../components/code-highlight", import.meta.url)
    .pathname;
  const names = componentSources(dir).map(({ name }) => name);
  assertEquals(names.includes("_example.md"), false);
});

Deno.test("componentInstall builds snippets from a component's files", () => {
  const options = {
    componentsUrl: "https://cdn.example/components",
    domUrl: "https://cdn.example/dom/main.js",
  };
  const dir = (name: string) =>
    new URL(`../../components/${name}`, import.meta.url).pathname;
  const label = (name: string) =>
    componentInstall(dir(name), options).map((snippet) => snippet.label);

  assertEquals(label("card"), ["Styles"]);
  assertEquals(label("tabs"), ["Styles", "Module"]);

  const [styles, module] = componentInstall(dir("tabs"), options);
  assertEquals(
    styles.code,
    '<link rel="stylesheet" href="https://cdn.example/components/tabs/styles.css">\n',
  );
  assert(module.code.includes('"@vanillapod/dom": "https://cdn.example/dom/main.js"'));
  assert(module.code.includes(
    'import { initTabs } from "https://cdn.example/components/tabs/tabs.js";',
  ));

  const [, dialog] = componentInstall(dir("dialog"), options);
  assert(!dialog.code.includes("importmap"), "dialog has no imports");
});

Deno.test("every component has a preview drawing", () => {
  const root = new URL("../../components/", import.meta.url).pathname;
  for (const entry of Deno.readDirSync(root)) {
    if (!entry.isDirectory) continue;
    const svg = componentPreview(`${root}${entry.name}`);
    assert(svg.startsWith("<svg"), `${entry.name} has preview.svg`);
    assert(svg.includes('aria-hidden="true"'), `${entry.name} is decorative`);
  }
  assertEquals(componentPreview(`${root}does-not-exist`), "");
});

Deno.test("captionFor names a code block by caption or language", () => {
  assertEquals(captionFor("language-js"), "JavaScript");
  assertEquals(captionFor("language-sh"), "Terminal");
  assertEquals(captionFor("token language-html"), "HTML");
  assertEquals(captionFor("language-toml"), "TOML");
  assertEquals(captionFor(""), "Code");
  assertEquals(captionFor("language-js", "Module"), "Module");
});
