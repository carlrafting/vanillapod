import { assertEquals, assertStringIncludes } from "@std/assert";
import { chromium } from "playwright";
import { baseURL, startServer } from "./helpers.ts";

Deno.test("Rich text editor in Chromium", async (t) => {
  const server = await startServer();
  const browser = await chromium.launch({ channel: "chromium" });

  try {
    const page = await browser.newPage();
    await page.goto(`${baseURL}/components/rich-text-editor/`);
    const surface = page.locator("rich-text-editor [role=textbox]");
    const value = () =>
      page.evaluate(() =>
        (document.querySelector("rich-text-editor") as any).value
      );
    await surface.waitFor();

    await t.step("the demo loads no third-party code", async () => {
      const hosts = await page.evaluate(() =>
        performance.getEntriesByType("resource")
          .map((r) => new URL(r.name).host)
          .filter((host) => host !== location.host)
      );
      assertEquals(hosts.filter((h) => h.includes("jsdelivr")), []);
    });

    await t.step("renders the starting Markdown", async () => {
      assertEquals(
        await page.locator("rich-text-editor textarea").isVisible(),
        false,
      );
      assertEquals(await surface.locator("h1").innerText(), "Hello");
      assertEquals(await surface.locator("ul li").count(), 2);
      assertEquals(await surface.locator("blockquote").count(), 1);
      assertStringIncludes(await value(), "# Hello");
    });

    await t.step("the toolbar formats the selection", async () => {
      await surface.locator("p").first().click({ clickCount: 3 });
      await page.click("[data-tool=bold]");
      assertEquals(
        await page.getAttribute("[data-tool=bold]", "aria-pressed"),
        "true",
      );
      assertStringIncludes(await value(), "**Edit this");
    });

    await t.step("typing Markdown shortcuts formats the block", async () => {
      await page.evaluate(() => {
        (document.querySelector("rich-text-editor") as any).value = "";
      });
      await surface.click();
      await page.keyboard.type("## Title");
      await page.keyboard.press("Enter");
      await page.keyboard.type("- one");
      await page.keyboard.press("Enter");
      await page.keyboard.type("two");
      assertEquals(await value(), "## Title\n\n- one\n- two");
    });

    await t.step("the Markdown view edits the source", async () => {
      await page.click(".rte-mode");
      const source = page.locator("rich-text-editor textarea");
      assertEquals(await source.inputValue(), "## Title\n\n- one\n- two");
      await source.fill("plain **bold**");
      await page.click(".rte-mode");
      assertEquals(await surface.locator("strong").innerText(), "bold");
      assertEquals(await value(), "plain **bold**");
    });

    const html = () => surface.innerHTML();
    const setValue = (markdown: string) =>
      page.evaluate((md) => {
        // deno-lint-ignore no-explicit-any
        (document.querySelector("rich-text-editor") as any).value = md;
      }, markdown);

    await t.step("Enter on an empty line leaves a block quote", async () => {
      await setValue("para\n\n> quoted");
      await surface.locator("blockquote").click();
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      await page.keyboard.type("after");
      assertEquals(
        await html(),
        "<p>para</p><blockquote><p>quoted</p></blockquote><p>after</p>",
      );
      assertEquals(await value(), "para\n\n> quoted\n\nafter");
    });

    await t.step("Enter on an empty middle line splits the quote", async () => {
      await setValue("> one\n>\n> two");
      await surface.locator("blockquote p").first().click();
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      await page.keyboard.type("mid");
      assertEquals(await value(), "> one\n\nmid\n\n> two");
    });

    await t.step("a quote made with the toolbar can be left too", async () => {
      await setValue("");
      await surface.click();
      await page.keyboard.type("quoted");
      await page.click("[data-tool=quote]");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      await page.keyboard.type("after");
      assertEquals(
        await surface.locator("blockquote", { hasText: "after" }).count(),
        0,
      );
      assertEquals(await value(), "> quoted\n\nafter");
    });

    await t.step("a second Enter leaves a code block", async () => {
      await setValue("```\ncode\n```");
      await surface.locator("pre").click();
      await page.keyboard.press("Control+End");
      await page.keyboard.press("Enter");
      await page.keyboard.type("more");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      await page.keyboard.type("after");
      assertEquals(await value(), "```\ncode\nmore\n```\n\nafter");
    });

    await t.step("Enter on an empty list item leaves the list", async () => {
      const enterTwice = async (item: number, text: string) => {
        await surface.locator("li").nth(item).click();
        await page.keyboard.press("End");
        await page.keyboard.press("Enter");
        await page.keyboard.press("Enter");
        await page.keyboard.type(text);
      };
      await setValue("- a\n- b");
      await enterTwice(1, "after");
      assertEquals(await value(), "- a\n- b\n\nafter");
      await setValue("1. a\n2. b\n3. c");
      await enterTwice(0, "mid");
      assertEquals(await value(), "1. a\n\nmid\n\n1. b\n2. c");
      // A nested item moves out one level at a time.
      await setValue("- a\n  - b\n- c");
      await enterTwice(1, "x");
      assertEquals(await value(), "- a\n  - b\n- x\n- c");
    });

    await t.step("indent buttons nest and unnest list items", async () => {
      await setValue("- a\n- b\n- c\n\npara");
      const enabled = async (n: string) => {
        await page.waitForTimeout(100); // selectionchange is asynchronous
        return btn(n).isEnabled();
      };
      const btn = (n: string) =>
        page.locator(`rich-text-editor button[data-tool=${n}]`);
      await surface.locator("li").nth(1).click();
      assertEquals(await enabled("indent"), true);
      assertEquals(await enabled("outdent"), false);
      await btn("indent").click();
      assertEquals(await value(), "- a\n  - b\n- c\n\npara");
      // No page margin splits the outer list around the nested one.
      assertEquals(
        await surface.locator("ul ul").evaluate((el) =>
          getComputedStyle(el).marginBlockEnd
        ),
        "0px",
      );
      assertEquals(await enabled("outdent"), true);
      await btn("outdent").click();
      assertEquals(await value(), "- a\n- b\n- c\n\npara");
      // The first item has nothing to nest under; paragraphs are not lists.
      await surface.locator("li").first().click();
      assertEquals(await enabled("indent"), false);
      await surface.locator("p").click();
      assertEquals(await enabled("indent"), false);
      assertEquals(await enabled("outdent"), false);
    });

    await t.step("Tab nests, and only traps focus when it can", async () => {
      await setValue("1. a\n2. b\n\npara");
      await surface.locator("li").nth(1).click();
      await page.keyboard.press("Tab");
      assertEquals(
        await value(),
        "1. a\n   - b\n\npara".replace("- b", "1. b"),
      );
      await page.keyboard.press("Shift+Tab");
      assertEquals(await value(), "1. a\n2. b\n\npara");
      // Cannot outdent a top-level item: Tab keys move focus out instead.
      await page.keyboard.press("Shift+Tab");
      assertEquals(
        await page.evaluate(() =>
          !!document.activeElement?.closest("[contenteditable=true]")
        ),
        false,
      );
    });

    await t.step(
      "the toolbar keeps a tab stop when buttons are disabled",
      async () => {
        const tabStops = () =>
          page.$$eval(
            "rich-text-editor .rte-toolbar button",
            (buttons) =>
              (buttons as HTMLButtonElement[])
                .filter((b) => b.tabIndex === 0 && !b.disabled)
                .map((b) => b.dataset.tool ?? "mode"),
          );
        const editor = "rich-text-editor";
        assertEquals((await tabStops()).length, 1);
        await page.$eval(editor, (el) => el.setAttribute("readonly", ""));
        assertEquals(await tabStops(), ["mode"]);
        await page.$eval(editor, (el) => el.removeAttribute("readonly"));
        await page.click(".rte-mode");
        assertEquals(await tabStops(), ["mode"]);
        await page.click(".rte-mode");
        assertEquals((await tabStops()).length, 1);
        // Leaving the Markdown view does not enable moves that cannot apply.
        assertEquals(
          await page.locator("[data-tool=indent]").isDisabled(),
          true,
        );
      },
    );

    await t.step("visible button text starts the accessible name", async () => {
      const names = await page.$$eval(
        "rich-text-editor .rte-toolbar button",
        (buttons) =>
          buttons.map((b) => [b.textContent!, b.getAttribute("aria-label")]),
      );
      for (const [text, name] of names) {
        // Symbols such as "{ }" are named for what they do.
        const word = (text ?? "").replace(/^[^\p{L}]+/u, "").toLowerCase();
        if (!word || !name) continue;
        assertEquals(name.toLowerCase().startsWith(word), true, name);
      }
    });

    await t.step(
      "link addresses with spaces and parentheses round-trip",
      async () => {
        await setValue("");
        await page.evaluate(() => {
          const editor = document.querySelector("rich-text-editor")!;
          const surface = editor.querySelector("[role=textbox]")!;
          surface.innerHTML =
            '<p><a href="/a b(c">x</a> <a href="https://w.org/A_(b)">y</a></p>';
          surface.dispatchEvent(new InputEvent("input"));
        });
        const markdown = await value();
        assertEquals(markdown, "[x](/a%20b%28c) [y](https://w.org/A_(b))");
        await setValue(markdown);
        assertEquals(
          await surface.locator("a").evaluateAll((as) =>
            as.map((a) => a.getAttribute("href"))
          ),
          ["/a%20b%28c", "https://w.org/A_(b)"],
        );
      },
    );

    await t.step("keeps updating the toolbar after a move", async () => {
      await setValue("plain **bold**");
      await page.evaluate(() => {
        const editor = document.querySelector("rich-text-editor")!;
        editor.parentElement!.append(editor);
      });
      await surface.locator("strong").click();
      await page.waitForTimeout(100);
      assertEquals(
        await page.getAttribute("[data-tool=bold]", "aria-pressed"),
        "true",
      );
      await page.evaluate(() => {
        const form = document.querySelector("#rte-demo")!;
        form.prepend(form.querySelector("rich-text-editor")!);
      });
    });

    await t.step("value can be set before the element connects", async () => {
      const result = await page.evaluate(() => {
        // deno-lint-ignore no-explicit-any
        const el = document.createElement("rich-text-editor") as any;
        el.value = "**early**";
        document.body.append(el);
        const out = [el.value, el.querySelector("strong")?.textContent];
        el.remove();
        return out;
      });
      assertEquals(result, ["**early**", "early"]);
    });

    await t.step("required blocks submission while empty", async () => {
      const state = await page.evaluate(() => {
        // deno-lint-ignore no-explicit-any
        const el = document.querySelector("rich-text-editor") as any;
        el.required = true;
        el.value = "";
        const empty = [el.checkValidity(), el.validity.valueMissing];
        el.value = "text";
        const filled = el.checkValidity();
        el.required = false;
        return [...empty, filled];
      });
      assertEquals(state, [false, true, true]);
    });

    await t.step("submits the Markdown with the form", async () => {
      await setValue("plain **bold**");
      const data = await page.evaluate(() =>
        new FormData(document.querySelector("#rte-demo") as HTMLFormElement)
          .get("body")
      );
      assertEquals(data, "plain **bold**");
    });
  } finally {
    await browser.close();
    await server?.kill();
  }
});
