---
title: Introduction
description: A lightweight toolkit for adding behavior to HTML without replacing it.
order: 0
---

Vanillapod gives you small tools for building front-ends with the web platform.
Instead of replacing your HTML with a framework, it adds behavior on top of the
markup you already have.

Use plain HTML, CSS and JavaScript modules with JSDoc types. There is no build
step: load a file from a CDN, import it in Deno, or let your bundler resolve it.

## What's included

- **`@vanillapod/dom`** creates elements with helpers such as `div`, `button`
  and `h("section.card")`, and enhances existing markup with `enhance`.
- **`@vanillapod/state`** keeps data in sync with signals, effects, derived
  values and stores. It has no DOM dependency, so you can pair it with
  `@vanillapod/dom` or use it on its own.
- **Components** adds accessible tabs, dialogs, toasts and tooltips to plain
  markup. Browse [the component library](/components/) for demos and source.

## Where to go next

- [Getting started](/docs/getting-started/): install `@vanillapod/dom` and
  render your first element.
- [Creating elements](/docs/elements/) and
  [Enhancing markup](/docs/enhancing-markup/): the two ways to work with the
  DOM.
- [State and effects](/docs/state/): keep the page in sync with your data.
- [Using components](/docs/using-components/): add a component to your page.
- [Contributing](/docs/contributing/): run the site and the tests locally.

To see it all working together, try the [task list example](/examples/tasks/) or
experiment in the [playground](/playground/).
