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

    const carousel = page.locator("image-carousel").first();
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
      assertEquals(
        await carousel.locator("[data-counter]").innerText(),
        "1 / 4",
      );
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

    await t.step("shows a counter", async () => {
      const counter = carousel.locator("[data-counter]");
      assertEquals(await counter.innerText(), "4 / 4");
      await prev.click();
      await waitForIndex(2);
      assertEquals(await counter.innerText(), "3 / 4");
    });

    await t.step("shows dots that move to their slide", async () => {
      await carousel.evaluate((el) => el.setAttribute("indicator", "dots"));
      assertEquals(await carousel.locator("[data-counter]").count(), 0);
      const dots = carousel.locator("[data-dots] button");
      assertEquals(await dots.count(), 4);
      assertEquals(await dots.nth(2).getAttribute("aria-current"), "true");
      await dots.nth(0).click();
      await waitForIndex(0);
      assertEquals(await dots.nth(0).getAttribute("aria-current"), "true");
      assertEquals(await dots.nth(2).getAttribute("aria-current"), null);
    });

    // A carousel of its own, rotating quickly, at the end of the page.
    const addRotating = (id: string) =>
      page.evaluate((id) => {
        const first = document.querySelector("image-carousel")!;
        const el = document.createElement("image-carousel");
        el.id = id;
        el.setAttribute("aria-label", "Rotating");
        el.setAttribute("autoplay", "200");
        el.append(first.querySelector("ul")!.cloneNode(true));
        document.body.append(el);
      }, id);
    const indexOf = (id: string) =>
      page.locator(`#${id}`).getAttribute("index");

    await t.step("rotates with autoplay, and wraps around", async () => {
      await page.mouse.move(0, 0);
      await addRotating("rotating");
      const rotating = page.locator("#rotating");
      const button = rotating.locator("[data-play]");
      assertEquals(
        await button.getAttribute("aria-label"),
        "Stop slide rotation",
      );
      assertEquals(
        await rotating.evaluate((el) =>
          el.firstElementChild?.matches("[data-play]")
        ),
        true,
      );
      assertEquals(
        await rotating.locator("ul").getAttribute("aria-live"),
        "off",
      );
      await page.waitForFunction(() =>
        document.querySelector("#rotating")!.getAttribute("index") === "3"
      );
      await page.waitForFunction(() =>
        document.querySelector("#rotating")!.getAttribute("index") === "0"
      );
    });

    await t.step("pauses while hovered", async () => {
      const rotating = page.locator("#rotating");
      await rotating.locator("ul").hover();
      const before = await indexOf("rotating");
      await page.waitForTimeout(600);
      assertEquals(await indexOf("rotating"), before);
      assertEquals(await rotating.getAttribute("playing"), "");
      await page.mouse.move(0, 0);
      await page.waitForFunction(
        (before) =>
          document.querySelector("#rotating")!.getAttribute("index") !== before,
        before,
      );
    });

    await t.step("stops and starts with the rotation button", async () => {
      const rotating = page.locator("#rotating");
      const button = rotating.locator("[data-play]");
      await button.click();
      await page.mouse.move(0, 0);
      assertEquals(await rotating.getAttribute("playing"), null);
      assertEquals(
        await button.getAttribute("aria-label"),
        "Start slide rotation",
      );
      assertEquals(
        await rotating.locator("ul").getAttribute("aria-live"),
        "polite",
      );
      const before = await indexOf("rotating");
      await page.waitForTimeout(600);
      assertEquals(await indexOf("rotating"), before);
      await button.click();
      await page.mouse.move(0, 0);
      assertEquals(await rotating.getAttribute("playing"), "");
    });

    await t.step("stops once focus moves into the carousel", async () => {
      const rotating = page.locator("#rotating");
      await rotating.locator("ul").focus();
      assertEquals(await rotating.getAttribute("playing"), null);
      await rotating.evaluate((el) => el.remove());
    });

    await t.step(
      "doesn't rotate when reduced motion is preferred",
      async () => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await addRotating("still");
        const still = page.locator("#still");
        assertEquals(await still.getAttribute("playing"), null);
        await page.waitForTimeout(600);
        assertEquals(await indexOf("still"), "0");
        await page.emulateMedia({ reducedMotion: null });
      },
    );

    await t.step("reports no page errors", () => {
      assertEquals(errors, []);
    });
  } finally {
    await browser.close();
    await server?.kill();
  }
});
