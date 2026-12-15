/**
 * Escapes text for use in HTML content and double-quoted attributes.
 * @param {string} text
 */
export function escapeHtml(text) {
  return text.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"' };

/**
 * Returns the link address, trimmed, or "" when it could run script: only
 * http, https, mailto, tel and relative addresses are kept.
 * @param {string} url
 */
export function safeUrl(url) {
  const value = url.trim();
  return /^(https?:|mailto:|tel:|[/#.?]|[^:]*$)/i.test(value) ? value : "";
}

/**
 * Converts inline Markdown (code, links, bold, italic, line breaks) to HTML.
 * Everything else in the text is escaped, so the result is safe to insert.
 *
 * @param {string} text
 * @returns {string}
 */
export function inlineToHtml(text) {
  const stash = [];
  const keep = (html) => `\u0000${stash.push(html) - 1}\u0000`;
  let out = text
    .replace(/\\([\\`*_{}\[\]()#+\-.!>~|])/g, (_, c) => keep(escapeHtml(c)))
    .replace(
      /`([^`]+)`/g,
      (_, code) => keep(`<code>${escapeHtml(code)}</code>`),
    )
    .replace(/(?: {2,}|\\)\n/g, () => keep("<br>"));
  out = escapeHtml(out)
    .replace(
      /\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))*)\)/g,
      (_, label, url) => {
        const href = safeUrl(
          url.replace(/&(amp|lt|gt|quot);/g, (_, n) => ENTITIES[n]),
        );
        return href ? `<a href="${escapeHtml(href)}">${label}</a>` : label;
      },
    )
    .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, "<strong>$2</strong>")
    .replace(/(\*|_)(?=\S)(.+?)(?<=\S)\1/g, "<em>$2</em>")
    .replace(/\n/g, " ");
  // NUL marks the placeholders because it cannot appear in typed text.
  // deno-lint-ignore no-control-regex
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => stash[i]);
}

const LIST_ITEM = /^(\s*)([-*+]|\d+\.)\s+(.*)$/;
const BLOCK_START = /^(#{1,6}\s|>|```|\s*([-*+]|\d+\.)\s|(-{3,}|\*{3,})\s*$)/;

/** Parses list items starting at `start`; returns the HTML and the next line. */
function listToHtml(lines, start) {
  const indent = lines[start].match(LIST_ITEM)[1].length;
  const tag = /^\s*\d/.test(lines[start]) ? "ol" : "ul";
  let html = `<${tag}>`;
  let i = start;
  while (i < lines.length) {
    const match = lines[i].match(LIST_ITEM);
    if (!match || match[1].length !== indent) break;
    html += `<li>${inlineToHtml(match[3])}`;
    i++;
    if (i < lines.length) {
      const next = lines[i].match(LIST_ITEM);
      if (next && next[1].length > indent) {
        const nested = listToHtml(lines, i);
        html += nested.html;
        i = nested.next;
      }
    }
    html += "</li>";
  }
  return { html: `${html}</${tag}>`, next: i };
}

/**
 * Converts Markdown to HTML. Supports headings, paragraphs, bold, italic,
 * inline code, links, block quotes, fenced code, horizontal rules and nested
 * ordered and unordered lists. Raw HTML in the source is escaped.
 *
 * @param {string} markdown
 * @returns {string}
 */
export function markdownToHtml(markdown) {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  let html = "";
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
    } else if (/^```/.test(line)) {
      const code = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]); i++) {
        code.push(lines[i]);
      }
      i++;
      html += `<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`;
    } else if (/^#{1,6}\s/.test(line)) {
      const [, hashes, text] = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
      html += `<h${hashes.length}>${inlineToHtml(text)}</h${hashes.length}>`;
      i++;
    } else if (/^(-{3,}|\*{3,})\s*$/.test(line)) {
      html += "<hr>";
      i++;
    } else if (/^>/.test(line)) {
      const quoted = [];
      for (; i < lines.length && /^>/.test(lines[i]); i++) {
        quoted.push(lines[i].replace(/^>\s?/, ""));
      }
      html += `<blockquote>${markdownToHtml(quoted.join("\n"))}</blockquote>`;
    } else if (LIST_ITEM.test(line)) {
      const list = listToHtml(lines, i);
      html += list.html;
      i = list.next;
    } else {
      const paragraph = [line];
      for (
        i++;
        i < lines.length && lines[i].trim() && !BLOCK_START.test(lines[i]);
        i++
      ) paragraph.push(lines[i]);
      html += `<p>${inlineToHtml(paragraph.join("\n"))}</p>`;
    }
  }
  return html;
}

/** Escapes characters that would be read as Markdown. */
function escapeText(text) {
  return text.replace(/[\\`*_\[\]]/g, "\\$&");
}

function inlineToMarkdown(node) {
  if (node.nodeType === 3) return escapeText(node.nodeValue.replace(/ /g, " "));
  if (node.nodeType !== 1) return "";
  const tag = node.localName;
  if (tag === "br") return "  \n";
  const inner = () => [...node.childNodes].map(inlineToMarkdown).join("");
  const wrap = (mark) => {
    const text = inner();
    const [, lead, body, trail] = text.match(/^(\s*)([\s\S]*?)(\s*)$/);
    return body ? `${lead}${mark}${body}${mark}${trail}` : text;
  };
  if (tag === "strong" || tag === "b") return wrap("**");
  if (tag === "em" || tag === "i") return wrap("*");
  if (tag === "code") {
    const text = node.textContent;
    return text.includes("`") ? `\`\` ${text} \`\`` : `\`${text}\``;
  }
  if (tag === "a") {
    const href = node.getAttribute("href");
    return href ? `[${inner()}](${markdownHref(href)})` : inner();
  }
  return inner();
}

/** Percent-encodes a character of a URL, parentheses included. */
const percent = (c) =>
  encodeURIComponent(c).replace(/[()]/g, (p) => p === "(" ? "%28" : "%29");

/**
 * Writes a link address so the parser reads it back whole: whitespace, angle
 * brackets and, unless they are balanced one level deep, parentheses are
 * percent-encoded, which leaves the address the same.
 */
function markdownHref(href) {
  const url = href.trim().replace(/[\s<>]/g, percent);
  return /^(?:[^()]|\([^()]*\))*$/.test(url)
    ? url
    : url.replace(/[()]/g, percent);
}

const BLOCKS = new Set([
  "p",
  "div",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "blockquote",
  "pre",
  "hr",
]);

/** Whether `node` is a bulleted or numbered list. */
function isList(node) {
  return node?.localName === "ul" || node?.localName === "ol";
}

/**
 * Moves everything after `child` into an empty copy of `container`, and
 * returns that copy, or null when nothing follows `child`.
 */
function splitAfter(container, child) {
  const following = [];
  for (let n = child.nextSibling; n; n = n.nextSibling) following.push(n);
  if (!following.length) return null;
  const rest = container.cloneNode(false);
  rest.append(...following);
  return rest;
}

function listToMarkdown(list, indent = "") {
  const ordered = list.localName === "ol";
  let n = 0;
  let childIndent = indent + "  ";
  const out = [];
  for (const item of list.children) {
    // Browsers put the list made by an indent straight inside the list, as a
    // sibling of the item it belongs to, instead of inside that item.
    if (isList(item)) {
      out.push(listToMarkdown(item, childIndent));
      continue;
    }
    if (item.localName !== "li") continue;
    const nested = [...item.children].filter(isList);
    const own = [...item.childNodes].filter((c) => !isList(c))
      .map(inlineToMarkdown);
    const marker = ordered ? `${++n}.` : "-";
    // A nested list lines up with the text of its item, which Markdown needs
    // to see the nesting: three spaces under "1.", two under "-".
    childIndent = indent + " ".repeat(marker.length + 1);
    const text = own.join("").trim();
    if (text || !nested.length) {
      out.push(
        `${indent}${marker} ${text.replace(/ {2}\n/g, "  \n" + childIndent)}`,
      );
    }
    for (const child of nested) out.push(listToMarkdown(child, childIndent));
  }
  return out.join("\n");
}

/**
 * Converts the children of `root` back to Markdown.
 *
 * @param {Element} root
 * @returns {string}
 */
export function htmlToMarkdown(root) {
  const blocks = [];
  let run = "";
  const flush = () => {
    const text = run.trim().replace(/^([#>+-]|\d+\.)(?=\s)/, "\\$1");
    if (text) blocks.push(text);
    run = "";
  };
  for (const node of root.childNodes) {
    const tag = node.nodeType === 1 ? node.localName : "";
    if (!BLOCKS.has(tag)) {
      run += inlineToMarkdown(node);
      continue;
    }
    flush();
    if (tag === "hr") blocks.push("---");
    else if (isList(node)) blocks.push(listToMarkdown(node));
    else if (tag === "pre") {
      blocks.push("```\n" + node.textContent.replace(/\n$/, "") + "\n```");
    } else if (tag === "blockquote") {
      const inner = htmlToMarkdown(node);
      if (inner) blocks.push(inner.replace(/^/gm, "> "));
    } else if (/^h[1-6]$/.test(tag)) {
      const text = inlineChildren(node).trim();
      if (text) blocks.push(`${"#".repeat(+tag[1])} ${text}`);
    } else if ([...node.children].some((c) => BLOCKS.has(c.localName))) {
      // Browsers sometimes nest lists and quotes inside a paragraph.
      const inner = htmlToMarkdown(node);
      if (inner) blocks.push(inner);
    } else {
      const text = inlineChildren(node).trim();
      if (text) blocks.push(text.replace(/^([#>+-]|\d+\.)(?=\s)/, "\\$1"));
    }
  }
  flush();
  return blocks.join("\n\n");
}

function inlineChildren(node) {
  return [...node.childNodes].map(inlineToMarkdown).join("");
}

/**
 * Toolbar buttons: accessible name, visible text and shortcut. Where the
 * visible text is a word, the name starts with it, so speech control users can
 * say what they see (WCAG 2.5.3). Symbols are named for what they do.
 */
const TOOLS = [
  { name: "bold", label: "Bold", text: "B", key: "b" },
  { name: "italic", label: "Italic", text: "I", key: "i" },
  { name: "code", label: "Inline code", text: "</>" },
  { name: "link", label: "Link", text: "Link", key: "k" },
  { name: "h2", label: "H2 heading", text: "H2" },
  { name: "h3", label: "H3 subheading", text: "H3" },
  { name: "ul", label: "List, bulleted", text: "• List" },
  { name: "ol", label: "List, numbered", text: "1. List" },
  { name: "quote", label: "Quote", text: "“ ”" },
  { name: "pre", label: "Code block", text: "{ }" },
  { name: "outdent", label: "Outdent list item", text: "←", action: true },
  { name: "indent", label: "Indent list item", text: "→", action: true },
];

const SHORTCUTS = {
  "#": "h2",
  "##": "h2",
  "###": "h3",
  ">": "quote",
  "-": "ul",
  "*": "ul",
  "1.": "ol",
};

/**
 * `<rich-text-editor>`: a WYSIWYG editor whose value is Markdown.
 *
 * It takes its initial Markdown from the `value` attribute or its own text, and
 * takes part in forms under its `name`. Attributes: `name`, `value`, `label`,
 * `placeholder`, `disabled`, `readonly`. Events: `input` while typing and
 * `change` when the editor loses focus after an edit.
 */
export class RichTextEditor extends (globalThis.HTMLElement ?? class {}) {
  static formAssociated = true;
  static get tagName() {
    return "rich-text-editor";
  }
  /**
   * Converts Markdown to HTML for the editing surface. The built-in parser is
   * the default and has no dependencies. To use a library instead, assign
   * another function before the editors connect, for example `markedToHtml`
   * from `rich-text-editor-marked.js`. A replacement must return safe HTML:
   * raw HTML in the source escaped and unsafe link addresses removed.
   * @type {(markdown: string) => string}
   */
  static parser = markdownToHtml;
  static get observedAttributes() {
    return ["disabled", "readonly", "required", "label", "placeholder"];
  }

  #internals = this.attachInternals?.();
  #initial = "";
  #markdown = "";
  /** Whether `value` was set before the editor was built. */
  #preset = false;
  #dirty = false;
  #source = false;
  #toolbar;
  #surface;
  #textarea;
  #modeButton;
  #onSelection = () => this.#syncToolbar();

  connectedCallback() {
    // Added on every connection, since a move to another place in the page
    // disconnects the element and removes it.
    document.addEventListener("selectionchange", this.#onSelection);
    if (this.#surface) return;
    this.#initial = this.getAttribute("value") ?? dedent(this.textContent);
    this.replaceChildren();
    this.#build();
    this.value = this.#preset ? this.#markdown : this.#initial;
    this.#syncState();
  }

  disconnectedCallback() {
    document.removeEventListener("selectionchange", this.#onSelection);
  }

  attributeChangedCallback() {
    if (this.#surface) this.#syncState();
  }

  /** The content as Markdown. */
  get value() {
    return this.#markdown;
  }
  set value(markdown) {
    this.#markdown = String(markdown ?? "");
    this.#internals?.setFormValue(this.#markdown);
    if (!this.#surface) {
      // Not connected yet: the editor is built with this value.
      this.#preset = true;
      return;
    }
    this.#surface.innerHTML = this.#toHtml(this.#markdown) || "<p><br></p>";
    this.#textarea.value = this.#markdown;
    this.#dirty = false;
    this.#validate();
  }

  get name() {
    return this.getAttribute("name") ?? "";
  }
  get form() {
    return this.#internals?.form ?? null;
  }
  get disabled() {
    return this.hasAttribute("disabled");
  }
  set disabled(on) {
    this.toggleAttribute("disabled", on);
  }
  get readOnly() {
    return this.hasAttribute("readonly");
  }
  set readOnly(on) {
    this.toggleAttribute("readonly", on);
  }
  get required() {
    return this.hasAttribute("required");
  }
  set required(on) {
    this.toggleAttribute("required", on);
  }

  get validity() {
    return this.#internals?.validity;
  }
  get validationMessage() {
    return this.#internals?.validationMessage ?? "";
  }
  get willValidate() {
    return this.#internals?.willValidate ?? false;
  }
  checkValidity() {
    return this.#internals?.checkValidity() ?? true;
  }
  reportValidity() {
    return this.#internals?.reportValidity() ?? true;
  }

  /** Reports a missing value when the editor is `required` and empty. */
  #validate() {
    if (!this.#internals || !this.#surface) return;
    if (this.required && !this.#markdown.trim()) {
      this.#internals.setValidity(
        { valueMissing: true },
        "Please fill in this field.",
        this.#source ? this.#textarea : this.#surface,
      );
    } else this.#internals.setValidity({});
  }

  /** The HTML of the rich view, for previews. */
  get html() {
    return this.#toHtml(this.#markdown);
  }

  #toHtml(markdown) {
    return this.constructor.parser(markdown);
  }

  focus() {
    (this.#source ? this.#textarea : this.#surface).focus();
  }

  formResetCallback() {
    this.value = this.#initial;
  }
  formDisabledCallback(disabled) {
    this.toggleAttribute("data-form-disabled", disabled);
    this.#syncState();
  }
  formStateRestoreCallback(state) {
    if (typeof state === "string") this.value = state;
  }

  #build() {
    const toolbar = this.#toolbar = document.createElement("div");
    toolbar.className = "rte-toolbar";
    toolbar.setAttribute("role", "toolbar");
    toolbar.setAttribute("aria-label", "Formatting");
    for (const tool of TOOLS) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.tool = tool.name;
      button.textContent = tool.text;
      button.title = tool.key
        ? `${tool.label} (Ctrl+${tool.key.toUpperCase()})`
        : tool.label;
      button.setAttribute("aria-label", tool.label);
      if (!tool.action) button.setAttribute("aria-pressed", "false");
      button.tabIndex = -1;
      toolbar.append(button);
    }
    const mode = this.#modeButton = document.createElement("button");
    mode.type = "button";
    mode.className = "rte-mode";
    mode.textContent = "Markdown";
    mode.title = "Edit the Markdown source";
    mode.setAttribute("aria-pressed", "false");
    mode.tabIndex = -1;
    toolbar.append(mode);

    const surface = this.#surface = document.createElement("div");
    surface.className = "rte-surface";
    surface.contentEditable = "true";
    surface.setAttribute("role", "textbox");
    surface.setAttribute("aria-multiline", "true");

    const textarea = this.#textarea = document.createElement("textarea");
    textarea.className = "rte-source";
    textarea.spellcheck = false;
    textarea.hidden = true;

    this.append(toolbar, surface, textarea);

    toolbar.addEventListener("click", (e) => {
      const button = e.target.closest("button");
      if (!button) return;
      if (button === mode) this.#toggleSource();
      else this.#run(button.dataset.tool);
    });
    toolbar.addEventListener("keydown", (e) => this.#toolbarKeys(e));
    // Keep the selection in the editor when a toolbar button is pressed.
    toolbar.addEventListener("mousedown", (e) => {
      if (e.target.closest("button")) e.preventDefault();
    });
    surface.addEventListener("beforeinput", (e) => this.#onBeforeInput(e));
    surface.addEventListener("input", (e) => this.#onInput(e));
    surface.addEventListener("keydown", (e) => this.#onKeydown(e));
    surface.addEventListener("paste", (e) => this.#onPaste(e));
    textarea.addEventListener("input", () => this.#commit(textarea.value));
    this.addEventListener("focusout", (e) => {
      if (this.#dirty && !this.contains(e.relatedTarget)) {
        this.#dirty = false;
        this.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    try {
      document.execCommand("defaultParagraphSeparator", false, "p");
    } catch { /* not supported */ }
  }

  /** Whether the editor is disabled, itself or by a disabled fieldset. */
  #isDisabled() {
    return this.disabled || this.hasAttribute("data-form-disabled");
  }

  #syncState() {
    const disabled = this.#isDisabled();
    const editable = !disabled && !this.readOnly;
    this.#surface.contentEditable = editable ? "true" : "false";
    this.#surface.setAttribute("aria-readonly", String(this.readOnly));
    this.#surface.setAttribute("aria-disabled", String(disabled));
    this.#surface.setAttribute("aria-required", String(this.required));
    this.#textarea.readOnly = this.readOnly;
    this.#textarea.disabled = disabled;
    this.#textarea.required = this.required;
    this.#syncButtons();
    this.#validate();
    const label = this.getAttribute("label") ?? "Content";
    this.#surface.setAttribute("aria-label", label);
    this.#textarea.setAttribute("aria-label", `${label} (Markdown)`);
    const placeholder = this.getAttribute("placeholder") ?? "";
    this.#surface.dataset.placeholder = placeholder;
    this.#textarea.placeholder = placeholder;
  }

  #commit(markdown) {
    this.#markdown = markdown;
    this.#dirty = true;
    this.#internals?.setFormValue(markdown);
    this.#validate();
    this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
  }

  #read() {
    this.#commit(htmlToMarkdown(this.#surface));
  }

  #toggleSource() {
    this.#source = !this.#source;
    if (this.#source) {
      this.#textarea.value = this.#markdown;
    } else {
      this.#surface.innerHTML = this.#toHtml(this.#textarea.value) ||
        "<p><br></p>";
      this.#markdown = this.#textarea.value;
    }
    this.#surface.hidden = this.#source;
    this.#textarea.hidden = !this.#source;
    this.#modeButton.setAttribute("aria-pressed", String(this.#source));
    this.dataset.mode = this.#source ? "markdown" : "rich";
    this.focus();
    this.#syncButtons();
    this.#validate();
  }

  /**
   * Enables the buttons that can be used now, and keeps the toolbar's one tab
   * stop on an enabled button, so Tab can always reach the toolbar.
   */
  #syncButtons() {
    const disabled = this.#isDisabled();
    const editable = !disabled && !this.readOnly && !this.#source;
    const buttons = [...this.#toolbar.querySelectorAll("button")];
    for (const b of buttons) {
      const tool = b.dataset.tool;
      if (b === this.#modeButton) b.disabled = disabled;
      else if (tool === "indent" || tool === "outdent") {
        b.disabled = !editable || !this.#canMove(tool);
      } else b.disabled = !editable;
    }
    const enabled = buttons.filter((b) => !b.disabled);
    const stop = enabled.find((b) => b.tabIndex === 0) ?? enabled[0];
    for (const b of buttons) b.tabIndex = b === stop ? 0 : -1;
  }

  /** Roving tabindex and arrow keys, as in the ARIA toolbar pattern. */
  #toolbarKeys(e) {
    const buttons = [
      ...this.#toolbar.querySelectorAll("button:not(:disabled)"),
    ];
    let i = buttons.indexOf(document.activeElement);
    if (i < 0) return;
    if (e.key === "ArrowRight") i = (i + 1) % buttons.length;
    else if (e.key === "ArrowLeft") {
      i = (i - 1 + buttons.length) % buttons.length;
    } else if (e.key === "Home") i = 0;
    else if (e.key === "End") i = buttons.length - 1;
    else return;
    e.preventDefault();
    for (const b of this.#toolbar.querySelectorAll("button")) b.tabIndex = -1;
    buttons[i].tabIndex = 0;
    buttons[i].focus();
  }

  #onKeydown(e) {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "k") {
      e.preventDefault();
      this.#run("link");
    } else if (mod && e.key.toLowerCase() === "e") {
      e.preventDefault();
      this.#run("code");
    } else if (e.key === "Tab" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // Only inside a list, and only when it can move: otherwise Tab keeps
      // moving focus, so the editor is never a keyboard trap.
      const tool = e.shiftKey ? "outdent" : "indent";
      if (this.#canMove(tool)) {
        e.preventDefault();
        this.#run(tool);
      }
    } else if (e.key === "Enter" && e.shiftKey) {
      e.preventDefault();
      document.execCommand("insertLineBreak");
    }
  }

  /**
   * Enter, as `insertParagraph`, which soft keyboards send reliably where they
   * may not send a usable `keydown`. Browsers keep adding lines inside a block
   * quote or code block, which is hard to escape on a touch screen, so an
   * Enter on an empty quote line, or a second Enter at the end of a code
   * block, leaves the block.
   */
  #onBeforeInput(e) {
    // Chrome reports Enter inside a code block as insertLineBreak.
    if (
      e.inputType !== "insertParagraph" && e.inputType !== "insertLineBreak"
    ) {
      return;
    }
    const pre = this.#closest("pre");
    if (pre) {
      e.preventDefault();
      if (!this.#leaveCodeBlock(pre)) this.#insertNewline(pre);
    } else if (
      e.inputType === "insertParagraph" &&
      (this.#leaveList() || this.#leaveQuote())
    ) {
      e.preventDefault();
    } else {
      return;
    }
    this.#read();
  }

  /** Puts a collapsed caret at `offset` in `node`: by default, its start. */
  #caretAt(node, offset = 0) {
    const range = document.createRange();
    range.setStart(node, offset);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  }

  /**
   * Inserts a newline character at the caret. Done by hand because
   * `execCommand("insertText")` does nothing when called from `beforeinput`.
   */
  #insertNewline(pre) {
    const selection = getSelection();
    const range = selection.getRangeAt(0);
    range.deleteContents();
    const after = document.createRange();
    after.setStart(range.endContainer, range.endOffset);
    after.setEnd(pre, pre.childNodes.length);
    const atEnd = after.toString() === "";
    const newline = document.createTextNode("\n");
    range.insertNode(newline);
    // A newline at the very end of a block shows no new line, and the caret
    // would stay on the previous one. Follow it with a line break, which adds
    // nothing to the code's text.
    if (atEnd) newline.after(document.createElement("br"));
    const caret = document.createRange();
    caret.setStartAfter(newline);
    selection.removeAllRanges();
    selection.addRange(caret);
  }

  /** A second Enter at the end of a code block ends it. */
  #leaveCodeBlock(pre) {
    const selection = getSelection();
    if (!selection.isCollapsed || !/\n$/.test(pre.textContent)) return false;
    const rest = document.createRange();
    rest.setStart(selection.anchorNode, selection.anchorOffset);
    rest.setEnd(pre, pre.childNodes.length);
    if (rest.toString() !== "") return false;
    // Drop the newline, and the line break that kept it visible.
    for (const br of pre.querySelectorAll("br")) br.remove();
    let text = pre;
    while (text.lastChild) text = text.lastChild;
    if (text.nodeType === 3) text.nodeValue = text.nodeValue.replace(/\n$/, "");
    const paragraph = document.createElement("p");
    paragraph.append(document.createElement("br"));
    pre.after(paragraph);
    this.#caretAt(paragraph);
    return true;
  }

  /** Enter on an empty line in a block quote moves that line out of it. */
  #leaveQuote() {
    const quote = this.#closest("blockquote");
    const selection = getSelection();
    if (!quote || !selection.isCollapsed) return false;
    let line = selection.anchorNode;
    while (line && line.parentNode !== quote) line = line.parentNode;
    if (!line || line.nodeType !== 1 || line.textContent.trim()) return false;
    // Whatever follows the line stays in a quote of its own.
    const rest = splitAfter(quote, line);
    if (rest) quote.after(rest);
    quote.after(line);
    if (!quote.firstChild) quote.remove();
    this.#caretAt(line);
    return true;
  }

  /**
   * Enter on an empty list item moves it out one level: a nested item becomes
   * an item of the list above, and a top-level item becomes a paragraph after
   * the list. Chrome does this itself, but Safari on iOS keeps adding bullets.
   * Items after the empty one stay in a list of their own.
   */
  #leaveList() {
    const item = this.#closest("li");
    if (!item || !getSelection().isCollapsed) return false;
    if (item.textContent.trim() || item.querySelector("ul, ol")) return false;
    const list = item.parentElement;
    const rest = splitAfter(list, item);
    const parent = list.parentElement;
    let target = item;
    if (parent.localName === "li" && this.#surface.contains(parent)) {
      // Nested inside an item: the empty item follows that item.
      parent.after(item);
      if (rest) item.append(rest);
    } else if (isList(parent)) {
      // Nested straight inside a list, as a browser indent leaves it.
      list.after(item);
      if (rest) item.after(rest);
    } else {
      target = document.createElement("p");
      list.after(target);
      item.remove();
      if (rest) target.after(rest);
    }
    if (!list.children.length) list.remove();
    target.replaceChildren(
      document.createElement("br"),
      ...[...target.children].filter(isList),
    );
    this.#caretAt(target);
    return true;
  }

  #onInput(e) {
    if (e.inputType === "insertText" && e.data === " ") this.#shortcut();
    if (!this.#surface.firstChild) this.#surface.innerHTML = "<p><br></p>";
    this.#read();
  }

  /** Typing `# `, `- `, `1. ` or `> ` at the start of a block formats it. */
  #shortcut() {
    const block = this.#block();
    if (!block || block.localName === "pre") return;
    const [, marker] = block.textContent.replace(/ /g, " ").match(/^(\S+) $/) ??
      [];
    const tool = SHORTCUTS[marker];
    if (!tool || (tool === "h2" && marker.length > 3)) return;
    block.replaceChildren(document.createElement("br"));
    this.#caretAt(block);
    this.#run(tool);
  }

  #onPaste(e) {
    const text = e.clipboardData?.getData("text/plain");
    if (text == null) return;
    e.preventDefault();
    let html = this.#toHtml(text.trim());
    // A single line pasted into a paragraph should not split it.
    const single = html.match(/^<p>((?:(?!<\/?p>)[\s\S])*)<\/p>$/);
    if (single) html = single[1];
    document.execCommand("insertHTML", false, html);
  }

  /** The editor's top-level block holding the caret. */
  #block() {
    let node = getSelection()?.anchorNode;
    while (node && node.parentNode !== this.#surface) node = node.parentNode;
    return node?.nodeType === 1 ? node : null;
  }

  #closest(selector) {
    const node = getSelection()?.anchorNode;
    const el = node?.nodeType === 1 ? node : node?.parentElement;
    const found = el?.closest(selector);
    return found && this.#surface.contains(found) ? found : null;
  }

  /**
   * Whether the list item holding the caret can be indented (it follows
   * another item, which becomes its parent) or outdented (it is nested).
   */
  #canMove(tool) {
    const item = this.#closest("li");
    if (!item) return false;
    if (tool === "outdent") {
      const outer = item.parentElement.parentElement?.closest("ul, ol");
      return !!outer && this.#surface.contains(outer);
    }
    return !!item.previousElementSibling;
  }

  #run(tool) {
    if ((tool === "indent" || tool === "outdent") && !this.#canMove(tool)) {
      return;
    }
    this.#surface.focus();
    const exec = (...args) => document.execCommand(...args);
    switch (tool) {
      case "bold":
        exec("bold");
        break;
      case "italic":
        exec("italic");
        break;
      case "indent":
      case "outdent":
        exec(tool);
        break;
      case "ul":
        exec("insertUnorderedList");
        break;
      case "ol":
        exec("insertOrderedList");
        break;
      case "h2":
      case "h3":
      case "pre":
        exec(
          "formatBlock",
          false,
          this.#closest(tool === "pre" ? "pre" : tool) ? "p" : tool,
        );
        break;
      case "quote":
        this.#toggleQuote();
        break;
      case "code":
        this.#toggleCode();
        break;
      case "link":
        this.#link();
        break;
    }
    this.#read();
    this.#syncToolbar();
  }

  /**
   * Wraps the block holding the caret in a quote, or unwraps the quote it is
   * in. Done by hand, not with `formatBlock`, so a quote always holds
   * paragraphs, as one parsed from Markdown does.
   */
  #toggleQuote() {
    const { anchorNode, anchorOffset } = getSelection();
    const quote = this.#closest("blockquote");
    if (quote) {
      quote.replaceWith(...quote.childNodes);
    } else {
      const block = this.#block();
      if (!block) return;
      const wrapper = document.createElement("blockquote");
      block.replaceWith(wrapper);
      wrapper.append(block);
    }
    // Moving nodes drops the caret, so put it back where it was.
    this.#caretAt(anchorNode, anchorOffset);
  }

  #toggleCode() {
    const existing = this.#closest("code");
    const selection = getSelection();
    if (existing) {
      existing.replaceWith(...existing.childNodes);
    } else if (selection.rangeCount && !selection.isCollapsed) {
      const range = selection.getRangeAt(0);
      const code = document.createElement("code");
      code.append(range.extractContents());
      range.insertNode(code);
      selection.selectAllChildren(code);
    }
  }

  #link() {
    const existing = this.#closest("a");
    const url = prompt(
      "Link address",
      existing?.getAttribute("href") ?? "https://",
    );
    if (url === null) return;
    const href = safeUrl(url);
    if (href) document.execCommand("createLink", false, href);
    else document.execCommand("unlink");
  }

  #syncToolbar() {
    if (!this.#surface || this.#source) return;
    const node = getSelection()?.anchorNode;
    if (!node || !this.#surface.contains(node)) return;
    const active = {
      bold: this.#closest("strong, b"),
      italic: this.#closest("em, i"),
      code: this.#closest("code:not(pre code)"),
      link: this.#closest("a"),
      h2: this.#closest("h2"),
      h3: this.#closest("h3"),
      ul: this.#closest("ul"),
      ol: this.#closest("ol"),
      quote: this.#closest("blockquote"),
      pre: this.#closest("pre"),
    };
    for (const b of this.#toolbar.querySelectorAll("button[aria-pressed]")) {
      if (b !== this.#modeButton) {
        b.setAttribute("aria-pressed", String(!!active[b.dataset.tool]));
      }
    }
    this.#syncButtons();
  }
}

/** Strips the common leading whitespace and surrounding blank lines. */
function dedent(text) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const indents = lines.filter((l) => l.trim()).map((l) =>
    l.match(/^\s*/)[0].length
  );
  const strip = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(strip)).join("\n").trim();
}
