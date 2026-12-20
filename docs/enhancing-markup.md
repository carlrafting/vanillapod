---
title: Enhancing markup
description: Add behavior to elements that are already in the page with enhance().
order: 3
---

Write most of a page as HTML, by hand or on the server. Then use `enhance()` to
add props, listeners and children to those existing elements instead of
recreating the markup in JavaScript.

## enhance()

`enhance(element, props, ...children)` takes the same params as the
[element helpers](/docs/elements/) but applies them to an existing element, and
returns that element. Children are appended after its current content.

```html
<button id="save" type="button">Save</button>
```

```js
import { enhance } from "@vanillapod/dom";

enhance(document.querySelector("#save"), {
  onclick: save,
  dataset: { state: "idle" },
  "aria-busy": "false",
});
```

The props follow the [same rules](/docs/elements/#props) as when creating an
element: `on<event>` adds a listener, `dataset` is merged, `class` sets the
class attribute, keys with a dash become attributes, and everything else is
assigned as a property.

Keep the HTML useful before JavaScript runs. A form should still submit to the
server, and a link should still lead somewhere. `enhance()` adds behavior; it
does not become a requirement for the page to work.

## Event listeners

A listener can be a function, as in `onclick: save`. It can also be:

- **A `[handler, options]` pair.** The options are passed to `addEventListener`,
  so you can use `once`, `capture`, `passive` or `signal`:

  ```js
  const controller = new AbortController();

  enhance(element, {
    onclick: [save, { once: true }],
    onscroll: [track, { passive: true, signal: controller.signal }],
  });

  // Later: remove the scroll listener.
  controller.abort();
  ```

- **An object with a `handleEvent` method**, as `addEventListener` allows.
  Inside it, `this` is the object, so one object can handle several events and
  keep its own state:

  ```js
  const widget = {
    count: 0,
    handleEvent(event) {
      if (event.type === "click") this.count++;
      if (event.type === "keydown" && event.key === "Escape") this.count = 0;
    },
  };

  enhance(element, { on: { click: widget, keydown: widget } });
  ```

## Custom events

`on<event>` keys are lowercased, so `onItemAdded` listens for `itemadded`. To
listen for an event whose name has a dash or capitals, use the `on` prop. Its
keys are used exactly as written:

```js
enhance(list, {
  on: { "item-added": refresh },
});

list.dispatchEvent(new CustomEvent("item-added", { detail: { id: 1 } }));
```

## Enhancing many elements

Pass a list of elements instead of one, such as the `NodeList` from
`querySelectorAll` or an array, to apply the same props to each. `enhance()`
then returns the elements as an array:

```html
<button data-copy="deno task serve">Copy</button>
<button data-copy="deno add jsr:@vanillapod/dom">Copy</button>
```

```js
import { enhance } from "@vanillapod/dom";

enhance(document.querySelectorAll("[data-copy]"), {
  type: "button",
  onclick: (event) => {
    navigator.clipboard.writeText(event.currentTarget.dataset.copy);
  },
});
```

- Every element gets the same listener, so use `event.currentTarget` inside it
  to find out which element the event is for.
- Children must be strings or numbers, and each element gets its own copy. A DOM
  node can only be in one place, so passing one with a list throws a
  `TypeError`.
- Every entry must be an element. If one isn't, `enhance()` throws before
  changing any of them.

When each element needs its own state, loop instead. This is the pattern the
[components](/docs/using-components/) use in their `init*()` functions:

```js
import { enhance } from "@vanillapod/dom";

export function initCounters(root = document, selector = "[data-counter]") {
  for (const element of root.querySelectorAll(selector)) {
    let count = 0;
    enhance(element, {
      onclick: () => (element.dataset.count = String(++count)),
    });
  }
}
```

Next, use [state and effects](/docs/state/) to keep these elements in sync with
your data.
