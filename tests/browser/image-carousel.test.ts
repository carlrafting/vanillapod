import { assertEquals } from "@std/assert";
import { chromium } from "playwright";
import { baseURL, startServer } from "./helpers.ts";

Deno.test("Image carousel in Chromium", async (t) => {
  const server = await startServer();
  const browser = await chromium.launch({ channel: "chromium" });

  try {
    const page = await browser.newPage();
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));
    await page.goto(`${baseURL}/components/image-carousel/`);
    await page.waitForSelector("image-carousel[loaded]");

    const carousel = page.locator("image-carousel");
    const slides = carousel.locator("li");
    const prev = carousel.locator("[data-prev]");
    const next = carousel.locator("[data-next]");
    const current = () =>
      carousel.locator("li[aria-current=true]").getAttribute("aria-label");
    // Moves settle once the list stops scrolling.
    const waitForIndex = (index: number) =>
      page.waitForFunction(
        (index) => {
          const el = document.querySelector("image-carousel")!;
          const list = el.querySelector("ul")!;
          const slide = list.children[index];
          return el.getAttribute("index") === String(index) &&
            Math.abs(
                slide.getBoundingClientRect().left -
                  list.getBoundingClientRect().left,
              ) < 1;
        },
        index,
      );

    await t.step("labels the carousel and its slides", async () => {
      assertEquals(await carousel.getAttribute("role"), "region");
      assertEquals(
        await carousel.getAttribute("aria-roledescription"),
        "carousel",
      );
      assertEquals(await slides.nth(2).getAttribute("aria-label"), "3 of 4");
      assertEquals(
        await slides.nth(0).getAttribute("aria-roledescription"),
        "slide",
      );
    });

    await t.step("starts on the first slide", async () => {
      assertEquals(await carousel.getAttribute("index"), "0");
      assertEquals(await current(), "1 of 4");
      assertEquals(await prev.getAttribute("aria-disabled"), "true");
      assertEquals(await next.getAttribute("aria-disabled"), "false");
      assertEquals(await prev.getAttribute("disabled"), null);
      assertEquals(
        await slides.nth(1).evaluate((el) => (el as HTMLElement).inert),
        true,
      );
    });

    await t.step("moves with the next and previous buttons", async () => {
      const events = page.evaluate(() =>
        new Promise<number>((resolve) =>
          document.querySelector("image-carousel")!.addEventListener(
            "slidechange",
            (event) => resolve((event as CustomEvent).detail.index),
            { once: true },
          )
        )
      );
      await next.click();
      assertEquals(await events, 1);
      await waitForIndex(1);
      assertEquals(await current(), "2 of 4");
      assertEquals(await prev.getAttribute("aria-disabled"), "false");
      await prev.click();
      await waitForIndex(0);
      assertEquals(await current(), "1 of 4");
    });

    await t.step("moves with the keyboard", async () => {
      await carousel.locator("ul").focus();
      await page.keyboard.press("End");
      await waitForIndex(3);
      assertEquals(await current(), "4 of 4");
      assertEquals(await next.getAttribute("aria-disabled"), "true");
      await page.keyboard.press("ArrowLeft");
      await waitForIndex(2);
      await page.keyboard.press("Home");
      await waitForIndex(0);
    });

    await t.step("follows the index attribute", async () => {
      await carousel.evaluate((el) => el.setAttribute("index", "2"));
      await waitForIndex(2);
      assertEquals(await current(), "3 of 4");
    });

    await t.step("tracks slides scrolled into view", async () => {
      await carousel.locator("ul").evaluate((list) =>
        list.scrollTo({ left: list.clientWidth * 10, behavior: "instant" })
      );
      await waitForIndex(3);
      assertEquals(await current(), "4 of 4");
    });

    await t.step("reports no page errors", () => {
      assertEquals(errors, []);
    });
  } finally {
    await browser.close();
    await server?.kill();
  }
});
