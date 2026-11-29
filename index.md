---
title: Enhance the HTML you already have
mainClass: readable flow
description: Vanillapod is a set of small, build-free tools that add behavior on top of your markup, instead of replacing it with a framework.
---

<link rel="stylesheet" href="/components/card/styles.css" media="screen">
<link rel="stylesheet" href="/assets/home.css" media="screen">

<p class="home-actions">
  <a class="home-button" data-variant="primary" href="/docs/getting-started/">Get started</a>
  <a class="home-button" href="/docs/">Read the docs</a>
</p>

## Before and after

Start with HTML that works on its own: a form that posts to the server.

```html
<form id="signup" action="/subscribe" method="post">
  <input name="email" type="email" required>
  <button>Subscribe</button>
</form>
```

Without vanillapod, adding behavior to it means a line of DOM code for each
listener, attribute and data value:

```js
const form = document.querySelector("#signup");
form.addEventListener("submit", subscribe);
form.dataset.state = "idle";
form.setAttribute("aria-live", "polite");
```

With `enhance()`, you describe the same changes in one place, and the form still
works if the script never loads:

```js
import { enhance } from "@vanillapod/dom";

enhance(document.querySelector("#signup"), {
  onsubmit: subscribe,
  dataset: { state: "idle" },
  "aria-live": "polite",
});
```

[More about enhancing markup](/docs/enhancing-markup/)

## What's in the box

<ul class="home-cards" role="list">
  <li>
    <article class="card">
      <header><h3><a href="/docs/elements/"><code>@vanillapod/dom</code></a></h3></header>
      <p>Small helpers to create elements, like <code>div()</code> and <code>h("section.card")</code>, and to <code>enhance()</code> the ones already in the page.</p>
    </article>
  </li>
  <li>
    <article class="card">
      <header><h3><a href="/docs/state/"><code>@vanillapod/state</code></a></h3></header>
      <p>Granular reactive state with <code>signal</code>, <code>derived</code>, <code>store</code> and <code>effect</code>. No DOM dependency, so it also runs in workers, Deno and Node.</p>
    </article>
  </li>
  <li>
    <article class="card">
      <header><h3><a href="/components/">Components</a></h3></header>
      <p>Accessible building blocks such as tabs, dialogs, toasts and tooltips. Plain markup and CSS, plus a small module only when they need behavior.</p>
    </article>
  </li>
</ul>

## See it working

- [Task list example](/examples/tasks/): a small app built with
  `@vanillapod/dom` and `@vanillapod/state` together.
- [Playground](/playground/): write vanillapod code and see it run in your
  browser.
