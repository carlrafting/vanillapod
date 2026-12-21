import { assert, assertEquals } from "@std/assert";
import { chromium } from "playwright";
import { baseURL, startServer } from "./helpers.ts";

const packageVersion = (path: string) =>
  JSON.parse(Deno.readTextFileSync(new URL(path, import.meta.url))).version;

const pages = [
  ["/docs/", "Introduction"],
  ["/docs/getting-started/", "Getting started"],
  ["/docs/elements/", "Creating elements"],
  ["/docs/enhancing-markup/", "Enhancing markup"],
  ["/docs/state/", "State and effects"],
  ["/docs/using-components/", "Using components"],
  ["/docs/contributing/", "Contributing"],
];

Deno.test("Docs pages in Chromium", async (t) => {
  const server = await startServer();
  const browser = await chromium.launch({ channel: "chromium" });

  try {
    const page = await browser.newPage();

    await t.step(
      "home footer balances the orange band in light mode",
      async () => {
        for (const theme of ["light", "dark"]) {
          await page.goto(`${baseURL}/`);
          await page.evaluate((value) => {
            document.documentElement.dataset.theme = value;
          }, theme);
          const homeColors = await page.evaluate(() => ({
            footer: getComputedStyle(document.querySelector(".site-footer")!)
              .backgroundColor,
            border: getComputedStyle(document.querySelector(".site-footer")!)
              .borderBlockStartColor,
            page: getComputedStyle(document.documentElement).backgroundColor,
          }));
          await page.goto(`${baseURL}/docs/`);
          await page.evaluate((value) => {
            document.documentElement.dataset.theme = value;
          }, theme);
          const docsFooter = await page.locator(".site-footer").evaluate((
            el,
          ) => ({
            background: getComputedStyle(el).backgroundColor,
            border: getComputedStyle(el).borderBlockStartColor,
          }));
          if (theme === "light") {
            assertEquals(homeColors.footer, homeColors.page);
            assert(homeColors.footer !== docsFooter.background);
            assertEquals(homeColors.border, "rgba(0, 0, 0, 0)");
            assert(homeColors.border !== docsFooter.border);
          } else {
            assertEquals(homeColors.footer, docsFooter.background);
            assertEquals(homeColors.border, docsFooter.border);
          }
        }
      },
    );
    await t.step("the home page shows package versions", async () => {
      await page.goto(`${baseURL}/`);
      assertEquals(
        await page.locator(".home-package-version").allInnerTexts(),
        [
          `v${packageVersion("../../dom/deno.json")}`,
          `v${packageVersion("../../state/deno.json")}`,
          `v${packageVersion("../../components/deno.json")}`,
        ],
      );
    });

    await t.step("the sidebar lists every page in order", async () => {
      await page.goto(`${baseURL}/docs/`);
      const links = page.locator(".docs-nav a");
      assertEquals(
        await links.allInnerTexts(),
        pages.map(([, title]) => title),
      );
      assertEquals(
        await page.locator(".docs-nav [aria-current=page]").innerText(),
        "Introduction",
      );
    });

    await t.step("prose links have distinct styling", async () => {
      await page.goto(`${baseURL}/docs/contributing/`);
      const internal = page.locator(
        ".docs-content a[href='/docs/using-components/']",
      ).first();
      const external = page.locator(".docs-content a[href='https://deno.com']")
        .first();

      for (const link of [internal, external]) {
        assertEquals(
          await link.evaluate((element) => {
            const style = getComputedStyle(element);
            const sample = document.createElement("span");
            sample.style.color = "var(--color-accent)";
            element.append(sample);
            const accent = getComputedStyle(sample).color;
            sample.remove();
            return {
              usesAccent: style.color === accent,
              decoration: style.textDecorationLine,
              hasOffset: parseFloat(style.textUnderlineOffset) > 0,
              indicator: getComputedStyle(element, "::after").content,
            };
          }),
          {
            usesAccent: true,
            decoration: "underline",
            hasOffset: true,
            indicator: "none",
          },
        );
      }
      const thickness = () =>
        internal.evaluate((link) =>
          parseFloat(getComputedStyle(link).textDecorationThickness)
        );
      const defaultThickness = await thickness();
      await internal.hover();
      assert(await thickness() > defaultThickness);
      await page.mouse.move(0, 0);
      await internal.focus();
      assert(await thickness() > defaultThickness);
      assertEquals(
        await internal.evaluate((link) => {
          const absolute = link.cloneNode(true) as HTMLAnchorElement;
          absolute.href = new URL(absolute.href).href;
          link.after(absolute);
          const content = getComputedStyle(absolute, "::after").content;
          absolute.remove();
          return content;
        }),
        "none",
      );
      await page.goto(`${baseURL}/docs/state/`);
      const previous = page.locator(".docs-pager a[rel='prev']");
      const pagerStyle = () =>
        previous.evaluate((link) => ({
          usesInheritedColor: getComputedStyle(link).color ===
            getComputedStyle(link.parentElement!).color,
          thickness: getComputedStyle(link).textDecorationThickness,
          decoration: getComputedStyle(link).textDecorationLine,
        }));
      const expectedPagerStyle = {
        usesInheritedColor: true,
        thickness: "auto",
        decoration: "none",
      };
      assertEquals(await pagerStyle(), expectedPagerStyle);
      await previous.hover();
      assertEquals(await pagerStyle(), expectedPagerStyle);
      await page.mouse.move(0, 0);
      await previous.focus();
      assertEquals(await pagerStyle(), expectedPagerStyle);
      const next = page.locator(".docs-pager a[rel='next']");
      assertEquals(
        await next.evaluate((link) => {
          const sample = document.createElement("span");
          sample.style.color = "var(--color-brown-900)";
          link.append(sample);
          const color = getComputedStyle(sample).color;
          sample.remove();
          return {
            usesTileColor: getComputedStyle(link).color === color,
            thickness: getComputedStyle(link).textDecorationThickness,
            decoration: getComputedStyle(link).textDecorationLine,
          };
        }),
        { usesTileColor: true, thickness: "auto", decoration: "none" },
      );
    });

    await t.step("callout and pager shadows match each theme", async () => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(`${baseURL}/docs/getting-started/`);
      const callout = page.locator(".docs-content blockquote").first();
      const next = page.locator(".docs-pager a[rel='next']");

      for (const theme of ["light", "dark"]) {
        await page.evaluate((value) => {
          document.documentElement.dataset.theme = value;
        }, theme);
        const expected = await page.evaluate((value) => {
          const sample = document.createElement("div");
          sample.style.boxShadow = value === "light"
            ? "0 4px 0 var(--color-brand-brown)"
            : "0 4px 0 oklch(from var(--color-night-950) 9% c h)";
          document.body.append(sample);
          const shadow = getComputedStyle(sample).boxShadow;
          sample.remove();
          return shadow;
        }, theme);

        assertEquals(
          await callout.evaluate((el) => getComputedStyle(el).boxShadow),
          expected,
        );
        await page.mouse.move(0, 0);
        await next.blur();
        await page.waitForTimeout(200);
        assertEquals(
          await next.evaluate((el) => getComputedStyle(el).boxShadow),
          expected,
        );
        await next.hover();
        await page.waitForTimeout(200);
        const hoveredShadow = await next.evaluate((el) =>
          getComputedStyle(el).boxShadow
        );
        assert(
          hoveredShadow === expected ||
            hoveredShadow === expected.replace(" 4px ", " 6px "),
        );
      }
      await page.emulateMedia({ reducedMotion: "no-preference" });
    });

    await t.step("Next walks through every page", async () => {
      await page.goto(`${baseURL}/docs/`);
      for (const [index, [path, title]] of pages.entries()) {
        await page.waitForURL(`${baseURL}${path}`);
        assertEquals(await page.locator("header h1").innerText(), title);
        assertEquals(
          await page.locator(".docs-nav [aria-current=page]").innerText(),
          title,
        );
        // Every page after the introduction has code examples, and each
        // language on the page is highlighted. Checked per language, not per
        // block: a one-line command such as `deno task serve` has no tokens.
        const blocks = await page.locator(".docs-content pre code")
          .evaluateAll((codes) =>
            codes.map((code) => ({
              language: code.className,
              tokens: code.querySelectorAll(".token").length,
            }))
          );
        if (index > 0) assert(blocks.length > 0, `${path} has code`);
        for (const language of new Set(blocks.map((b) => b.language))) {
          assert(
            blocks.some((b) => b.language === language && b.tokens > 0),
            `${path}: ${language} is highlighted`,
          );
        }
        // Each code block sits in a captioned pane with a working copy
        // button, shown once the page's script has run.
        const panes = page.locator(".docs-content .code-pane");
        assertEquals(await panes.count(), blocks.length);
        for (const button of await panes.locator(".copy-button").all()) {
          assert(await button.isVisible(), `${path}: copy button shown`);
        }
        const next = page.locator(".docs-pager a[rel=next]");
        if (index < pages.length - 1) await next.click();
        else assertEquals(await next.count(), 0);
      }
    });

    await t.step("links between docs pages resolve", async () => {
      const hrefs = new Set<string>();
      for (const [path] of pages) {
        await page.goto(`${baseURL}${path}`);
        for (
          const href of await page.locator(".docs-content a[href^='/']")
            .evaluateAll((links) =>
              links.map((link) => link.getAttribute("href")!.split("#")[0])
            )
        ) hrefs.add(href);
      }
      for (const href of hrefs) {
        const response = await fetch(`${baseURL}${href}`);
        await response.body?.cancel();
        assert(response.ok, `${href} returned ${response.status}`);
      }
    });
  } finally {
    await browser.close();
    await server?.kill();
  }
});
