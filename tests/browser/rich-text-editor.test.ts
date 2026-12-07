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

    await t.step(
      "uses marked, or the built-in parser as a fallback",
      async () => {
        const parser = await page.locator("#rte-parser").innerText();
        console.log(`parser in use: ${parser}`);
        assertEquals(["built-in", "marked"].includes(parser), true);
      },
    );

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
