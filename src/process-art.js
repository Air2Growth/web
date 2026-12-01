import { message } from "./messages.ts";

// Port of the 30 s process film (animation/src/components/processFilm/ProcessVisual.tsx).
// Pure function of time: every frame, seek and still scene uses the same renderer.
// Frame 30 s equals frame 0 s (the film's loop-back, 28.35–29.75 s), so playback can repeat forever.
export const PROCESS_SECONDS = 30;
const LOOP = { from: 28.35, settled: 29.75, titleOut: 28.75, titleIn: 28.82, titleReady: 29.45 };
export const PROCESS_COPY = Object.freeze([
  { id: "capture", from: 0, to: 5.8, still: 4.5, title: ["Capture CO₂", "from the air."], detail: "A sorbent separates and holds the CO₂." },
  { id: "feed", from: 5.8, to: 10.8, still: 9.2, title: ["Feed the", "microalgae."], detail: "Captured CO₂ enters a UV-lit bioreactor." },
  { id: "grow", from: 10.8, to: 15.2, still: 13.6, title: ["Tiny algae.", "Growing biomass."], detail: "With water and nutrients, the culture grows." },
  { id: "ultrasound", from: 15.2, to: 21.8, still: 19.6, title: ["Open the cells", "with ultrasound."], detail: "Process part of the biomass to release nutrients." },
  { id: "fertiliser", from: 21.8, to: 26.5, still: 25.4, title: ["Algae-based", "liquid fertiliser."], detail: "Prepared for use where crops grow." },
].map(Object.freeze));

export const P = {
  paper: "#EEF3EC", ink: "#263E2D", air: "#719267", algae: "#409530", nutrient: "#A46517", uv: "#8A64D6",
  line: "#A7B89C", muted: "#536653", water: "#DCE8D7", culture: "#DBE8D5", white: "#FCFDFC", foliage: "#719267",
};
const clamp01 = (v) => Math.max(0, Math.min(1, v));
// Same as Remotion's Easing.bezier: solve x(t) = p by Newton, return y(t).
export const bezier = (x1, y1, x2, y2) => (p) => {
  if (p <= 0 || p >= 1) return clamp01(p);
  const bx = (t) => 3 * (1 - t) ** 2 * t * x1 + 3 * (1 - t) * t * t * x2 + t ** 3;
  const dx = (t) => 3 * (1 - t) ** 2 * x1 + 6 * (1 - t) * t * (x2 - x1) + 3 * t * t * (1 - x2);
  let t = p;
  for (let i = 0; i < 10; i++) t -= (bx(t) - p) / dx(t);
  return 3 * (1 - t) ** 2 * t * y1 + 3 * (1 - t) * t * t * y2 + t ** 3;
};
const cubic = bezier(0.65, 0, 0.35, 1);
export const ease = (t, a, b) => cubic(clamp01((t - a) / (b - a)));
export const mix = (a, b, p) => a + (b - a) * p;
const win = (t, a, b, fade = 0.5) => ease(t, a, a + fade) * (1 - ease(t, b - fade, b));
export const loop = (n) => ((n % 1) + 1) % 1;
export const loopOp = (p) => clamp01(Math.min(p / 0.12, (1 - p) / 0.14));
export const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const segments = (t, xs, ys, easing = (p) => p) => {
  if (t <= xs[0]) return ys[0];
  const i = xs.findIndex((x, k) => k < xs.length - 1 && t <= xs[k + 1]);
  return i < 0 ? ys.at(-1) : mix(ys[i], ys[i + 1], easing((t - xs[i]) / (xs[i + 1] - xs[i])));
};
export const text = (x, y, content, { size = 32, fill = P.ink, anchor = "middle", weight = 600, opacity = 1 } = {}) =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${fill}" opacity="${opacity}">${message(content)}</text>`;

const curves = [
  [[1180, 685], [1440, 685], [1530, 760], [1850, 760]],
  [[2290, 760], [2690, 760], [2790, 670], [3205, 670]],
  [[3595, 760], [3840, 760], [3890, 690], [4140, 690]],
];
const point = (c, p) => {
  const q = 1 - p;
  return [0, 1].map((k) => q ** 3 * c[0][k] + 3 * q * q * p * c[1][k] + 3 * q * p * p * c[2][k] + p ** 3 * c[3][k]);
};
const curvePath = (c) => `M${c[0]}C${c[1]} ${c[2]} ${c[3]}`;

export const carbon = (x, y, scale, opacity = 1, angle = 0) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})" opacity="${opacity}">
  <path d="M-33 0H33" stroke="${P.air}" stroke-width="9"/><circle cx="-40" r="19" fill="${P.white}" stroke="${P.air}" stroke-width="4"/>
  <circle cx="40" r="19" fill="${P.white}" stroke="${P.air}" stroke-width="4"/><circle r="25" fill="${P.ink}"/>
  <circle cx="-7" cy="-8" r="6" fill="${P.white}" opacity="0.35"/></g>`;

const alga = (x, y, r, angle = 0, opacity = 1, open = 0) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${r / 50})" opacity="${opacity}">
  <g transform="translate(${-open * 28} ${-open * 11}) rotate(${-open * 16})">
    <path d="M0-54C-73-61-75 62 0 54" fill="${P.culture}" stroke="${P.algae}" stroke-width="4"/>
    <path d="M-8-36C-44-37-47 26-17 37" fill="none" stroke="${P.algae}" stroke-width="13" stroke-linecap="round" opacity="0.8"/></g>
  <g transform="translate(${open * 28} ${open * 11}) rotate(${open * 16})">
    <path d="M0-54C73-61 75 62 0 54" fill="${P.culture}" stroke="${P.algae}" stroke-width="4"/>
    <path d="M18-31C42-19 39 15 21 29" fill="none" stroke="${P.algae}" stroke-width="10" stroke-linecap="round" opacity="0.7"/></g>
  <g opacity="${1 - open}"><ellipse rx="14" ry="16" cx="2" cy="3" fill="${P.algae}"/>
    <circle cx="-6" cy="-17" r="5" fill="${P.nutrient}"/><circle cx="16" cy="23" r="5" fill="${P.nutrient}"/><circle cx="-18" cy="22" r="4" fill="${P.white}"/></g></g>`;

export const drop = (x, y, size = 22, fill = P.air, opacity = 1) => `<g transform="translate(${x} ${y}) scale(${size / 30})" opacity="${opacity}">
  <path d="M0-39C-8-23-31-2-31 17A31 31 0 0 0 31 17C31-2 8-23 0-39Z" fill="${fill}"/>
  <path d="M-17 12Q-22 26-9 32" fill="none" stroke="${P.white}" stroke-width="5" opacity="0.65" stroke-linecap="round"/></g>`;

const pipe = (index, time, start, color, settled = false) => {
  const c = curves[index], d = curvePath(c), reveal = settled ? 1 : ease(time, start, start + 1.8);
  return `<g><path d="${d}" fill="none" stroke="${P.line}" stroke-width="24" opacity="0.55"/>
    <path d="${d}" fill="none" stroke="${P.white}" stroke-width="17"/>
    <path d="${d}" fill="none" stroke="${color}" opacity="0.3" stroke-width="12" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${1 - reveal}"/>
    ${range(7, (i) => {
      const p = loop((time - start) * (settled ? 0.2 : 0.23) - i / 7), [x, y] = point(c, p);
      return `<g opacity="${loopOp(p) * reveal}">${index === 0 ? carbon(x, y, 0.23) : `<circle cx="${x}" cy="${y}" r="${index === 1 ? 8 : 6}" fill="${color}"/>`}</g>`;
    })}</g>`;
};

const capture = (time, overview) => {
  const intro = 1; // settled: the opening is already established
  return `<g opacity="${intro}"><g opacity="${1 - overview * 0.5}">
    ${range(4, (i) => `<path d="M175 ${510 + i * 100}C400 ${470 + i * 100} 570 ${560 + i * 70} 895 ${520 + i * 84}" fill="none" stroke="${P.air}" opacity="0.18" stroke-width="2"/>`)}
    ${range(21, (i) => {
      const p = loop(time / 6 + i * 0.137);
      return `<circle cx="${160 + p * 1160}" cy="${510 + (i % 5) * 70 + Math.sin(p * Math.PI * 2 + i) * 15}" r="${3.5 + (i % 3)}" fill="${P.air}" opacity="${loopOp(p) * 0.4}"/>`;
    })}
    ${range(9, (i) => {
      const p = loop(time / 10 + i / 9), c = ease(p, 0.59, 0.74);
      return carbon(mix(160 + p * 1150, 974 + (i % 3) * 70, c), mix(525 + (i % 3) * 118 + Math.sin(time * Math.PI / 3 + i) * 9, 530 + Math.floor(i / 3) * 112, c), 0.47, loopOp(p), Math.sin(i * 9) * 19);
    })}
    ${text(430, 440, "Ambient air", { size: 36 })}
    <g><path d="M560 467L616 516" stroke="${P.air}" stroke-width="2" fill="none"/>${text(635, 485, "CO₂", { size: 30, fill: P.muted })}</g></g>
    <rect x="905" y="443" width="290" height="414" rx="43" fill="${P.white}" stroke="${P.ink}" stroke-width="5"/>
    <rect x="926" y="467" width="248" height="365" rx="27" fill="${P.water}"/>
    <g stroke="${P.air}" stroke-width="2" opacity="0.65">${range(7, (i) => `<path d="M${942 + i * 35} 480V819"/>`)}${range(10, (i) => `<path d="M941 ${488 + i * 35}H1159"/>`)}</g>
    ${range(9, (i) => `<circle cx="${974 + (i % 3) * 70}" cy="${530 + Math.floor(i / 3) * 112}" r="9" fill="${P.ink}" opacity="0.85"/>`)}
    <path d="M1195 685H1220M888 550H905M888 750H905" stroke="${P.ink}" stroke-width="8" stroke-linecap="round"/>
    <rect x="959" y="853" width="31" height="31" rx="6" fill="${P.ink}"/><rect x="1110" y="853" width="31" height="31" rx="6" fill="${P.ink}"/>
    <g opacity="${1 - overview}">${text(1050, 926, "CO₂ capture", { size: 33 })}
      <path d="M1225 532H1330V495" fill="none" stroke="${P.air}" stroke-width="2"/>${text(1330, 468, "Sorbent", { size: 31 })}
      ${text(1530, 640, "Captured CO₂", { size: 32, fill: P.muted })}</g></g>`;
};

const uvLight = (x, time, side) => `<g>
  <rect x="${x - 14}" y="472" width="28" height="338" rx="14" fill="${P.uv}" opacity="0.15" filter="url(#process-glow)"/>
  <rect x="${x - 9}" y="472" width="18" height="338" rx="9" fill="${P.uv}"/><rect x="${x - 3}" y="485" width="6" height="313" rx="3" fill="#EBE2FF"/>
  <path d="M${x - 13} 478H${x + 13}M${x - 13} 805H${x + 13}" stroke="${P.ink}" stroke-width="8"/>
  ${range(5, (i) => {
    const p = loop(time * 0.65 + i * 0.2);
    return `<path d="M${x + side * (20 + p * 60)} ${520 + i * 60 - 12}l${side * 12} 12l${-side * 12} 12" fill="none" stroke="${P.uv}" stroke-width="3" opacity="${loopOp(p) * 0.5}"/>`;
  })}</g>`;

const culture = (time, overview) => {
  const fed = ease(time, 6, 8.5), growth = ease(time, 10.8, 14.4), detail = win(time, 10.8, 15.2, 0.7);
  const level = 530 - fed * 24, surface = `M1898 ${level}Q1990 ${level - 19 + Math.sin(time * 1.6) * 7} 2070 ${level - 1}T2242 ${level - 1}V858H1898Z`;
  return `<g><g opacity="${0.25 + 0.75 * ease(time, 4.5, 6.3)}">
    <path d="M1900 446V819Q1900 856 1938 856H2202Q2240 856 2240 819V446" fill="${P.white}" fill-opacity="0.7" stroke="${P.ink}" stroke-width="5"/>
    <g clip-path="url(#process-tank)"><path d="${surface}" fill="${P.water}"/><path d="${surface}" fill="${P.algae}" opacity="${0.1 + growth * 0.25}"/>
      ${range(26, (i) => alga(1942 + (i % 5) * 64 + Math.sin(time * 0.7 + i * 7) * 10, 552 + Math.floor(i / 5) * 54 + Math.cos(time * 0.75 + i) * 9,
        i < 6 ? 22 : 15 + (i % 3) * 2, i * 67 + Math.sin(time + i) * 12, i < 6 ? 0.8 : ease(growth, (i - 6) / 28, (i - 6) / 28 + 0.2)))}
      ${range(8, (i) => {
        const p = loop((time - 6) * 0.26 + i / 8);
        return `<circle cx="${1930 + (i % 4) * 80 + Math.sin(p * 9) * 12}" cy="${843 - p * 330}" r="${5 + (i % 3) * 2}" fill="${P.white}" fill-opacity="0.6" stroke="${P.air}" stroke-width="1.5" opacity="${loopOp(p) * fed}"/>`;
      })}</g>
    <path d="M1920 466V809" stroke="${P.white}" stroke-width="8" opacity="0.8" stroke-linecap="round"/>
    <rect x="1880" y="424" width="380" height="31" rx="15" fill="${P.ink}"/><rect x="1918" y="855" width="304" height="23" rx="11" fill="${P.ink}"/>
    <path d="M1945 878V900M2195 878V900" stroke="${P.ink}" stroke-width="11" stroke-linecap="round"/>
    <path d="M1850 760H1900M2240 760H2290" stroke="${P.ink}" stroke-width="12"/>
    <g opacity="${fed}">${uvLight(1830, time, 1)}${uvLight(2310, time, -1)}
      <g opacity="${1 - overview}"><path d="M2310 457V405H2390" fill="none" stroke="${P.uv}" stroke-width="2"/>${text(2407, 414, "UV lights", { anchor: "start", size: 34, fill: P.uv })}
        ${drop(1990, 390, 16)}${text(1830, 429, "Water", { anchor: "end", size: 28 })}<path d="M1846 418H1948L1970 402" fill="none" stroke="${P.air}" stroke-width="2"/>
        <g fill="${P.nutrient}"><circle cx="2118" cy="378" r="9"/><circle cx="2138" cy="386" r="7"/><circle cx="2120" cy="397" r="6"/></g>
        ${text(2159, 405, "Nutrients", { anchor: "start", size: 28 })}<path d="M1990 405V425M2128 407V425" stroke="${P.air}" stroke-width="3"/></g></g>
    <g opacity="${win(time, 6.5, 14.4, 0.7)}">${range(3, (i) => {
      const p = loop(time * 0.65 + i / 3);
      return `<g opacity="${loopOp(p)}">${drop(1990 + Math.sin(p * 3) * 5, 416 + p * 127, 7)}<circle cx="${2128 + Math.sin(p * 5) * 7}" cy="${416 + p * 127}" r="5" fill="${P.nutrient}"/></g>`;
    })}</g></g>
    ${text(2070, 937, "Microalgae culture", { size: 33, opacity: 1 - overview })}
    <g opacity="${detail}"><path d="M2177 600L2390 528" stroke="${P.algae}" stroke-width="2"/><circle cx="2177" cy="600" r="12" stroke="${P.algae}" fill="none" stroke-width="2"/>
      <circle cx="2545" cy="610" r="166" fill="${P.white}" fill-opacity="0.8" stroke="${P.line}" stroke-width="3"/><circle cx="2545" cy="610" r="150" fill="${P.culture}" opacity="0.22"/>
      ${range(4, (i) => {
        const split = ease(time, 11.7, 13.5), a = i * Math.PI / 2 + Math.PI / 4;
        return alga(2545 + Math.cos(a) * split * 87, 610 + Math.sin(a) * split * 87, mix(54, 36, split), i * 48 + Math.sin(time) * 8, i === 0 ? 1 : split);
      })}${text(2545, 832, "Cells multiply", { size: 31 })}</g></g>`;
};

const processing = (time, overview) => {
  const active = ease(time, 15.3, 16.8), opened = ease(time, 18, 20.2), wave = active * (1 - ease(time, 21, 22));
  const [cellX, cellY] = point(curves[1], ease(time, 14.4, 16.4)), settle = ease(time, 16, 16.8);
  return `<g><path d="M3205 462H3595V835Q3595 866 3564 866H3236Q3205 866 3205 835Z" fill="${P.white}" fill-opacity="0.7" stroke="${P.ink}" stroke-width="5"/>
    <rect x="3208" y="535" width="384" height="329" fill="${P.water}" fill-opacity="0.65" clip-path="url(#process-sonicator)"/>
    <path d="M3208 535Q3290 523 3400 535T3592 535" stroke="${P.air}" stroke-width="2" fill="none"/>
    <rect x="3315" y="401" width="170" height="55" rx="18" fill="${P.ink}"/>
    <path d="M3374 456V532Q3374 543 3385 543H3415Q3426 543 3426 532V456" fill="${P.air}" stroke="${P.ink}" stroke-width="3"/>
    <path d="M3325 879H3475" stroke="${P.ink}" stroke-width="13" stroke-linecap="round"/>
    ${range(4, (i) => {
      const p = loop(time * 0.8 + i * 0.25);
      return `<path d="M${3363 - p * 145} ${557 + p * 188}Q3400 ${608 + p * 188} ${3437 + p * 145} ${557 + p * 188}" fill="none" stroke="${P.air}" stroke-width="${4 - p * 2}" opacity="${loopOp(p) * wave * 0.8}"/>`;
    })}
    <g opacity="${ease(time, 14.3, 14.7)}">${alga(mix(cellX, 3400, settle), mix(cellY, 680, settle), mix(18, 81, ease(time, 15.9, 16.9)), Math.sin(time * 14) * wave * 1.1, 1, opened)}</g>
    ${range(16, (i) => {
      const a = i * Math.PI * 2 / 16, p = ease(time, 18.4 + (i % 4) * 0.13, 20.8 + (i % 3) * 0.15);
      return `<circle cx="${3400 + Math.cos(a) * (26 + p * 129)}" cy="${680 + Math.sin(a) * (22 + p * 95)}" r="${4 + (i % 3) * 2}" fill="${i % 3 ? P.algae : P.nutrient}" opacity="${p}"/>`;
    })}
    <g opacity="${1 - overview}">${text(3400, 937, "Ultrasound processing", { size: 33 })}
      <g opacity="${active}"><path d="M3500 425H3675" stroke="${P.air}" stroke-width="2"/>${text(3690, 435, "Ultrasound", { anchor: "start", size: 30 })}</g>
      <g opacity="${ease(time, 19.4, 20.2)}"><path d="M3558 658H3675V627" fill="none" stroke="${P.algae}" stroke-width="2"/>${text(3690, 629, "Released nutrients", { anchor: "start", size: 30, fill: P.algae })}</g>
      ${text(2930, 613, "Harvested algae", { size: 31, fill: P.muted, opacity: active })}</g></g>`;
};

const plant = (time) => {
  const delivered = ease(time, 23.4, 25.6);
  return `<g transform="translate(4850 788)">
    <path d="M-230 14H230V133Q230 153 210 153H-210Q-230 153-230 133Z" fill="${P.water}"/><path d="M-230 14H230" stroke="${P.algae}" stroke-width="5" stroke-linecap="round"/>
    <g stroke="${P.muted}" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.68"><path d="M0 16Q-8 67 0 136M0 38Q-47 55-80 99M-4 68Q39 81 76 123M-34 64L-62 64M-39 71L-46 109M23 91L20 125M0 103L-29 132"/></g>
    <g transform="scale(${0.94 + delivered * 0.06})"><path d="M0 15Q-8-94 0-244" stroke="${P.ink}" stroke-width="9" fill="none" stroke-linecap="round"/>
      ${range(3, (i) => `<g transform="translate(0 ${-57 - i * 73})">
        <path d="M0 0Q${-55 - i * 4} ${-75 + i * 2} ${-147 + i * 20} ${-53 - i * 6}Q-105 35 0 0Z" fill="${i === 1 ? P.algae : P.foliage}" stroke="${P.algae}" stroke-width="2"/>
        <path d="M0 0Q${55 + i * 4} ${-88 + i * 3} ${135 - i * 19} ${-64 - i * 4}Q102 24 0 0Z" fill="${i === 1 ? P.foliage : P.algae}"/>
        <path d="M-5-4L${-108 + i * 15} ${-42 - i * 4}M7-7L${102 - i * 15} ${-52 - i * 4}" stroke="${P.white}" stroke-width="2" opacity="0.45"/></g>`)}</g>
    ${range(10, (i) => {
      const p = loop(time * 0.35 + i * 0.1);
      return `<circle cx="${mix(-123 + i * 21, (i % 2 ? -1 : 1) * 27, p)}" cy="${35 + p * 85}" r="4" fill="${P.algae}" opacity="${delivered * loopOp(p) * 0.75}"/>`;
    })}</g>`;
};

const fertiliser = (time, overview) => {
  const fill = ease(time, 21.8, 24), top = 857 - fill * 287, feed = "M4397 757H4510Q4550 757 4550 717V676Q4550 651 4575 651H4648V704";
  return `<g><path d="M4208 484V447Q4208 435 4220 435H4320Q4332 435 4332 447V484L4397 553V830Q4397 863 4364 863H4176Q4143 863 4143 830V553Z" fill="${P.white}" fill-opacity="0.8" stroke="${P.ink}" stroke-width="5"/>
    <g clip-path="url(#process-bottle)"><path d="M4139 ${top}Q4210 ${top - 16 + Math.sin(time * 2) * 5} 4270 ${top}T4400 ${top}V870H4139Z" fill="${P.algae}" opacity="0.85"/>
      ${range(5, (i) => `<circle cx="${4180 + i * 44}" cy="${815 - loop(time * 0.22 + i * 0.2) * 211}" r="${5 + (i % 2) * 3}" fill="${P.culture}" opacity="${fill * 0.45}"/>`)}</g>
    <path d="M4170 577V815" stroke="${P.white}" opacity="0.8" stroke-width="8" stroke-linecap="round"/><path d="M4198 440H4342" stroke="${P.ink}" stroke-width="14" stroke-linecap="round"/>
    <g opacity="${fill}" transform="translate(4270 691)"><circle r="49" fill="${P.white}" opacity="0.9"/><path d="M-17 22Q-40-25 25-31Q35 19-17 22Z" fill="${P.algae}"/>
      <path d="M-20 30L12-13" stroke="${P.white}" stroke-width="4" stroke-linecap="round"/></g>
    <path d="${feed}" stroke="${P.line}" stroke-width="21" fill="none"/><path d="${feed}" stroke="${P.white}" stroke-width="14" fill="none"/>
    <path d="${feed}" stroke="${P.algae}" stroke-width="8" fill="none" opacity="${ease(time, 23, 24) * 0.65}"/>
    <path d="M4634 704H4662" stroke="${P.ink}" stroke-width="8" stroke-linecap="round"/>
    ${range(3, (i) => {
      const p = loop(time * 0.8 + i / 3);
      return drop(4648, 721 + p * 61, 8, P.algae, loopOp(p) * ease(time, 23.4, 24.2));
    })}${plant(time)}
    <g opacity="${1 - overview}">${text(4270, 937, "Liquid fertiliser", { size: 33 })}${text(4850, 435, "Crop nutrition", { size: 31 })}</g></g>`;
};

/** Static backdrop and shared defs; the markup is assigned once, then only `art(time)` repaints. */
export const PROCESS_DEFS = `<defs>
  <linearGradient id="process-backdrop" x2="0.8" y2="1"><stop stop-color="${P.white}"/><stop offset="1" stop-color="${P.paper}"/></linearGradient>
  <radialGradient id="process-pool"><stop stop-color="${P.water}" stop-opacity="0.4"/><stop offset="1" stop-color="${P.water}" stop-opacity="0"/></radialGradient>
  <filter id="process-glow" x="-200%" y="-20%" width="500%" height="140%"><feGaussianBlur stdDeviation="13"/></filter>
  <clipPath id="process-tank"><rect x="1903" y="453" width="334" height="400" rx="30"/></clipPath>
  <clipPath id="process-sonicator"><rect x="3208" y="464" width="384" height="399" rx="28"/></clipPath>
  <clipPath id="process-bottle"><path d="M4211 484V448H4329V484L4394 554V830Q4394 860 4364 860H4176Q4146 860 4146 830V554Z"/></clipPath>
  <clipPath id="process-title-clip"><rect x="108" y="137" width="1670" height="232"/></clipPath>
</defs>
<rect width="1920" height="1080" fill="url(#process-backdrop)"/><ellipse cx="1150" cy="700" rx="1100" ry="520" fill="url(#process-pool)"/>`;

/** The machine: capture → culture → ultrasound → fertiliser, panned by a camera that pulls back, then returns to capture. */
export function artwork(time) {
  const overview = ease(time, 26.3, 27.7), back = ease(time, LOOP.from, LOOP.settled);
  const follow = segments(time, [0, 4.9, 6.5, 14.1, 15.8, 21.4, 23.1, 26.3], [0, 0, 1070, 1070, 2390, 2390, 3450, 3450], cubic);
  const scale = mix(mix(1, 0.342, overview), 1, back), tx = mix(mix(-follow, 56, overview), 0, back), ty = 410 * overview * (1 - back);
  const shown = (visible, markup) => (visible > 0.001 ? `<g opacity="${visible}">${markup()}</g>` : "");
  return `<g transform="translate(${tx} ${ty}) scale(${scale})">
    <path d="M170 900H5050" stroke="${P.line}" stroke-width="2" opacity="0.28"/>
    ${pipe(0, time, 2.2, P.air, true)}${pipe(1, time, 13.8, P.algae)}${pipe(2, time, 20.3, P.algae)}
    ${shown(1 - ease(time, 5.4, 6.7) * (1 - overview), () => capture(time, overview * (1 - back)))}
    ${shown(Math.max(overview, ease(time, 4.5, 6.3) * (1 - ease(time, 14.8, 16.4))) * (1 - back), () => culture(time, overview))}
    ${shown(Math.max(overview, ease(time, 14, 15.8) * (1 - ease(time, 22, 23.5))) * (1 - back), () => processing(time, overview))}
    ${shown(Math.max(overview, ease(time, 20.8, 22.8)) * (1 - back), () => fertiliser(time, overview))}</g>
  <g opacity="${ease(time, 27, 27.7) * (1 - ease(time, LOOP.from, LOOP.titleOut))}">
    ${text(415, 778, "Capture CO₂", { size: 34 })}${text(764, 778, "Grow microalgae", { size: 34 })}${text(1219, 778, "Release nutrients", { size: 34 })}${text(1610, 778, "Liquid fertiliser", { size: 34 })}
    ${text(764, 827, "UV-lit culture", { size: 27, fill: P.uv })}${text(1219, 827, "Ultrasound", { size: 27, fill: P.muted })}</g>`;
}

/** Title, detail and four-stage route. */
export function copy(time) {
  const stages = [["Capture", 0, 112], ["Grow", 5.8, 646], ["Process", 15.2, 1180], ["Fertilise", 21.8, 1714]];
  const back = ease(time, LOOP.from, LOOP.settled), titleOut = ease(time, LOOP.from, LOOP.titleOut), titleIn = ease(time, LOOP.titleIn, LOOP.titleReady);
  const progress = segments(time, [0, 5.8, 15.2, 21.8, 28.35], [0, 0.333, 0.666, 0.93, 1]) * (1 - back);
  const closing = ease(time, 26.6, 27.5) * (1 - titleOut);
  return `<text x="112" y="81" fill="${P.ink}" font-size="33" font-weight="800" letter-spacing="-1.4">Air2Growth</text>
  <text x="1808" y="81" text-anchor="end" fill="${P.muted}" font-size="27" font-weight="500" opacity="${Math.max(1 - ease(time, 26.1, 26.6), titleIn)}">${message("Process concept")}</text>
  <text x="1808" y="81" text-anchor="end" fill="${P.muted}" font-size="27" font-weight="500" opacity="${ease(time, 26.6, 27.1) * (1 - titleOut)}">${message("System in development")}</text>
  ${PROCESS_COPY.map((c, i) => {
    const original = (i === 0 ? 1 : ease(time, c.from, c.from + 0.48)) * (1 - ease(time, c.to - 0.38, c.to));
    const visible = i === 0 ? Math.max(original, titleIn) : original;
    const settle = i === 0 ? 0 : 16 * (1 - ease(time, c.from, c.from + 0.7));
    return visible <= 0.001 ? "" : `<g opacity="${visible}"><g clip-path="url(#process-title-clip)"><text class="pf-title" x="112" y="${214 + settle}" fill="${P.ink}" font-size="102" font-weight="750" letter-spacing="-4.8">
      <tspan x="112">${message(c.title[0])}</tspan><tspan x="112" dy="110">${message(c.title[1])}</tspan></text></g>
      <text x="116" y="388" fill="${P.muted}" font-size="34" font-weight="450" opacity="${i === 0 ? 1 : ease(time, c.from + 0.15, c.from + 0.75)}">${message(c.detail)}</text></g>`;
  }).join("")}
  <g opacity="${closing}"><text class="pf-title" x="960" y="252" text-anchor="middle" font-size="116" font-weight="750" fill="${P.ink}" letter-spacing="-5.5">${message("From carbon to crop.")}</text>
    <text x="960" y="331" text-anchor="middle" font-size="38" font-weight="450" fill="${P.muted}">${message("Algae-based liquid fertiliser. Made on site.")}</text>
    <path d="M915 414H1005" stroke="${P.algae}" stroke-width="5" stroke-linecap="round"/></g>
  <path d="M112 1012H1808" stroke="${P.line}" stroke-width="2"/>
  <path d="M112 1012H1808" stroke="${P.algae}" stroke-width="3" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${1 - progress}"/>
  ${stages.map(([label, from, x], i) => `<g opacity="${i === 0 ? 1 : 0.36 + 0.64 * ease(time, from, from + 0.5) * (1 - back)}"><circle cx="${x}" cy="1012" r="5" fill="${P.algae}"/>
    <text x="${x}" y="979" fill="${P.ink}" font-size="26" font-weight="600">${i + 1} / ${message(label)}</text></g>`).join("")}`;
}
