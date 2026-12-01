import { message } from "./messages.ts";
import { bezier, carbon, drop, ease, loop, mix, P, range } from "./process-art.js";

// Port of the film's portrait Reel (animation/src/components/processFilm/Reel*.tsx), used on phones.
// One horizontal world: the camera follows the material from unit to unit, then on to a duplicate
// of the opening, so frame 30 s equals frame 0 s and playback can repeat forever.
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const REEL_Y = 1030;
const REEL_X = [540, 1430, 2220, 3070, 3950, 4800, 5690];
const HANDOFFS = [[5.1, 6.75], [10.25, 11.85], [14.65, 16.25], [21.25, 22.95], [25.55, 27.2], [28.2, 29.85]];
const glide = bezier(0.42, 0, 0.58, 1);
const travel = (time, i) => glide(clamp01((time - HANDOFFS[i][0]) / (HANDOFFS[i][1] - HANDOFFS[i][0])));
const cameraAt = (time) => HANDOFFS.reduce((x, _, i) => x + (REEL_X[i + 1] - REEL_X[i]) * travel(time, i), 0);
const at = (i, x, y) => ({ x: REEL_X[i] + x, y: REEL_Y + y });
const envelope = (p) => ease(p, 0, 0.14) * (1 - ease(p, 0.82, 1));
const fadeEnds = (p) => ease(p, 0, 0.1) * (1 - ease(p, 0.9, 1));
const handoff = (p) => ease(p, 0.04, 0.23) * (1 - ease(p, 0.78, 0.97));

// Shared socket coordinates keep pipes and equipment joined at every frame.
const SOCKETS = {
  captureIn: { x: -166, y: 35 }, captureOut: { x: 166, y: 35 }, cultureIn: { x: -196, y: 130 }, cultureOut: { x: 196, y: 130 },
  sample: { x: 48, y: 25 }, detailIn: { x: -220, y: 0 }, detailOut: { x: 220, y: 0 }, processIn: { x: -196, y: 35 }, processOut: { x: 196, y: 35 },
  fertiliserIn: { x: 0, y: -270 }, fertiliserOut: { x: 149, y: 72 }, irrigation: { x: -170, y: 45 },
};
const socket = (i, p) => at(i, p.x, p.y);
const straight = (a, b) => [a, { x: a.x + (b.x - a.x) / 3, y: a.y }, { x: b.x - (b.x - a.x) / 3, y: b.y }, b];
const onCurve = ([a, b, c, d], t) => {
  const q = 1 - t;
  return { x: q ** 3 * a.x + 3 * q * q * t * b.x + 3 * q * t * t * c.x + t ** 3 * d.x, y: q ** 3 * a.y + 3 * q * q * t * b.y + 3 * q * t * t * c.y + t ** 3 * d.y };
};
// Arc-length samples keep a carried particle at one speed across curve joins.
const makeRoute = (curves) => {
  const samples = [{ ...curves[0][0], distance: 0 }];
  for (const curve of curves) for (let i = 1; i <= 80; i++) {
    const p = onCurve(curve, i / 80), last = samples.at(-1);
    samples.push({ ...p, distance: last.distance + Math.hypot(p.x - last.x, p.y - last.y) });
  }
  const d = `M${curves[0][0].x} ${curves[0][0].y}` + curves.map((c) => `C${c[1].x} ${c[1].y} ${c[2].x} ${c[2].y} ${c[3].x} ${c[3].y}`).join("");
  return { samples, length: samples.at(-1).distance, d };
};
const routePoint = (route, progress) => {
  const distance = clamp01(progress) * route.length;
  let lo = 0, hi = route.samples.length - 1;
  while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (route.samples[mid].distance < distance) lo = mid; else hi = mid; }
  const a = route.samples[lo], b = route.samples[hi], p = (distance - a.distance) / (b.distance - a.distance || 1);
  return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, angle: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI };
};
const carbonLeg = straight(socket(0, SOCKETS.captureOut), socket(1, SOCKETS.cultureIn));
const sampleStart = socket(1, SOCKETS.sample);
const cultureLeg = straight(socket(1, SOCKETS.cultureOut), socket(2, SOCKETS.detailIn));
const harvestLeg = straight(socket(2, SOCKETS.detailOut), socket(3, SOCKETS.processIn));
const nStart = socket(3, SOCKETS.processOut), nEnd = socket(4, SOCKETS.fertiliserIn);
const nMid = { x: nEnd.x - 80, y: nEnd.y - 26 };
const airStart = at(5, 320, -70), airEnd = socket(6, SOCKETS.captureIn);
const ROUTES = {
  carbon: makeRoute([carbonLeg]),
  cultureStream: makeRoute([cultureLeg]),
  sample: makeRoute([straight(sampleStart, socket(1, SOCKETS.cultureOut)), cultureLeg, straight(socket(2, SOCKETS.detailIn), at(2, 0, 0))]),
  harvest: makeRoute([harvestLeg]),
  cellTransfer: makeRoute([straight(at(2, 64, -65), socket(2, SOCKETS.detailOut)), harvestLeg, straight(socket(3, SOCKETS.processIn), at(3, 0, 35))]),
  nutrients: makeRoute([
    [nStart, { x: nStart.x + 210, y: nStart.y }, { x: nEnd.x - 250, y: nEnd.y - 26 }, nMid],
    [nMid, { x: nEnd.x - 32, y: nEnd.y - 26 }, { x: nEnd.x, y: nEnd.y - 20 }, nEnd],
  ]),
  irrigation: makeRoute([straight(socket(4, SOCKETS.fertiliserOut), socket(5, SOCKETS.irrigation))]),
  loopAir: makeRoute([[airStart, { x: airStart.x + 180, y: airStart.y - 30 }, { x: airEnd.x - 190, y: airEnd.y }, airEnd]]),
};
const LOOP_DISTANCE = REEL_X[6] - REEL_X[0];

// Labels fade as equipment leaves the focus; the stage group sets --reel-label-visibility.
const label = (x, y, content, { size = 34, color = P.muted, anchor = "start", weight = 500, opacity = 1 } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}" text-anchor="${anchor}" opacity="${opacity}" style="opacity:calc(var(--reel-label-visibility, 1) * ${opacity})">${message(content)}</text>`;
const port = (x, y, vertical = false) => `<g transform="translate(${x} ${y}) rotate(${vertical ? 90 : 0})"><path d="M-15 0H15" stroke="${P.ink}" stroke-width="17"/><path d="M-15 0H15" stroke="${P.white}" stroke-width="9"/><path d="M0-14V14" stroke="${P.ink}" stroke-width="4"/></g>`;

// One cell drawing is shared by the reactor, magnification, transfer and chamber.
const cell = ({ x = 0, y = 0, radius = 50, open = 0, opacity = 1, rotation = 0 }) => `<g transform="translate(${x} ${y}) rotate(${rotation}) scale(${radius / 50})" opacity="${opacity}">
  <g transform="translate(${-24 * open} ${-10 * open}) rotate(${-12 * open})"><path d="M0-57C-65-59-69 58 0 57Z" fill="${P.culture}"/>
    <path d="M0-57C-65-59-69 58 0 57" fill="none" stroke="${P.algae}" stroke-width="3"/><path d="M0-57V57" stroke="${P.algae}" stroke-width="2.5" opacity="${open}"/>
    <path d="M-12-34C-39-28-41 23-17 34" stroke="${P.algae}" stroke-width="10" opacity="0.72" fill="none" stroke-linecap="round"/></g>
  <g transform="translate(${24 * open} ${10 * open}) rotate(${12 * open})"><path d="M0-57C65-59 69 58 0 57Z" fill="${P.culture}"/>
    <path d="M0-57C65-59 69 58 0 57" fill="none" stroke="${P.algae}" stroke-width="3"/><path d="M0-57V57" stroke="${P.algae}" stroke-width="2.5" opacity="${open}"/>
    <path d="M18-30C38-14 35 18 19 29" stroke="${P.algae}" stroke-width="8" opacity="0.72" fill="none" stroke-linecap="round"/></g>
  <g opacity="${1 - open}"><ellipse cx="1" cy="4" rx="11" ry="14" fill="${P.algae}"/><circle cx="-6" cy="-19" r="4" fill="${P.nutrient}"/><circle cx="15" cy="25" r="4" fill="${P.nutrient}"/>
    <path d="M-25-39Q-40-17-34 1" stroke="${P.white}" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.8"/></g></g>`;

const captureDrawing = (time) => `<g stroke-linecap="round" stroke-linejoin="round">
  ${[-1, 0, 1].map((lane) => `<path d="M-440 ${35 + lane * 99}C-330 ${35 + lane * 99} -259 ${35 + lane * 40} -166 35" fill="none" stroke="${P.line}" stroke-width="2" opacity="0.55"/>`).join("")}
  ${range(9, (i) => {
    const p = loop(time / 6 + i / 9), lane = (i % 3) - 1;
    return carbon(-440 + p * 274, 35 + lane * 99 * (1 - ease(p, 0.05, 1)), 0.31, envelope(p), -lane * 10);
  })}
  ${label(-380, -125, "Ambient air", { color: P.ink })}${label(-335, 177, "CO₂", { size: 32 })}
  ${port(SOCKETS.captureIn.x + 15, SOCKETS.captureIn.y)}${port(SOCKETS.captureOut.x - 15, SOCKETS.captureOut.y)}
  <rect x="-140" y="-196" width="280" height="406" rx="43" fill="url(#reel-glass)" stroke="${P.ink}" stroke-width="4"/>
  <rect x="-116" y="-173" width="232" height="360" rx="28" fill="${P.water}" stroke="${P.line}" stroke-width="1.5"/>
  <g fill="none" stroke="${P.air}" stroke-width="1.5" opacity="0.6">${range(7, (i) => `<path d="M${-96 + i * 32}-155V168"/>`)}${range(10, (i) => `<path d="M-100 ${-146 + i * 34}H100"/>`)}</g>
  ${range(9, (i) => `<circle cx="${-72 + (i % 3) * 72}" cy="${-112 + Math.floor(i / 3) * 118}" r="7" fill="${P.ink}" opacity="0.85"/>`)}
  <path d="M-127-142V153" stroke="${P.white}" stroke-width="5" opacity="0.9"/><path d="M0-204V-225" stroke="${P.air}" stroke-width="2"/>
  ${label(0, -246, "Sorbent", { color: P.ink, anchor: "middle" })}${label(176, -28, "Captured CO₂", { size: 32 })}
  <path d="M-90 226H90" stroke="${P.ink}" stroke-width="9"/></g>`;

const cultureDrawing = (time) => `<g stroke-linecap="round" stroke-linejoin="round">
  ${port(SOCKETS.cultureIn.x + 15, SOCKETS.cultureIn.y)}${port(SOCKETS.cultureOut.x - 15, SOCKETS.cultureOut.y)}
  <rect x="-170" y="-187" width="340" height="397" rx="42" fill="url(#reel-glass)" stroke="${P.ink}" stroke-width="4"/>
  <g clip-path="url(#reel-culture-liquid)">
    <path d="M-166-108Q-76 ${-117 + Math.sin(time * Math.PI / 3) * 4} 0-108T166-108V210H-166Z" fill="url(#reel-liquid)" opacity="0.65"/>
    ${range(12, (i) => i === 6 ? "" : cell({ x: -112 + (i % 4) * 75 + Math.sin(time * 0.6 + i * 2) * 5, y: -63 + Math.floor(i / 4) * 105 + Math.sin(time * 0.8 + i) * 6,
      radius: 17 + (i % 3) * 2, rotation: i * 39 + Math.sin(time * 0.4 + i) * 8, opacity: 0.8 }))}
    <circle cx="${SOCKETS.sample.x}" cy="${SOCKETS.sample.y}" r="29" fill="none" stroke="${P.algae}" stroke-width="2" opacity="${ease(time, 9.7, 10.25) * (1 - travel(time, 1))}"/>
    ${range(5, (i) => { const p = loop(time / 5 + i / 5); return `<circle cx="${-130 + i * 63}" cy="${183 - p * 282}" r="${3 + (i % 2)}" fill="${P.white}" opacity="${envelope(p) * 0.7}"/>`; })}</g>
  <path d="M-151-145V153" stroke="${P.white}" stroke-width="5" opacity="0.9"/>
  <rect x="-182" y="-200" width="364" height="25" rx="12.5" fill="${P.ink}"/><rect x="-142" y="205" width="284" height="18" rx="9" fill="${P.ink}"/>
  ${[-1, 1].map((side) => `<g><rect x="${side * 220 - 8}" y="-164" width="16" height="251" rx="8" fill="${P.uv}" opacity="0.32" filter="url(#reel-uv-glow)"/>
    <rect x="${side * 220 - 6}" y="-164" width="12" height="251" rx="6" fill="${P.uv}"/><path d="M${side * 220}-154V77" stroke="#EBE2FF" stroke-width="3"/>
    <path d="M${side * 220 - 10}-165H${side * 220 + 10}M${side * 220 - 10} 89H${side * 220 + 10}" stroke="${P.ink}" stroke-width="5"/></g>`).join("")}
  <path d="M-76-270V-202M76-270V-202" fill="none" stroke="${P.air}" stroke-width="2"/>
  <path d="M-76-306C-82-296-89-289-89-282A13 13 0 0 0-63-282C-63-289-70-296-76-306Z" fill="${P.air}"/>
  <g fill="${P.nutrient}"><circle cx="68" cy="-294" r="6"/><circle cx="83" cy="-283" r="6"/><circle cx="67" cy="-276" r="5"/></g>
  ${label(-112, -259, "Water", { anchor: "end" })}${label(110, -259, "Nutrients")}<path d="M230-72H251" stroke="${P.uv}" stroke-width="2"/>
  ${label(265, -76, "UV", { color: P.uv })}${label(265, -33, "lights", { color: P.uv })}${label(0, 280, "Microalgae culture", { anchor: "middle" })}</g>`;

const growthPose = (index, time) => {
  const first = ease(time, 11.9, 13.05), second = ease(time, 13.05, 14.35);
  return { x: (index % 2 ? 1 : -1) * 64 * second, y: (index < 2 ? -1 : 1) * 65 * first, radius: mix(mix(83, 61, first), 45, second),
    opacity: index === 0 ? 1 : index === 2 ? first : second, rotation: index % 2 ? 10 * second : -10 * second };
};
const growthDrawing = (time) => {
  const lens = ease(time, 10.6, 11.85);
  return `<g><g opacity="${lens}"><circle r="220" fill="${P.white}" stroke="${P.line}" stroke-width="2"/><circle r="202" fill="${P.culture}" opacity="0.38"/>
    <path d="M-175-96A200 200 0 0 1-74-185" stroke="${P.white}" stroke-width="7" fill="none" stroke-linecap="round"/></g>
    ${[2, 3].map((i) => cell(growthPose(i, time))).join("")}
    <g opacity="${lens}">${label(0, -262, "Cell detail", { anchor: "middle" })}${label(0, 282, "One cell becomes many", { anchor: "middle", color: P.ink })}</g></g>`;
};

const processingDrawing = (time) => {
  const active = ease(time, 16.35, 17.3) * (1 - ease(time, 21, 22)), exported = travel(time, 3);
  return `<g stroke-linecap="round" stroke-linejoin="round">${port(SOCKETS.processIn.x + 15, SOCKETS.processIn.y)}${port(SOCKETS.processOut.x - 15, SOCKETS.processOut.y)}
    <rect x="-170" y="-180" width="340" height="390" rx="42" fill="url(#reel-glass)" stroke="${P.ink}" stroke-width="4"/>
    <g clip-path="url(#reel-processor-liquid)"><path d="M-166-91Q-76-99 0-91T166-91V205H-166Z" fill="${P.water}" opacity="0.9"/>
      ${range(3, (i) => { const p = loop(time / 1.8 + i / 3);
        return `<path d="M${-26 - p * 115} ${-76 + p * 170}Q0 ${-42 + p * 190} ${26 + p * 115} ${-76 + p * 170}" stroke="${P.air}" stroke-width="2.5" fill="none" opacity="${envelope(p) * active * 0.65}"/>`; })}
      ${range(12, (i) => { const p = ease(time, 18.4 + (i % 3) * 0.18, 20.6 + (i % 4) * 0.12), a = i * Math.PI * 2 / 12;
        return `<circle cx="${mix(Math.cos(a) * (15 + p * 116), 205 + i * 7, exported)}" cy="${mix(35 + Math.sin(a) * (10 + p * 83) + p * 17, 35, exported)}" r="${3.5 + (i % 3)}" fill="${i % 4 ? P.algae : P.nutrient}" opacity="${p}"/>`; })}</g>
    <rect x="-68" y="-238" width="136" height="49" rx="17" fill="${P.ink}"/>
    <path d="M-21-190V-115Q-21-105-11-105H11Q21-105 21-115V-190" fill="${P.air}" stroke="${P.ink}" stroke-width="3"/>
    <path d="M-151-140V162" stroke="${P.white}" stroke-width="5" opacity="0.9"/><path d="M79-216H135" stroke="${P.air}" stroke-width="2"/>
    ${label(151, -206, "Ultrasound", { color: P.ink })}${label(0, 278, "Release the nutrients", { anchor: "middle" })}</g>`;
};

const fertiliserDrawing = (time) => {
  const fill = ease(time, 22.65, 24.7), top = 116 - fill * 214;
  return `<g stroke-linecap="round" stroke-linejoin="round">${port(0, SOCKETS.fertiliserIn.y + 15, true)}${port(SOCKETS.fertiliserOut.x - 15, SOCKETS.fertiliserOut.y)}
    <g transform="scale(1.12)"><path d="M-43-224H43V-188Q43-179 54-167L97-118Q112-102 112-80V90Q112 120 82 120H-82Q-112 120-112 90V-80Q-112-102-97-118L-54-167Q-43-179-43-188Z" fill="url(#reel-glass)" stroke="${P.ink}" stroke-width="3.6"/>
      <g clip-path="url(#reel-bottle-liquid)"><path d="M-118 ${top}Q-55 ${top - 7 + Math.sin(time * Math.PI / 2) * 3} 0 ${top}T118 ${top}V130H-118Z" fill="url(#reel-fertiliser)"/></g>
      <path d="M-55-232H55" stroke="${P.ink}" stroke-width="12"/><path d="M-94-82V82" stroke="${P.white}" stroke-width="5" opacity="0.8"/>
      <circle cy="-10" r="39" fill="${P.white}" opacity="0.95"/><path d="M-12 9Q-32-27 20-36Q31 2-12 9Z" fill="${P.algae}"/><path d="M-15 16L12-22" stroke="${P.white}" stroke-width="3"/></g>
    ${label(0, 211, "Liquid fertiliser", { anchor: "middle", color: P.ink })}${label(0, 259, "Made on site", { anchor: "middle", size: 30 })}</g>`;
};

const cropDrawing = (time) => {
  const delivered = ease(time, 26.3, 27.4);
  return `<g stroke-linecap="round" stroke-linejoin="round">
    <path d="M-260 80H260V256Q260 276 240 276H-240Q-260 276-260 256Z" fill="${P.water}"/><path d="M-260 80H260" stroke="${P.algae}" stroke-width="4"/>
    <g fill="none" stroke="${P.muted}" stroke-width="2.6" opacity="0.7"><path d="M0 78Q-8 151 0 253M-2 113Q-61 128-110 184M-4 146Q56 166 102 227M-52 144L-80 145M-64 154L-69 198M40 180L37 230M-1 211L-48 249"/></g>
    <g transform="translate(0 80) rotate(${Math.sin(time * 0.6) * 0.35})"><path d="M0 0Q-8-139 0-299" stroke="${P.ink}" stroke-width="6" fill="none"/>
      ${[-1, 1].map((side) => `<g transform="scale(${side} 1)"><path d="M0-52Q69-149 168-102Q120-26 0-52ZM0-139Q58-245 146-226Q129-130 0-139Z" fill="${side === 1 ? P.algae : "#45714C"}"/>
        <path d="M8-59L132-100M7-148L114-211" stroke="${P.white}" stroke-width="2" opacity="0.6"/></g>`).join("")}</g>
    ${port(SOCKETS.irrigation.x + 15, SOCKETS.irrigation.y)}<path d="M-140 45H-129Q-120 45-120 55V62" fill="none" stroke="${P.ink}" stroke-width="8"/>
    ${range(3, (i) => { const p = loop(time / 1.5 + i / 3); return `<circle cx="-120" cy="${64 + p * 17}" r="4" fill="${P.algae}" opacity="${envelope(p) * delivered}"/>`; })}
    ${range(9, (i) => { const p = loop(time / 3 + i / 9); return `<circle cx="${mix(-140 + i * 24, (i % 2 ? -1 : 1) * 23, p)}" cy="${97 + p * 125}" r="3.5" fill="${P.algae}" opacity="${envelope(p) * delivered}"/>`; })}
    ${label(0, -268, "Crop nutrition", { anchor: "middle", color: P.ink })}<path d="M108 192H153" stroke="${P.air}" stroke-width="2"/>${label(168, 202, "Root zone", { size: 32 })}</g>`;
};

const flow = (route, material, time, cameraX, active = 1) => {
  if (route.samples[0].x - cameraX > 1090 || route.samples.at(-1).x - cameraX < -10) return "";
  const color = material === "carbon" ? P.air : P.algae;
  return `<g stroke-linecap="round" stroke-linejoin="round"><path d="${route.d}" fill="none" stroke="${P.line}" stroke-width="17"/><path d="${route.d}" fill="none" stroke="${P.white}" stroke-width="12"/>
    <path d="${route.d}" fill="none" stroke="${color}" stroke-width="5" opacity="${0.16 + active * 0.18}"/>
    ${range(7, (i) => {
      const p = loop(time / 5 + i / 7), pt = routePoint(route, p);
      return `<g opacity="${fadeEnds(p) * active}">${material === "carbon" ? carbon(pt.x, pt.y, 0.23, 1, pt.angle) : material === "algae" ? cell({ x: pt.x, y: pt.y, radius: 10, rotation: pt.angle })
        : `<circle cx="${pt.x}" cy="${pt.y}" r="${material === "fertiliser" ? 5 : 4}" fill="${color}"/>`}</g>`;
    })}</g>`;
};
const connections = (time, cameraX) => `<g>${flow(ROUTES.carbon, "carbon", time, cameraX)}${flow(ROUTES.cultureStream, "algae", time, cameraX, ease(time, 9.4, 10.4))}
  ${flow(ROUTES.harvest, "algae", time, cameraX, ease(time, 14.4, 15.4))}${flow(ROUTES.nutrients, "nutrients", time, cameraX, ease(time, 20.5, 21.8))}
  ${flow(ROUTES.irrigation, "fertiliser", time, cameraX, ease(time, 24.6, 25.9))}
  <g transform="translate(${LOOP_DISTANCE} 0)">${flow(ROUTES.carbon, "carbon", time, cameraX - LOOP_DISTANCE)}</g>
  <path d="${ROUTES.loopAir.d}" stroke="${P.air}" stroke-width="2" fill="none" opacity="${handoff(travel(time, 5)) * 0.4}"/></g>`;

// These objects cross each handoff without remounting at a different position.
const transfers = (time) => {
  const [c, s, h, n, irr, a] = [0, 1, 2, 3, 4, 5].map((i) => travel(time, i));
  const cp = routePoint(ROUTES.carbon, c), sp = routePoint(ROUTES.sample, s), hp = routePoint(ROUTES.cellTransfer, h);
  const np = routePoint(ROUTES.nutrients, n), ip = routePoint(ROUTES.irrigation, irr), ap = routePoint(ROUTES.loopAir, a);
  const growing = growthPose(0, time), daughter = growthPose(1, time), active = ease(time, 16.35, 17.3) * (1 - ease(time, 21, 22));
  const primary = time < HANDOFFS[1][1] ? { ...sp, radius: mix(18, 83, ease(s, 0.25, 1)), rotation: 0 } : { ...at(2, growing.x, growing.y), radius: growing.radius, rotation: growing.rotation };
  const carried = time < HANDOFFS[2][0] ? { ...at(2, daughter.x, daughter.y), radius: daughter.radius, rotation: daughter.rotation, opacity: daughter.opacity, open: 0 }
    : time < HANDOFFS[2][1] ? { ...hp, radius: mix(45, 67, h), rotation: 10 * (1 - h), opacity: 1, open: 0 }
      : { ...at(3, 0, 35), radius: 67, rotation: Math.sin(time * Math.PI * 2) * active * 0.55, opacity: 1, open: ease(time, 18.1, 20.25) };
  return `<g>${carbon(cp.x, cp.y, 0.52, handoff(c), cp.angle)}<g>${cell(primary)}</g><g>${cell(carried)}</g>
    <g opacity="${handoff(n)}" transform="translate(${np.x} ${np.y})"><circle r="19" fill="${P.white}" opacity="0.85"/><circle cx="-6" cy="-4" r="9" fill="${P.algae}"/>
      <circle cx="9" cy="4" r="6" fill="${P.algae}"/><circle cx="-2" cy="12" r="4" fill="${P.nutrient}"/></g>
    ${drop(ip.x, ip.y, 22, P.algae, handoff(irr))}${carbon(ap.x, ap.y, 0.5, handoff(a), ap.angle)}
    ${[[ROUTES.carbon, c, "Captured CO₂", -85], [ROUTES.sample, s, "Up close", -140], [ROUTES.harvest, h, "Harvested algae", -120],
      [ROUTES.nutrients, n, "Released nutrients", 108], [ROUTES.irrigation, irr, "To the root zone", -100]].map(([route, p, content, dy]) => {
      const pt = routePoint(route, 0.5);
      return label(pt.x, pt.y + dy, content, { anchor: "middle", color: P.ink, opacity: handoff(p) });
    }).join("")}</g>`;
};

const stage = (index, cameraX, drawing) => {
  const offset = REEL_X[index];
  if (offset - cameraX < -460 || offset - cameraX > 1560) return "";
  return `<g transform="translate(${offset} ${REEL_Y})" style="--reel-label-visibility:${1 - ease(Math.abs(offset - cameraX - REEL_X[0]), 130, 345)}">${drawing()}</g>`;
};

/** Static defs and backdrop; assigned once per layout. */
export const REEL_DEFS = `<defs>
  <linearGradient id="reel-background" x2="0.8" y2="1"><stop stop-color="${P.white}"/><stop offset="1" stop-color="${P.paper}"/></linearGradient>
  <radialGradient id="reel-pool"><stop stop-color="${P.water}" stop-opacity="0.48"/><stop offset="1" stop-color="${P.water}" stop-opacity="0"/></radialGradient>
  <linearGradient id="reel-stage-edge" x1="0" y1="0" x2="0" y2="1"><stop stop-color="white" stop-opacity="0"/><stop offset="0.055" stop-color="white"/><stop offset="0.90" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
  <mask id="reel-stage-window" maskUnits="userSpaceOnUse" x="0" y="692" width="1080" height="708"><rect x="0" y="692" width="1080" height="708" fill="url(#reel-stage-edge)"/></mask>
  <linearGradient id="reel-side-edge" x1="0" y1="0" x2="1" y2="0"><stop stop-color="white" stop-opacity="0"/><stop offset="0.055" stop-color="white"/><stop offset="0.945" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
  <mask id="reel-horizontal-window" maskUnits="userSpaceOnUse" x="0" y="692" width="1080" height="708"><rect x="0" y="692" width="1080" height="708" fill="url(#reel-side-edge)"/></mask>
  <linearGradient id="reel-glass" x1="0" y1="0" x2="1" y2="0.8"><stop stop-color="${P.white}"/><stop offset="1" stop-color="${P.paper}"/></linearGradient>
  <linearGradient id="reel-liquid" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${P.culture}"/><stop offset="1" stop-color="${P.foliage}"/></linearGradient>
  <linearGradient id="reel-fertiliser" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${P.foliage}"/><stop offset="1" stop-color="${P.algae}"/></linearGradient>
  <filter id="reel-uv-glow" x="-300%" y="-20%" width="700%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
  <clipPath id="reel-culture-liquid"><rect x="-158" y="-163" width="316" height="357" rx="30"/></clipPath>
  <clipPath id="reel-processor-liquid"><rect x="-158" y="-160" width="316" height="355" rx="30"/></clipPath>
  <clipPath id="reel-bottle-liquid"><path d="M-43-224H43V-188Q43-179 54-167L97-118Q112-102 112-80V90Q112 120 82 120H-82Q-112 120-112 90V-80Q-112-102-97-118L-54-167Q-43-179-43-188Z"/></clipPath>
  <clipPath id="reel-copy-window"><rect x="40" y="340" width="960" height="350"/></clipPath>
</defs>
<rect width="1080" height="1920" fill="url(#reel-background)"/><ellipse cx="500" cy="1030" rx="630" ry="680" fill="url(#reel-pool)"/>
<g opacity="0.09" fill="none" stroke="${P.air}" stroke-width="2"><path d="M978-40C770 281 1090 576 964 933S1048 1640 780 1960"/><path d="M1016-40C808 281 1128 576 1002 933S1086 1640 818 1960"/></g>`;

export function artwork(time) {
  const cameraX = cameraAt(time);
  return `<g mask="url(#reel-stage-window)"><g mask="url(#reel-horizontal-window)"><g transform="translate(${-cameraX} 0)">
    ${connections(time, cameraX)}
    ${stage(0, cameraX, () => captureDrawing(time))}${stage(1, cameraX, () => cultureDrawing(time))}${stage(2, cameraX, () => growthDrawing(time))}
    ${stage(3, cameraX, () => processingDrawing(time))}${stage(4, cameraX, () => fertiliserDrawing(time))}${stage(5, cameraX, () => cropDrawing(time))}
    ${stage(6, cameraX, () => captureDrawing(time))}${transfers(time)}</g></g></g>`;
}

const REEL_COPY = [
  { title: ["From air", "to fertiliser."], detail: ["First, capture CO₂", "from the air around us."] },
  { title: ["Feed the", "microalgae."], detail: ["Add captured CO₂,", "water and nutrients."] },
  { title: ["Grow more", "microalgae."], detail: ["Cells multiply", "inside the UV-lit reactor."] },
  { title: ["Open cells", "with ultrasound."], detail: ["Process part of the biomass", "to release its nutrients."] },
  { title: ["Liquid fertiliser.", "Made on site."], detail: ["An algae-based fertiliser", "for use where crops grow."] },
  { title: ["From carbon", "to crop."], detail: ["Algae-based liquid fertiliser.", "Delivered to the root zone."] },
];
const copyMotion = (time, i) => {
  const entering = i === 0 ? 1 : travel(time, i - 1), exiting = i === HANDOFFS.length ? 0 : travel(time, i);
  const enter = ease(entering, 0.46, 0.9), leave = ease(exiting, 0.06, 0.45);
  return { opacity: enter * (1 - leave), x: 32 * (1 - enter) - 32 * leave };
};

/** Title, detail and four-stage route, fixed while the illustrated beats glide left. */
export function copy(time) {
  const back = travel(time, 5), closing = copyMotion(time, 5).opacity;
  const concept = Math.max(1 - ease(travel(time, 4), 0.06, 0.45), ease(travel(time, 5), 0.46, 0.9));
  const stops = [0, 6.75, 16.25, 22.95, 27.2], marks = [0, 0.333, 0.666, 0.93, 1];
  const k = stops.findIndex((x, j) => j < stops.length - 1 && time <= stops[j + 1]);
  const progress = (k < 0 ? 1 : mix(marks[k], marks[k + 1], (time - stops[k]) / (stops[k + 1] - stops[k]))) * (1 - back);
  return `<text x="92" y="310" font-size="36" font-weight="800" letter-spacing="-1.4" fill="${P.ink}">Air2Growth</text>
  <text x="900" y="310" font-size="28" font-weight="500" text-anchor="end" fill="${P.muted}" opacity="${concept}">${message("Process concept")}</text>
  <text x="900" y="310" font-size="28" font-weight="500" text-anchor="end" fill="${P.muted}" opacity="${closing}">${message("In development")}</text>
  <g clip-path="url(#reel-copy-window)">${[...REEL_COPY, REEL_COPY[0]].map((c, i) => {
    const m = copyMotion(time, i);
    return m.opacity <= 0.001 ? "" : `<g opacity="${m.opacity}" transform="translate(${m.x} 0)"><text class="pf-title" x="90" y="437" font-size="${i === 3 ? 94 : 100}" font-weight="750" letter-spacing="-4" fill="${P.ink}">
      <tspan x="90">${message(c.title[0])}</tspan><tspan x="90" dy="110">${message(c.title[1])}</tspan></text>
      <text x="94" y="619" font-size="42" font-weight="450" fill="${P.muted}">${c.detail.map((line, j) => `<tspan x="94" dy="${j === 0 ? 0 : 53}">${message(line)}</tspan>`).join("")}</text></g>`;
  }).join("")}</g>
  <path d="M112 1450H886" fill="none" stroke="${P.line}" stroke-width="2"/>
  <path d="M112 1450H886" fill="none" stroke="${P.algae}" stroke-width="3" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${1 - progress}"/>
  ${["Capture", "Grow", "Process", "Fertilise"].map((name, i) => {
    const active = i === 0 ? 1 : travel(time, [0, 0, 2, 3][i]);
    return `<g opacity="${i === 0 ? 1 : 0.35 + 0.65 * active * (1 - back)}"><circle cx="${112 + i * 258}" cy="1450" r="5" fill="${P.algae}"/>
      ${label(112 + i * 258, 1500, name, { size: 28, color: P.ink, weight: 600, anchor: i === 0 ? "start" : i === 3 ? "end" : "middle" })}</g>`;
  }).join("")}`;
}
