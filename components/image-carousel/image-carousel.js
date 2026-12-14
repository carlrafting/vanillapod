/**
 * A carousel of images, or any slides, in a scroll-snapping list.
 *
 * Scrolling, swiping and scroll snapping come from the stylesheet, so they
 * work before the element is defined. The element adds previous and next
 * buttons, arrow, Home and End keys on the list, slide labels, and keeps the
 * `index` attribute in sync with the slide in view.
 *
 * ```html
 * <image-carousel aria-label="Photos">
 *   <ul>
 *     <li><img src="one.jpg" alt="…"></li>
 *     <li><img src="two.jpg" alt="…"></li>
 *   </ul>
 *   <button type="button" data-prev aria-label="Previous slide" disabled>‹</button>
 *   <button type="button" data-next aria-label="Next slide" disabled>›</button>
 * </image-carousel>
 * ```
 *
 * Fires `slidechange`, with `event.detail.index`, when the current slide
 * changes.
 */
export class ImageCarousel extends HTMLElement {
  static get tagName() {
    return "image-carousel";
  }
  static get observedAttributes() {
    return ["index"];
  }

  #index = 0;
  /** The list this element listens to, kept so it can stop listening. */
  #track = null;
  /** Timer that stands in for `scrollend` in browsers without it. */
  #scrollTimer = 0;

  /** The list of slides: the element's first `<ul>` or `<ol>` child. */
  get track() {
    return this.querySelector(":scope > ul, :scope > ol");
  }
  get slides() {
    return [...(this.track?.children ?? [])];
  }
  get prevButton() {
    return this.querySelector("[data-prev]");
  }
  get nextButton() {
    return this.querySelector("[data-next]");
  }

  /** Index of the current slide, starting at 0. */
  get index() {
    return this.#index;
  }
  set index(value) {
    this.goTo(value);
  }

  connectedCallback() {
    const track = this.track;
    if (!track) return;
    if (!this.hasAttribute("role")) this.setAttribute("role", "region");
    if (!this.hasAttribute("aria-roledescription")) {
      this.setAttribute("aria-roledescription", "carousel");
    }
    const slides = this.slides;
    slides.forEach((slide, i) => {
      slide.setAttribute("role", "group");
      slide.setAttribute("aria-roledescription", "slide");
      slide.setAttribute("aria-label", `${i + 1} of ${slides.length}`);
    });
    // The list can be focused, so it can be scrolled with the keyboard, and
    // announces the slide that comes into view.
    if (!track.hasAttribute("tabindex")) track.tabIndex = 0;
    track.setAttribute("aria-live", "polite");
    for (const button of [this.prevButton, this.nextButton]) {
      button?.removeAttribute("disabled");
    }

    this.#track = track;
    this.addEventListener("click", this);
    this.addEventListener("keydown", this);
    track.addEventListener("scroll", this, { passive: true });
    track.addEventListener("scrollend", this);

    const start = this.#clamp(Number(this.getAttribute("index") ?? 0));
    this.#update(start, { notify: false });
    this.#scrollTo(start, "instant");
    this.setAttribute("loaded", "");
  }

  disconnectedCallback() {
    this.removeEventListener("click", this);
    this.removeEventListener("keydown", this);
    this.#track?.removeEventListener("scroll", this);
    this.#track?.removeEventListener("scrollend", this);
    this.#track = null;
    clearTimeout(this.#scrollTimer);
    this.removeAttribute("loaded");
  }

  attributeChangedCallback(name, _prev, next) {
    if (name !== "index" || !this.hasAttribute("loaded")) return;
    const index = this.#clamp(Number(next));
    if (index !== this.#index) this.goTo(index);
  }

  /** Shows the slide at `index`, clamped to the first and last slide. */
  goTo(index) {
    const target = this.#clamp(Number(index));
    this.#update(target);
    this.#scrollTo(target);
  }
  next() {
    this.goTo(this.#index + 1);
  }
  prev() {
    this.goTo(this.#index - 1);
  }

  handleEvent(event) {
    switch (event.type) {
      case "click": {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const button = target.closest("[data-prev], [data-next]");
        if (!button || button.getAttribute("aria-disabled") === "true") return;
        if (button.hasAttribute("data-prev")) this.prev();
        else this.next();
        return;
      }
      case "keydown": {
        if (event.target !== this.#track) return;
        const last = this.slides.length - 1;
        const index = {
          ArrowRight: this.#index + 1,
          ArrowLeft: this.#index - 1,
          Home: 0,
          End: last,
        }[event.key];
        if (index === undefined) return;
        event.preventDefault();
        this.goTo(index);
        return;
      }
      case "scroll":
        // Browsers with `scrollend` settle the slide there.
        if ("onscrollend" in globalThis) return;
        clearTimeout(this.#scrollTimer);
        this.#scrollTimer = setTimeout(() => this.#settle(), 100);
        return;
      case "scrollend":
        this.#settle();
        return;
    }
  }

  /** Makes the slide nearest the list's start the current one. */
  #settle() {
    const track = this.#track;
    if (!track) return;
    const start = track.getBoundingClientRect().left;
    let nearest = this.#index;
    let distance = Infinity;
    this.slides.forEach((slide, i) => {
      const d = Math.abs(slide.getBoundingClientRect().left - start);
      if (d < distance) {
        distance = d;
        nearest = i;
      }
    });
    this.#update(nearest);
  }

  #clamp(index) {
    const last = Math.max(this.slides.length - 1, 0);
    return Math.min(Math.max(Number.isFinite(index) ? index : 0, 0), last);
  }

  #scrollTo(index, behavior) {
    const track = this.#track;
    const slide = this.slides[index];
    if (!track || !slide) return;
    const left = track.scrollLeft + slide.getBoundingClientRect().left -
      track.getBoundingClientRect().left;
    // Without a behavior, the stylesheet's `scroll-behavior` decides, which
    // is smooth unless reduced motion is preferred.
    track.scrollTo(behavior ? { left, behavior } : { left });
  }

  #update(index, { notify = true } = {}) {
    const changed = index !== this.#index;
    this.#index = index;
    const slides = this.slides;
    slides.forEach((slide, i) => {
      const current = i === index;
      // Slides out of view are skipped by Tab and by screen readers.
      slide.inert = !current;
      if (current) slide.setAttribute("aria-current", "true");
      else slide.removeAttribute("aria-current");
    });
    this.prevButton?.setAttribute("aria-disabled", String(index === 0));
    this.nextButton?.setAttribute(
      "aria-disabled",
      String(index >= slides.length - 1),
    );
    if (this.getAttribute("index") !== String(index)) {
      this.setAttribute("index", String(index));
    }
    if (changed && notify) {
      this.dispatchEvent(
        new CustomEvent("slidechange", { bubbles: true, detail: { index } }),
      );
    }
  }
}
