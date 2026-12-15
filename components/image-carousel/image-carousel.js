/**
 * A carousel of images, or any slides, in a scroll-snapping list.
 *
 * Scrolling, swiping and scroll snapping come from the stylesheet, so they
 * work before the element is defined. The element adds previous and next
 * buttons, arrow, Home and End keys on the list, slide labels, an optional
 * counter or dots, optional automatic rotation, and keeps the `index`
 * attribute in sync with the slide in view.
 *
 * ```html
 * <image-carousel aria-label="Photos" indicator="dots" autoplay="5000">
 *   <ul>
 *     <li><img src="one.jpg" alt="…"></li>
 *     <li><img src="two.jpg" alt="…"></li>
 *   </ul>
 *   <button type="button" data-prev aria-label="Previous slide" disabled>…</button>
 *   <button type="button" data-next aria-label="Next slide" disabled>…</button>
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
    return ["index", "indicator", "autoplay"];
  }

  #index = 0;
  /** The list this element listens to, kept so it can stop listening. */
  #track = null;
  /** Timer that stands in for `scrollend` in browsers without it. */
  #scrollTimer = 0;
  /** Rotation timer, set while slides advance on their own. */
  #rotation = 0;
  /** True once rotation was stopped, by the person or by reduced motion. */
  #stopped = false;
  #hovered = false;

  /** The list of slides: the element's first `<ul>` or `<ol>` child. */
  get track() {
    return this.querySelector(":scope > ul, :scope > ol");
  }
  get slides() {
    return [...(this.track?.children ?? [])];
  }
  get prevButton() {
    return this.querySelector(":scope > [data-prev]");
  }
  get nextButton() {
    return this.querySelector(":scope > [data-next]");
  }
  get playButton() {
    return this.querySelector(":scope > [data-play]");
  }

  /** Index of the current slide, starting at 0. */
  get index() {
    return this.#index;
  }
  set index(value) {
    this.goTo(value);
  }

  /** True while automatic rotation is on, even if hover pauses it. */
  get playing() {
    return this.hasAttribute("playing");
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
    // The list can be focused, so it can be scrolled with the keyboard.
    if (!track.hasAttribute("tabindex")) track.tabIndex = 0;
    for (const button of [this.prevButton, this.nextButton]) {
      button?.removeAttribute("disabled");
    }

    this.#track = track;
    for (const type of events) this.addEventListener(type, this);
    track.addEventListener("scroll", this, { passive: true });
    track.addEventListener("scrollend", this);
    document.addEventListener("visibilitychange", this);

    this.#renderIndicator();
    // Rotation never starts on its own for people who prefer less motion.
    this.#stopped = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.#renderPlayButton();

    const start = this.#clamp(Number(this.getAttribute("index") ?? 0));
    this.#update(start, { notify: false });
    this.#scrollTo(start, "instant");
    this.setAttribute("loaded", "");
    this.#syncRotation();
  }

  disconnectedCallback() {
    for (const type of events) this.removeEventListener(type, this);
    this.#track?.removeEventListener("scroll", this);
    this.#track?.removeEventListener("scrollend", this);
    document.removeEventListener("visibilitychange", this);
    this.#track = null;
    clearTimeout(this.#scrollTimer);
    clearInterval(this.#rotation);
    this.#rotation = 0;
    this.#hovered = false;
    this.removeAttribute("loaded");
  }

  attributeChangedCallback(name, prev, next) {
    if (!this.hasAttribute("loaded") || prev === next) return;
    if (name === "index") {
      const index = this.#clamp(Number(next));
      if (index !== this.#index) this.goTo(index);
    } else if (name === "indicator") {
      this.#renderIndicator();
      this.#update(this.#index, { notify: false });
    } else if (name === "autoplay") {
      this.#renderPlayButton();
      // Restart the timer, so a new interval takes effect.
      clearInterval(this.#rotation);
      this.#rotation = 0;
      this.#syncRotation();
    }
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

  /** Starts automatic rotation, when the element has `autoplay`. */
  play() {
    this.#stopped = false;
    this.#syncRotation();
  }
  /** Stops automatic rotation until `play()` or the rotation button. */
  pause() {
    this.#stopped = true;
    this.#syncRotation();
  }

  handleEvent(event) {
    switch (event.type) {
      case "click":
        return this.#onClick(event);
      case "keydown":
        return this.#onKeydown(event);
      case "pointerenter":
      case "pointerleave":
        if (event.pointerType !== "mouse") return;
        this.#hovered = event.type === "pointerenter";
        return this.#syncRotation();
      case "focusin":
        // Rotation stops for good once focus moves into the carousel, except
        // onto the rotation button, which is how it starts again.
        if (event.target !== this.playButton && this.playing) this.pause();
        return;
      case "visibilitychange":
        return this.#syncRotation();
      case "scroll":
        // Browsers with `scrollend` settle the slide there.
        if ("onscrollend" in globalThis) return;
        clearTimeout(this.#scrollTimer);
        this.#scrollTimer = setTimeout(() => this.#settle(), 100);
        return;
      case "scrollend":
        return this.#settle();
    }
  }

  #onClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest(
      "[data-prev], [data-next], [data-play], [data-dot]",
    );
    if (!button || button.getAttribute("aria-disabled") === "true") return;
    if (button.hasAttribute("data-play")) {
      if (this.playing) this.pause();
      else this.play();
    } else if (button.hasAttribute("data-dot")) {
      this.goTo(Number(button.dataset.dot));
    } else if (button.hasAttribute("data-prev")) this.prev();
    else this.next();
  }

  #onKeydown(event) {
    if (event.target !== this.#track) return;
    const index = {
      ArrowRight: this.#index + 1,
      ArrowLeft: this.#index - 1,
      Home: 0,
      End: this.slides.length - 1,
    }[event.key];
    if (index === undefined) return;
    event.preventDefault();
    this.goTo(index);
  }

  /** Milliseconds between slides, or 0 without `autoplay`. */
  get #interval() {
    if (!this.hasAttribute("autoplay")) return 0;
    const ms = Number(this.getAttribute("autoplay"));
    return Number.isFinite(ms) && ms > 0 ? ms : 5000;
  }

  /**
   * Starts or clears the rotation timer to match `autoplay`, the rotation
   * button, hover and page visibility, and updates what depends on it.
   */
  #syncRotation() {
    const on = this.#interval > 0 && !this.#stopped;
    this.toggleAttribute("playing", on);
    const run = on && !this.#hovered && !document.hidden && !!this.#track;
    if (run && !this.#rotation) {
      this.#rotation = setInterval(() => {
        const last = this.slides.length - 1;
        this.goTo(this.#index >= last ? 0 : this.#index + 1);
      }, this.#interval);
    } else if (!run && this.#rotation) {
      clearInterval(this.#rotation);
      this.#rotation = 0;
    }
    // Announcing every slide while they rotate would be noise.
    this.#track?.setAttribute("aria-live", this.#rotation ? "off" : "polite");
    const button = this.playButton;
    if (button) {
      button.setAttribute(
        "aria-label",
        on ? "Stop slide rotation" : "Start slide rotation",
      );
    }
  }

  /**
   * Adds a rotation button when there is `autoplay` and the markup has none,
   * and makes it the first child, so it's first in the tab order.
   */
  #renderPlayButton() {
    let button = this.playButton;
    if (!this.hasAttribute("autoplay")) {
      if (button?.hasAttribute("data-generated")) button.remove();
      return;
    }
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.dataset.play = "";
      button.dataset.generated = "";
      button.innerHTML = icons;
    }
    if (this.firstElementChild !== button) this.prepend(button);
  }

  /** Adds the counter or the dots that `indicator` asks for. */
  #renderIndicator() {
    for (const node of this.querySelectorAll(":scope > [data-indicator]")) {
      node.remove();
    }
    const kind = this.getAttribute("indicator");
    let node;
    if (kind === "counter") {
      node = document.createElement("p");
      node.dataset.counter = "";
      // Slides are already labelled “1 of 4”, so this is for sighted people.
      node.setAttribute("aria-hidden", "true");
    } else if (kind === "dots") {
      node = document.createElement("div");
      node.dataset.dots = "";
      node.setAttribute("role", "group");
      node.setAttribute("aria-label", "Slides");
      this.slides.forEach((_, i) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.dataset.dot = String(i);
        dot.setAttribute("aria-label", `Slide ${i + 1}`);
        node.append(dot);
      });
    } else return;
    node.dataset.indicator = "";
    this.#track?.after(node);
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
    const counter = this.querySelector(":scope > [data-counter]");
    if (counter) counter.textContent = `${index + 1} / ${slides.length}`;
    for (const dot of this.querySelectorAll(":scope > [data-dots] > button")) {
      if (dot.dataset.dot === String(index)) {
        dot.setAttribute("aria-current", "true");
      } else dot.removeAttribute("aria-current");
    }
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

/** Events the element listens to on itself. */
const events = ["click", "keydown", "pointerenter", "pointerleave", "focusin"];

/** Pause and play icons for a generated rotation button. */
const icons =
  '<svg viewBox="0 0 24 24" aria-hidden="true" data-icon="pause"><path d="M9 5v14M15 5v14"/></svg>' +
  '<svg viewBox="0 0 24 24" aria-hidden="true" data-icon="play"><path d="M8 5l11 7-11 7z"/></svg>';
