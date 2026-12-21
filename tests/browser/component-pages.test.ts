import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { chromium } from "playwright";
import { baseURL, startServer } from "./helpers.ts";

Deno.test("Component pages in Chromium", async (t) => {
  const server = await startServer();
  const browser = await chromium.launch({ channel: "chromium" });

  try {
    const page = await browser.newPage();

    await t.step("the list shows every component as a card", async () => {
      await page.goto(`${baseURL}/components/`);
      const cards = page.locator(".component-card");
      assert((await cards.count()) >= 20);
      assertEquals(
        await page.locator(".component-filter [aria-current=page]").innerText(),
        "All",
      );
      // Every card has a drawing and says whether it needs JavaScript.
      assertEquals(
        await page.locator(".component-card .component-card-preview svg")
          .count(),
        await cards.count(),
      );
      const tabs = page.locator(".component-card", { hasText: "Tabs" });
      assertEquals(
        (await tabs.locator(".component-card-kind").innerText()).trim(),
        "CSS + JS",
      );
      const badge = page.locator(".component-card", { hasText: "Badge" });
      assertEquals(
        (await badge.locator(".component-card-kind").innerText()).trim(),
        "CSS only",
      );
      await page.locator(".component-card h2 a", { hasText: "Tabs" }).click();
      await page.waitForURL(`${baseURL}/components/tabs/`);
    });

    await t.step("card shadows match each theme", async () => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(`${baseURL}/components/`);
      const card = page.locator(".component-card").first();
      const link = card.locator("h2 a");

      for (const theme of ["light", "dark"]) {
        await page.mouse.move(0, 0);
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
          await card.evaluate((element) => getComputedStyle(element).boxShadow),
          expected,
        );
        await link.hover();
        assertEquals(
          await card.evaluate((element) => getComputedStyle(element).boxShadow),
          expected.replace(" 4px ", " 7px "),
        );
      }
      await page.emulateMedia({ reducedMotion: "no-preference" });
    });

    await t.step("search filters cards and restores the list", async () => {
      await page.goto(`${baseURL}/components/`);
      const cards = page.locator(".component-card");
      const visibleCards = page.locator(".component-card:visible");
      const total = await cards.count();
      const search = page.getByRole("searchbox", { name: "Search components" });
      const results = page.locator(".component-search-results");

      await search.fill("  TaBs  ");
      assertEquals(await visibleCards.count(), 1);
      assertEquals(await visibleCards.locator("h2").innerText(), "Tabs");
      assertEquals(await results.innerText(), "1 component found");

      await search.fill("clipboard");
      assertEquals(await visibleCards.locator("h2").innerText(), "Copy Button");
      await search.fill("disclosure");
      assert(
        (await visibleCards.locator("h2").allInnerTexts()).includes(
          "Accordion",
        ),
      );
      await search.fill("nonexistent component");
      assertEquals(await visibleCards.count(), 0);
      assertEquals(await results.innerText(), "0 components found");

      await search.fill("");
      assertEquals(await visibleCards.count(), total);
      assertEquals(await results.textContent(), "");
      assertStringIncludes(
        await page.locator(".component-count").innerText(),
        `${total} components`,
      );
    });

    await t.step("search stays within the selected tag", async () => {
      await page.goto(`${baseURL}/components/tags/javascript/`);
      const search = page.getByRole("searchbox", { name: "Search components" });
      await search.fill("tabs");
      assertEquals(
        await page.locator(".component-card:visible h2").innerText(),
        "Tabs",
      );
      await search.fill("accordion");
      assertEquals(await page.locator(".component-card:visible").count(), 0);
      await search.fill("");
      assertStringIncludes(
        await page.locator(".component-count").innerText(),
        "tagged javascript",
      );
    });

    await t.step("the component list works without JavaScript", async () => {
      const context = await browser.newContext({ javaScriptEnabled: false });
      try {
        const noScriptPage = await context.newPage();
        await noScriptPage.goto(`${baseURL}/components/`);
        assert(!(await noScriptPage.locator(".component-search").isVisible()));
        assert(
          (await noScriptPage.locator(".component-card:visible").count()) >= 20,
        );
        assert(await noScriptPage.locator(".component-count").isVisible());
      } finally {
        await context.close();
      }
    });

    await t.step("a tag link filters the list", async () => {
      await page.goto(`${baseURL}/components/`);
      const all = await page.locator(".component-card").count();
      await page.locator(".component-filter a", { hasText: "javascript" })
        .click();
      await page.waitForURL(`${baseURL}/components/tags/javascript/`);
      const cards = page.locator(".component-card");
      const count = await cards.count();
      assert(count > 0 && count < all, `${count} of ${all}`);
      for (
        const tags of await cards.locator(".component-tags").allInnerTexts()
      ) {
        assertStringIncludes(tags, "javascript");
      }
      assertEquals(
        await page.locator(".component-filter [aria-current=page]").innerText(),
        "javascript",
      );
      assertStringIncludes(
        await page.locator(".component-count").innerText(),
        `${count} components tagged javascript`,
      );
    });

    await t.step(
      "a component page documents and demos the component",
      async () => {
        await page.goto(`${baseURL}/components/tabs/`);
        const headings = await page.locator(".component-page section > h2")
          .allInnerTexts();
        assertEquals(headings, [
          "Demo",
          "Install",
          "Usage",
          "Accessibility",
          "Custom properties",
          "Source",
        ]);

        // Install snippets load the stylesheet and the module's export.
        const install = await page.locator("#install ~ .code-pane pre")
          .allInnerTexts();
        assertEquals(
          await page.locator("#install ~ .code-pane figcaption")
            .evaluateAll((captions) =>
              captions.map((caption) => caption.firstChild?.textContent)
            ),
          ["Styles", "Module"],
        );
        assertEquals(install.length, 2);
        assertStringIncludes(install[0], "/components/tabs/styles.css");
        assertStringIncludes(install[1], '"@vanillapod/dom"');
        assertStringIncludes(install[1], "import { initTabs }");

        // The demo still works inside the layout.
        await page.getByRole("tab", { name: "Two" }).click();
        assertEquals(
          await page.getByRole("tab", { name: "Two" }).getAttribute(
            "aria-selected",
          ),
          "true",
        );

        // Defaults are read from styles.css; descriptions from front matter.
        const row = page.locator(".component-table tbody tr", {
          hasText: "--tabs-gap",
        });
        assertEquals(
          await row.locator("td").allInnerTexts(),
          ["0.25rem", "Space between tabs."],
        );

        assertEquals(
          await page.locator(".component-source summary").allInnerTexts(),
          ["index.html", "styles.css", "tabs.js"],
        );
        const js = page.locator(".component-source").filter({
          has: page.locator("summary", { hasText: /^tabs\.js$/ }),
        });
        await js.locator("summary").click();
        assertStringIncludes(
          await js.locator("pre").innerText(),
          "export function initTabs",
        );
      },
    );

    await t.step(
      "code highlight demos Prism-highlighted JavaScript",
      async () => {
        await page.goto(`${baseURL}/components/code-highlight/`);
        const code = page.locator(".component-demo code");
        assertEquals(await code.getAttribute("class"), "language-js");
        assert((await code.locator(".token").count()) > 0);

        const usage = await page.locator('[aria-labelledby="usage"]')
          .innerText();
        assertStringIncludes(usage, "does not highlight code by itself");
        assertStringIncludes(usage, "Prism.highlightAll()");
      },
    );

    await t.step("previous and next links walk the list in order", async () => {
      await page.goto(`${baseURL}/components/tabs/`);
      assertEquals(
        await page.locator(".component-pager a[rel=prev]").getAttribute("href"),
        "/components/table/",
      );
      await page.locator(".component-pager a[rel=next]").click();
      await page.waitForURL(`${baseURL}/components/theme-toggle/`);
    });

    await t.step("the global nav marks the Components section", async () => {
      await page.goto(`${baseURL}/components/tabs/`);
      assertEquals(
        await page.locator("#global-nav strong").innerText(),
        "Components",
      );
      assertEquals(
        await page.locator("#global-nav [aria-current=page]").count(),
        0,
      );
    });

    await t.step(
      "pages without JavaScript or custom properties skip those sections",
      async () => {
        await page.goto(`${baseURL}/components/visually-hidden/`);
        const headings = await page.locator(".component-page section > h2")
          .allInnerTexts();
        assertEquals(headings, [
          "Demo",
          "Install",
          "Usage",
          "Accessibility",
          "Source",
        ]);
        assertEquals(
          await page.locator(".component-source summary").allInnerTexts(),
          ["index.html", "styles.css"],
        );
      },
    );
  } finally {
    await browser.close();
    await server?.kill();
  }
});
