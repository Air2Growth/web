// Run in the T3 preview on the Vite /function page:
// await (await import('/tests/function-tour.browser.js')).runFunctionTourChecks()
// Exercises the looping process film without taking over scrolling.
import { initFunctionTour, TOUR_DURATION, TOUR_SCENES } from "../src/function-tour.js";

export async function runFunctionTourChecks() {
  const root = document.querySelector("[data-function-tour]");
  const $ = (selector) => root.querySelector(selector);
  const results = [];
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const state = () => root.dataset.tourState;
  async function waitFor(predicate, timeout = 1000) {
    const start = performance.now();
    while (!predicate()) {
      if (performance.now() - start > timeout) throw new Error("Animation state timed out: " + state());
      await sleep(16);
    }
  }
  async function launch(button = "[data-tour-begin]") {
    $(button).click();
    await waitFor(() => state() === "playing");
    assert(!document.querySelector(".pin-spacer"), "Animation must not create a pinned scroll runway");
  }

  if (state() !== "poster") $("[data-tour-exit]").click();
  assert(!document.querySelector(".pin-spacer"), "Poster must have no runway");

  const beforeY = scrollY;
  await launch();
  await sleep(120);
  assert(scrollY === beforeY, "Autoplay must leave native page scrolling untouched");
  const toggle = $("[data-tour-toggle]");
  toggle.click();
  assert(state() === "paused", "Pause must stop playback");
  const pausedTime = root.dataset.tourTime;
  await sleep(120);
  assert(root.dataset.tourTime === pausedTime && scrollY === beforeY, "Paused animation must keep time and page position");
  toggle.click();
  assert(state() === "playing", "Resume must restart playback");
  $("[data-tour-exit]").click();
  results.push({ check: "Autoplay, pause/resume and native scrolling", passed: true });

  const seen = [];
  const observer = new MutationObserver(() => {
    const scene = root.dataset.scene;
    if (scene && seen.at(-1) !== scene) seen.push(scene);
  });
  observer.observe(root, { attributes: true, attributeFilter: ["data-scene"] });
  await launch();
  assert(TOUR_DURATION === 30, "The process film is 30 seconds");
  assert(Number($("[data-tour-progress]").getAttribute("aria-valuemax")) === TOUR_DURATION, "Progress duration must come from the manifest");
  assert($("[data-process-art]").childElementCount > 0 && $("[data-process-copy]").childElementCount > 0, "Playback must paint the artwork");
  assert($("[data-tour-svg]").getAttribute("viewBox") === "0 0 1920 1080", "Landscape uses the 16:9 film");
  // Wait for one full loop plus the start of the next: scenes in order, then back to the first.
  await waitFor(() => seen.length > TOUR_SCENES.length, TOUR_DURATION * 1000 + 3000);
  observer.disconnect();
  assert(seen.slice(0, TOUR_SCENES.length).join(",") === TOUR_SCENES.map((scene) => scene.id).join(","), "All scenes must play in order: " + seen);
  assert(seen[TOUR_SCENES.length] === TOUR_SCENES[0].id && state() === "playing", "The animation must loop instead of finishing");
  assert(!document.querySelector(".pin-spacer"), "Looping must leave the document flow intact");
  results.push({ check: "Six scenes in order, then the loop restarts", passed: true });

  Object.defineProperty(document, "hidden", { configurable: true, value: true });
  document.dispatchEvent(new Event("visibilitychange"));
  assert(state() === "paused", "Hidden tab must pause");
  delete document.hidden;
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  assert(state() === "poster" && document.activeElement === $("[data-tour-begin]"), "Escape must exit and return focus");
  assert($("[data-process-art]").childElementCount > 0, "Exit must repaint the poster");
  results.push({ check: "Hidden-tab pause, Escape and poster repaint", passed: true });

  // Run a fresh copy of the section under a faked media query, then restore the page.
  async function withMedia(match, run) {
    const copy = root.cloneNode(true);
    delete copy.dataset.tourReady;
    root.replaceWith(copy);
    const originalMatchMedia = window.matchMedia;
    let cleanup;
    try {
      window.matchMedia = function (query) {
        const result = originalMatchMedia.call(window, query);
        if (match(query)) Object.defineProperty(result, "matches", { value: true });
        return result;
      };
      cleanup = initFunctionTour(copy);
      await sleep(35);
      await run((selector) => copy.querySelector(selector), copy);
    } finally {
      cleanup?.();
      window.matchMedia = originalMatchMedia;
      copy.replaceWith(root);
    }
  }

  await withMedia((query) => query.includes("orientation: portrait"), async (q) => {
    assert(q("[data-tour-svg]").getAttribute("viewBox") === "0 0 1080 1920", "Portrait phones must use the 9:16 reel");
    assert(q("[data-process-art]").childElementCount > 0, "The reel must paint");
  });
  results.push({ check: "Portrait reel layout", passed: true });

  await withMedia((query) => query.includes("prefers-reduced-motion"), async (q, stillRoot) => {
    q("[data-tour-begin]").click();
    assert(stillRoot.dataset.tourState === "still", "Reduced motion must use still scenes");
    q("[data-tour-next]").click();
    assert(stillRoot.dataset.scene === TOUR_SCENES[1].id, "Next must advance the still sequence");
    q("[data-tour-previous]").click();
    assert(stillRoot.dataset.scene === TOUR_SCENES[0].id, "Previous must reverse the still sequence");
    for (let i = 0; i < TOUR_SCENES.length; i++) q("[data-tour-next]").click();
    assert(stillRoot.dataset.tourState === "complete", "Still sequence must finish with a readable hold");
  });
  results.push({ check: "Reduced motion still scenes", passed: true });
  return results;
}
