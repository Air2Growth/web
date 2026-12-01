import { trackEvent } from "./analytics.js";
import { gsap } from "gsap";
import { message } from "./messages.ts";
import * as film from "./process-art.js";
import * as reel from "./process-reel.js";

// The 30 s process film (landscape: src/process-art.js; phones: the portrait reel, src/process-reel.js)
// is a pure function of time and loops seamlessly. These absolute
// seconds are the single manifest for playback, progress labels and reduced-motion stills.
export const TOUR_SCENES = Object.freeze([
  ...film.PROCESS_COPY.map(({ id, from, to, still, title, detail }) => ({ id, start: from, end: to, still, title, description: detail })),
  { id: "overview", start: 26.5, end: film.PROCESS_SECONDS, still: 28, title: ["From carbon to crop."], description: "Algae-based liquid fertiliser. Made on site." },
].map(Object.freeze));
export const TOUR_DURATION = TOUR_SCENES.at(-1).end;
// Poster and still-mode final hold: the whole system with the closing statement.
const POSTER_TIME = 28;
const titleOf = (scene) => scene.title.map((line) => message(line)).join(" ");
// Same query as the portrait CSS block: phones get the 9:16 reel, everything else the 16:9 film.
const PORTRAIT_QUERY = "(orientation: portrait) and (max-width: 900px)";
const LAYOUTS = {
  film: { module: film, viewBox: "0 0 1920 1080", defs: film.PROCESS_DEFS },
  reel: { module: reel, viewBox: "0 0 1080 1920", defs: reel.REEL_DEFS },
};

const clamp = (value) => Math.max(0, Math.min(1, value));
export function formatTourTime(seconds) {
  const whole = Math.floor(seconds + 1e-6);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
export function sceneAt(time) {
  const index = TOUR_SCENES.findIndex((scene) => time < scene.end);
  return index < 0 ? TOUR_SCENES.length - 1 : index;
}

// GSAP is only the clock: play, pause and seek; renderFrame paints from its time. Frame 30 s equals
// frame 0 s, so autoplay repeats until the visitor pauses or exits.
const buildClock = () => gsap.timeline({ paused: true, repeat: -1 }).to({}, { duration: TOUR_DURATION, ease: "none" });

export function initFunctionTour(root) {
  if (root.dataset.tourReady) return () => {};
  root.dataset.tourReady = "true";
  const $ = (selector) => root.querySelector(selector);
  const svg = $("[data-tour-svg]");
  const begin = $("[data-tour-begin]");
  const toggle = $("[data-tour-toggle]");
  const controls = $("[data-tour-controls]");
  const replay = $("[data-tour-replay]");
  const previous = $("[data-tour-previous]");
  const next = $("[data-tour-next]");
  const skip = $("[data-tour-skip]");
  const hint = $("[data-tour-hint]");
  const progressFill = $("[data-progress-fill]");
  const progressBar = $("[data-tour-progress]");
  const timeLabel = $("[data-tour-time]");
  const caption = $("[data-tour-caption]");
  const sceneTitle = $("[data-tour-scene-title]");
  const sceneDescription = $("[data-tour-scene-description]");
  const announcement = $("[data-tour-announce]");
  const defsLayer = $("[data-process-defs]");
  const artLayer = $("[data-process-art]");
  const copyLayer = $("[data-process-copy]");
  const lastScene = TOUR_SCENES.length - 1;
  progressBar.setAttribute("aria-valuemax", String(TOUR_DURATION));
  const durationLabel = $("[data-tour-duration]");
  durationLabel.textContent = message("A {duration}-second animation. Pause or replay at any time.", { duration: TOUR_DURATION });
  durationLabel.hidden = false;
  const abort = new AbortController();
  let timeline, portrait = false;
  let state = "poster", progress = 0, currentScene = -1, displayedSecond = -1;
  let reduceMotion = false, disposed = false, activation = 0;

  function paint(time) {
    const layout = LAYOUTS[portrait ? "reel" : "film"];
    if (svg.dataset.layout !== (portrait ? "reel" : "film")) {
      svg.dataset.layout = portrait ? "reel" : "film";
      svg.setAttribute("viewBox", layout.viewBox);
      defsLayer.innerHTML = layout.defs;
    }
    artLayer.innerHTML = layout.module.artwork(time);
    copyLayer.innerHTML = layout.module.copy(time);
  }

  function setState(value) {
    state = value;
    root.dataset.tourState = value;
    controls.hidden = value === "poster";
    caption.hidden = value === "poster";
    $("[data-tour-launch]").hidden = value !== "poster";
    toggle.hidden = value === "complete" || value === "still";
    toggle.textContent = message(value === "playing" ? "Pause" : "Resume");
    replay.hidden = value !== "complete";
    begin.hidden = !["poster", "paused", "complete"].includes(value);
    begin.setAttribute("aria-label", message(value === "complete" ? "Animation wiederholen" : value === "paused" ? "Animation fortsetzen" : "Animation starten"));
    $("[data-tour-play-label]").textContent = message(value === "complete" ? "Wiederholen" : value === "paused" ? "Fortsetzen" : "Animation starten");
    previous.hidden = next.hidden = value !== "still";
    skip.textContent = message(value === "complete" ? "Continue website" : "Skip animation");
  }

  function renderFrame(time, announce = true) {
    progress = clamp(time / TOUR_DURATION);
    paint(time);
    root.dataset.tourTime = time.toFixed(2);
    const index = sceneAt(time);
    const scene = TOUR_SCENES[index];
    const sceneChanged = index !== currentScene;
    if (sceneChanged) {
      currentScene = index;
      root.dataset.scene = scene.id;
      sceneTitle.textContent = titleOf(scene);
      sceneDescription.textContent = message(scene.description);
      if (announce) announcement.textContent = titleOf(scene).replace(/\.$/, "") + ". " + message(scene.description);
      previous.disabled = index === 0;
      next.textContent = message(index === lastScene ? "Finish" : "Next");
    }
    progressFill.style.transform = `scaleX(${progress})`;
    const whole = Math.floor(time + 1e-6);
    if (whole !== displayedSecond || sceneChanged) {
      displayedSecond = whole;
      progressBar.setAttribute("aria-valuenow", String(whole));
      progressBar.setAttribute("aria-valuetext", message("{elapsed} of {duration} seconds. {scene}", { elapsed: whole, duration: TOUR_DURATION, scene: titleOf(scene) }));
      timeLabel.textContent = `${formatTourTime(time)} / ${formatTourTime(TOUR_DURATION)}`;
    }
  }

  function wireTimeline() {
    if (!timeline) return;
    timeline.eventCallback("onUpdate", () => {
      if (!disposed) renderFrame(timeline.time());
    });
    timeline.eventCallback("onComplete", finish);
  }

  function pause(sourceMessage = "Animation paused. Continue scrolling or resume when you are ready.") {
    if (state !== "playing") return;
    timeline?.pause();
    setState("paused");
    hint.textContent = message(sourceMessage);
  }

  function finish() {
    if (disposed || state === "complete") return;
    const refocus = document.activeElement === toggle || document.activeElement === next || document.activeElement === begin;
    timeline?.pause();
    setState("complete");
    trackEvent("tour-complete", { mode: reduceMotion ? "still" : "animation" });
    timeline?.progress(1, true);
    renderFrame(POSTER_TIME);
    hint.textContent = message("The animation is complete. Take your time with the final view.");
    if (refocus) replay.focus({ preventScroll: true });
  }

  function resume() {
    if (!timeline || reduceMotion || state === "complete") return;
    setState("playing");
    hint.textContent = message("Animation is playing. Pause any time; page scrolling remains available.");
    timeline.play();
  }

  async function start() {
    const token = ++activation;
    timeline?.revert();
    timeline = null;
    progress = 0; currentScene = -1; displayedSecond = -1;
    setState(reduceMotion ? "still" : "paused");
    timeline = buildClock();
    wireTimeline();
    timeline.progress(0, true);
    renderFrame(0, false);
    if (reduceMotion) {
      showStill(0);
      hint.textContent = message("Reduced motion: explore the still scenes at your own pace.");
      begin.focus({ preventScroll: true });
      return;
    }
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    if (disposed || token !== activation || state === "poster") return;
    begin.focus({ preventScroll: true });
    resume();
  }

  function showStill(index) {
    const frame = TOUR_SCENES[Math.max(0, Math.min(lastScene, index))];
    timeline.time(frame.still, true);
    renderFrame(frame.still);
  }

  function exit() {
    ++activation;
    timeline?.pause();
    timeline?.revert(); timeline = null;
    setState("poster");
    progress = 0; currentScene = -1; displayedSecond = -1;
    delete root.dataset.scene;
    delete root.dataset.tourTime;
    paint(POSTER_TIME);
    $("[data-tour-announce]").textContent = message("Animation exited.");
    begin.focus({ preventScroll: true });
  }

  function continueWebsite(event) {
    event?.preventDefault();
    if (state !== "complete") exit();
    const heading = $("#journey-heading");
    heading.focus({ preventScroll: true });
    $("#journey-explained").scrollIntoView({ behavior: "instant", block: "start" });
  }

  const mm = gsap.matchMedia();
  mm.add({ reduce: "(prefers-reduced-motion: reduce)", phone: PORTRAIT_QUERY, all: "all" }, (context) => {
    reduceMotion = Boolean(context.conditions.reduce);
    portrait = Boolean(context.conditions.phone);
    if (state === "poster") paint(POSTER_TIME);
    else {
      const previousState = state;
      const savedTime = progress * TOUR_DURATION;
      timeline = buildClock();
      wireTimeline();
      timeline.time(savedTime, true);
      setState(previousState === "complete" ? "complete" : reduceMotion ? "still" : previousState);
      renderFrame(savedTime, false);
      if (previousState === "playing" && !reduceMotion) timeline.play();
      hint.textContent = message("Layout or motion preference changed. Continue when you are ready.");
    }
    return () => { timeline?.pause(); timeline = null; };
  }, root);

  const on = (target, type, handler, options = {}) => target.addEventListener(type, handler, { ...options, signal: abort.signal });
  on(begin, "click", () => state === "paused" ? resume() : start());
  on(toggle, "click", () => state === "playing" ? pause() : resume());
  on($("[data-tour-exit]"), "click", exit); on(skip, "click", continueWebsite);
  on(previous, "click", () => showStill(currentScene - 1));
  on(next, "click", () => currentScene === lastScene ? finish() : showStill(currentScene + 1));
  on(window, "keydown", (event) => {
    if (state === "poster" || state === "complete") return;
    if (event.key === "Escape") { event.preventDefault(); exit(); }
  });
  on(document, "visibilitychange", () => { if (document.hidden) pause("Paused while this tab was hidden. Resume when you are ready."); });
  begin.disabled = false;

  return () => {
    disposed = true; ++activation;
    abort.abort();
    timeline?.pause(); timeline?.revert(); mm.revert();
    delete root.dataset.tourReady;
  };
}
