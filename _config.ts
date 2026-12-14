import lume from "lume/mod.ts";
import prismPlugin from "lume/plugins/prism.ts";
// Languages beyond Prism's defaults, for the shell and YAML examples in docs/.
import "https://cdn.jsdelivr.net/npm/prismjs@1.30.0/components/prism-bash.js";
import "https://cdn.jsdelivr.net/npm/prismjs@1.30.0/components/prism-yaml.js";
import { escape } from "@std/html";
import {
  componentCustomProperties,
  componentInstall,
  componentPreview,
  componentSources,
} from "./_lib/components.ts";
import { addCodePanes } from "./_lib/code-panes.ts";

const site = lume();
site.loadPages([".html.vto"]);
// Inline code with a language class is highlighted too, such as the import
// line on the home page.
site.use(prismPlugin({ cssSelector: "pre code, code[class*=\"language-\"]" }));
site.copy("./assets");
site.copy("./dom/main.js", "./dom/main.js");
site.copy("./dom/utils.js", "./dom/utils.js");
site.copy("./state/main.js", "./state/main.js");
site.copy([".css", ".js", ".png", ".avif", ".svg"]);
site.filter("escape", (input: string) => escape(input));
// Component pages show their own files, read from the folder their URL maps to.
site.filter(
  "componentSources",
  (url: string) => componentSources(site.src(url)),
);
site.filter(
  "componentProperties",
  (url: string) => componentCustomProperties(site.src(url)),
);
site.filter(
  "componentPreview",
  (url: string) => componentPreview(site.src(url)),
);
site.filter(
  "componentInstall",
  (url: string, options) => componentInstall(site.src(url), options),
);
// Code blocks in the guide and on component pages get a caption and a copy
// button. This runs after Prism, so the highlighted markup is kept.
site.process([".html"], (pages) => {
  for (const page of pages) {
    if (page.document) addCodePanes(page.document);
  }
});
site.ignore("./.claude/", "./README.md", "./components/README.md", "./tests");

export default site;
