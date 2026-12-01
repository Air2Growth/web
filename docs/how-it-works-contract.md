# How it works page contract

## Overview

The German `/function` and English `/en/how-it-works` pages explain the intended
grower benefits and biological process of Air2Growth. Static content remains
readable before the optional animation is activated. The animation is the 30 s
process film from `animation/` (Air2Growth-Process-30s, and its portrait Reel
cut on phones), re-created as time-driven SVG. It loops until paused or exited,
and reduced motion gets still scenes.

This contract covers the page component, rather than the whole repository.
The visual direction is recorded in [the design plan](./how-it-works-design.md).

## Interface

- [`src/function-tour.js:TOUR_SCENES`](../src/function-tour.js) exports six
  frozen scene records with `id`, `start`, `end`, `still`, `title`, and
  `description`. `title` is an array of lines. `TOUR_DURATION` (30 s) is the final
  scene's end.
- [`src/function-tour.js:formatTourTime`](../src/function-tour.js) formats
  seconds as a minute/second label; `sceneAt(time)` selects a scene index.
- [`src/function-tour.js:initFunctionTour`](../src/function-tour.js) enhances
  a `data-function-tour` root and returns a cleanup function. A root already
  marked `data-tour-ready` is not initialized twice.
- [`templates/partials/function-tour.html:data-function-tour`](../templates/partials/function-tour.html)
  provides the page, launch controls, scene caption, progress region, and
  explanation. `journey-explained` and `journey-heading` are the destination
  and focus target for Skip/Continue.
- [`templates/partials/function-tour.html:function-animation`](../templates/partials/function-tour.html)
  is the main hero link's destination, keeping the optional tour reachable
  before the detailed written process. The static greenhouse artwork is
  [`public/img/function-ecosystem.svg`](../public/img/function-ecosystem.svg).
- [`templates/partials/function-illustration.html`](../templates/partials/function-illustration.html)
  is an empty SVG with `data-process-defs`, `data-process-art` and
  `data-process-copy` layers. [`src/process-art.js`](../src/process-art.js)
  (landscape 1920×1080) and [`src/process-reel.js`](../src/process-reel.js)
  (portrait 1080×1920, used under `(orientation: portrait) and (max-width: 900px)`)
  each export `artwork(time)` and `copy(time)`, pure functions returning SVG
  markup, plus static defs. `initFunctionTour` repaints from `renderFrame`.
- [`src/main.ts:tour`](../src/main.ts) loads the tour module only when its
  root exists and registers its cleanup for Vite hot disposal.
- [`src/messages.ts:message`](../src/messages.ts) resolves runtime text from
  the German and English tour catalogs. Static page text is translated by
  [`src/i18n-html.ts:translateHtml`](../src/i18n-html.ts).

## Invariants

- [`src/function-tour.js:TOUR_SCENES`](../src/function-tour.js): scene order
  is capture, feed, grow, ultrasound, fertiliser, overview; the total is 30
  seconds. Scene timings and still positions are shared by playback, progress
  labels, and reduced-motion navigation.
- [`src/process-art.js`](../src/process-art.js) and
  [`src/process-reel.js`](../src/process-reel.js): frame 30 s equals frame 0 s, so
  the GSAP clock (`repeat: -1`) loops seamlessly. GSAP is only the clock; all
  motion is derived from time. The film shows water and nutrients being fed to the
  reactor, a sorbent capture module and ultrasound processing; the written
  explanation on the page still says water and nutrients are present in the culture.
- Strings in the artwork go through `message()`; every one needs a `de/tour.json`
  entry. The film's own copy is part of the SVG, so the HTML caption is
  screen-reader-only.
- [`src/function-tour.js:start`](../src/function-tour.js): the bounded
  animation begins only after activation. It stays in normal document flow.
  Reduced motion calls `showStill(0)` instead of starting autoplay.
- [`src/function-tour.js:resume`](../src/function-tour.js): playback resumes
  from the current GSAP timeline time and leaves native scrolling untouched.
- [`src/function-tour.js:finish`](../src/function-tour.js): only reached in
  reduced-motion still mode; it holds the closing overview. Autoplay never
  completes.
- [`src/function-tour.js:exit`](../src/function-tour.js): exit restores the
  poster and focuses the start button. `continueWebsite()` focuses
  `journey-heading` and scrolls to the written explanation.
- [`src/function-tour.js:mm.add`](../src/function-tour.js): motion preference
  or layout changes rebuild the timeline in a GSAP media context; resumed
  animation requires explicit user action. `visibilitychange` pauses a
  playing tour without automatically resuming it.

## Side Effects

- [`src/function-tour.js:setState`](../src/function-tour.js) and
  `renderFrame()` update root data attributes, control visibility, text,
  the painted SVG, progress accessibility attributes, and the live status region.
- [`src/function-tour.js:resume`](../src/function-tour.js) plays the GSAP
  timeline from its current time and leaves document scrolling untouched.
- [`src/function-tour.js:on`](../src/function-tour.js) registers input,
  visibility listeners using one `AbortController`. The returned
  cleanup aborts listeners, stops playback, and reverts the timeline and media
  context.
- [`src/function-tour.js:initFunctionTour`](../src/function-tour.js) performs
  browser presentation work; it contains no order, telemetry, or notification
  request. [`src/main.ts:tour`](../src/main.ts) dynamically loads its module.

## Verification

From the repository root:

```sh
bun run build
bun test tests/i18n.test.ts tests/seo.test.ts tests/hero-loading.test.ts
```

Open `/function` or `/en/how-it-works` on the Vite development server and run:

```js
await (await import('/tests/function-tour.browser.js')).runFunctionTourChecks()
```

[`tests/function-tour.browser.js:runFunctionTourChecks`](../tests/function-tour.browser.js)
checks autoplay, pause and resume, all six scenes in order and the loop restart
(it runs for about 35 seconds), the portrait reel layout, poster repaint after
Escape, hidden-tab pause, and reduced-motion navigation.
Also inspect the layout at desktop and narrow mobile widths in both languages.
