// Анимированные иллюстрации упражнений: чистый SVG + SMIL, без зависимостей.
// sceneFor(id) → строка SVG (viewBox 200×200). Анимация идёт на GPU и работает во всех браузерах.

const SK = "#F2C9A5"; // кожа
const SH = "#60A5FA"; // одежда
const SD = "#2563EB";
const HAIR = "#CBD5E1";
const OK = "#16A34A";
const AM = "#F59E0B";

type Vals = (string | number)[];

/** Плавная циклическая анимация transform */
function A(
  type: "rotate" | "translate" | "scale",
  vals: Vals,
  dur: number,
  begin = 0,
) {
  const n = vals.length;
  const kt = vals.map((_, i) => (i / (n - 1)).toFixed(3)).join(";");
  const ks = Array(n - 1)
    .fill(".45 0 .55 1")
    .join(";");
  return `<animateTransform attributeName="transform" type="${type}" values="${vals.join(";")}" keyTimes="${kt}" calcMode="spline" keySplines="${ks}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite" additive="sum"/>`;
}
function AT(attr: string, vals: Vals, dur: number, begin = 0) {
  const n = vals.length;
  const kt = vals.map((_, i) => (i / (n - 1)).toFixed(3)).join(";");
  const ks = Array(n - 1)
    .fill(".45 0 .55 1")
    .join(";");
  return `<animate attributeName="${attr}" values="${vals.join(";")}" keyTimes="${kt}" calcMode="spline" keySplines="${ks}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>`;
}

const wrap = (inner: string, bg = "#EFF6FF") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="100%" height="100%" aria-hidden="true"><circle cx="100" cy="100" r="96" fill="${bg}"/>${inner}</svg>`;

const head = (cx = 100, cy = 52, smile = true) =>
  `<circle cx="${cx}" cy="${cy}" r="21" fill="${SK}"/><path d="M${cx - 22} ${cy - 3}c0-26 44-26 44 0c-8-12-36-12-44 0z" fill="${HAIR}"/><circle cx="${cx - 7}" cy="${cy + 1}" r="2.4" fill="#2B2F3A"/><circle cx="${cx + 7}" cy="${cy + 1}" r="2.4" fill="#2B2F3A"/>${smile ? `<path d="M${cx - 6} ${cy + 9}q6 5 12 0" stroke="#B5524A" stroke-width="2.4" fill="none" stroke-linecap="round"/>` : ""}`;
const torso = `<path d="M60 96q0-14 14-14h52q14 0 14 14v56H60z" fill="${SH}"/><rect x="93" y="70" width="14" height="14" rx="5" fill="${SK}"/>`;
const arm = (x: number, y: number, ex: number, ey: number, w = 13) =>
  `<line x1="${x}" y1="${y}" x2="${ex}" y2="${ey}" stroke="${SD}" stroke-width="${w}" stroke-linecap="round"/><circle cx="${ex}" cy="${ey}" r="7.5" fill="${SK}"/>`;
const chairFront = `<rect x="52" y="152" width="96" height="10" rx="5" fill="#B08968"/><rect x="60" y="162" width="8" height="26" rx="3" fill="#B08968"/><rect x="132" y="162" width="8" height="26" rx="3" fill="#B08968"/>`;

/* ───── сцены тела ───── */

function breath() {
  const t = 10; // 4 с вдох, 6 с выдох
  return wrap(
    `<circle cx="100" cy="100" r="44" fill="#BFDBFE" opacity=".55"><animate attributeName="r" values="44;74;44" keyTimes="0;.4;1" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1" dur="${t}s" repeatCount="indefinite"/></circle>
<circle cx="100" cy="100" r="34" fill="${SD}"><animate attributeName="r" values="34;56;34" keyTimes="0;.4;1" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1" dur="${t}s" repeatCount="indefinite"/></circle>
<text x="100" y="107" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="22" fill="#fff">Вдох<animate attributeName="opacity" values="1;1;0;0;1" keyTimes="0;.38;.42;.98;1" dur="${t}s" repeatCount="indefinite"/></text>
<text x="100" y="107" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="22" fill="#fff" opacity="0">Выдох<animate attributeName="opacity" values="0;0;1;1;0" keyTimes="0;.38;.42;.98;1" dur="${t}s" repeatCount="indefinite"/></text>`,
  );
}

function headTilt() {
  return wrap(
    `${chairFront}${torso}<g>${A("rotate", ["-20 100 78", "20 100 78", "-20 100 78"], 4)}${head()}</g>
<path d="M40 40q-10 18 0 36" stroke="${AM}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/><path d="M160 40q10 18 0 36" stroke="${AM}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/>`,
  );
}

function shoulders() {
  const r = "0 0;7 -7;0 -12;-7 -7;0 0";
  return wrap(
    `${chairFront}${torso}${head()}
<g>${A("translate", r.split(";"), 3)}<circle cx="64" cy="96" r="13" fill="${SD}"/></g>
<g>${A("translate", r.split(";"), 3, 0)}<circle cx="136" cy="96" r="13" fill="${SD}"/></g>
${arm(66, 104, 58, 148)}${arm(134, 104, 142, 148)}`,
  );
}

function armsUp() {
  const up = ["0 66 98", "-165 66 98", "0 66 98"];
  const upR = ["0 134 98", "165 134 98", "0 134 98"];
  return wrap(
    `${chairFront}${torso}${head()}
<g>${A("rotate", up, 4)}${arm(66, 98, 54, 150)}</g><g>${A("rotate", upR, 4)}${arm(134, 98, 146, 150)}</g>`,
  );
}

function swim() {
  return wrap(
    `${chairFront}${torso}${head()}
<g>${A("rotate", ["0 66 98", "360 66 98"], 3)}${arm(66, 98, 40, 140)}</g><g>${A("rotate", ["180 134 98", "540 134 98"], 3)}${arm(134, 98, 160, 140)}</g>`,
  );
}

function box() {
  return wrap(
    `${chairFront}${torso}${head()}
<g><line x1="66" y1="104" x2="78" y2="124" stroke="${SD}" stroke-width="13" stroke-linecap="round">${AT("x2", [78, 96, 78], 1.2)}${AT("y2", [126, 96, 126], 1.2)}</line><circle cx="78" cy="126" r="11" fill="#EF4444">${AT("cx", [78, 96, 78], 1.2)}${AT("cy", [126, 96, 126], 1.2)}${AT("r", [11, 15, 11], 1.2)}</circle></g>
<g><line x1="134" y1="104" x2="122" y2="124" stroke="${SD}" stroke-width="13" stroke-linecap="round">${AT("x2", [122, 104, 122], 1.2, 0.6)}${AT("y2", [126, 96, 126], 1.2, 0.6)}</line><circle cx="122" cy="126" r="11" fill="#EF4444">${AT("cx", [122, 104, 122], 1.2, 0.6)}${AT("cy", [126, 96, 126], 1.2, 0.6)}${AT("r", [11, 15, 11], 1.2, 0.6)}</circle></g>`,
  );
}

function hips() {
  const sway = ["-9 0", "0 -4", "9 0", "0 4", "-9 0"];
  return wrap(
    `<rect x="40" y="176" width="120" height="8" rx="4" fill="#CBD5E1"/>
<g>${A("translate", sway, 3.2)}<path d="M72 96q0-12 12-12h32q12 0 12 12v34H72z" fill="${SH}"/><rect x="94" y="72" width="12" height="14" rx="5" fill="${SK}"/>${head(100, 54)}${arm(74, 100, 64, 136)}${arm(126, 100, 136, 136)}</g>
<g>${A("translate", ["4 0", "0 2", "-4 0", "0 -2", "4 0"], 3.2)}<path d="M74 128h52l8 14H66z" fill="${SD}"/></g>
<rect x="78" y="142" width="14" height="34" rx="6" fill="#475569"/><rect x="108" y="142" width="14" height="34" rx="6" fill="#475569"/>`,
  );
}

/** Вид сбоку: сидячая фигура со стулом */
const sideChair = `<rect x="46" y="116" width="50" height="9" rx="4" fill="#B08968"/><rect x="46" y="64" width="8" height="58" rx="3" fill="#B08968"/><rect x="50" y="124" width="7" height="52" rx="3" fill="#B08968"/><rect x="86" y="124" width="7" height="52" rx="3" fill="#B08968"/>`;
const sideBody = (rot?: string) =>
  `<g>${rot ?? ""}<rect x="64" y="52" width="26" height="66" rx="12" fill="${SH}"/><circle cx="77" cy="40" r="18" fill="${SK}"/><path d="M60 38c0-20 34-20 34 0c-6-9-28-9-34 0z" fill="${HAIR}"/><circle cx="86" cy="40" r="2.2" fill="#2B2F3A"/></g>`;

function bend() {
  return wrap(
    `${sideChair}<rect x="76" y="106" width="64" height="16" rx="8" fill="#475569"/><rect x="128" y="112" width="14" height="52" rx="6" fill="#475569"/>
${sideBody(A("rotate", ["0 77 112", "38 77 112", "0 77 112"], 3.6))}`,
  );
}

function knees() {
  return wrap(
    `${sideChair}${sideBody()}<rect x="76" y="106" width="60" height="16" rx="8" fill="#94A3B8"/>
<g>${A("rotate", ["0 132 114", "-80 132 114", "0 132 114"], 2.4)}<rect x="126" y="108" width="14" height="52" rx="6" fill="#94A3B8"/></g>
<rect x="76" y="108" width="60" height="16" rx="8" fill="#475569"/>
<g>${A("rotate", ["0 132 116", "-80 132 116", "0 132 116"], 2.4, 1.2)}<rect x="126" y="110" width="14" height="52" rx="6" fill="#475569"/></g>`,
  );
}

function scissors() {
  return wrap(
    `${sideChair}${sideBody()}
<g>${A("rotate", ["8 80 112", "-14 80 112", "8 80 112"], 1.6)}<rect x="76" y="106" width="86" height="15" rx="7" fill="#94A3B8"/><rect x="150" y="104" width="22" height="11" rx="5" fill="#64748B"/></g>
<g>${A("rotate", ["-14 80 114", "8 80 114", "-14 80 114"], 1.6)}<rect x="76" y="108" width="86" height="15" rx="7" fill="#475569"/><rect x="150" y="109" width="22" height="11" rx="5" fill="#334155"/></g>`,
  );
}

/* ───── руки (мелкая моторика) ───── */

/** Ладонь: 5 пальцев, каждый можно анимировать отдельно */
function hand(cx: number, cy: number, anim: (i: number) => string, scale = 1) {
  const fingers = [
    { x: -27, h: 44, w: 11 },
    { x: -13, h: 56, w: 11 },
    { x: 1, h: 60, w: 11 },
    { x: 15, h: 54, w: 11 },
  ];
  let f = "";
  fingers.forEach((p, i) => {
    f += `<g transform="translate(${p.x + 6} -4)"><g>${anim(i)}<rect x="-6" y="${-p.h}" width="${p.w + 1}" height="${p.h + 6}" rx="6" fill="${SK}" stroke="#E2B48E" stroke-width="1.2"/></g></g>`;
  });
  return `<g transform="translate(${cx} ${cy}) scale(${scale})">${f}<rect x="-33" y="-6" width="66" height="50" rx="20" fill="${SK}" stroke="#E2B48E" stroke-width="1.2"/><g transform="translate(-32 26) rotate(-35)"><g>${anim(4)}<rect x="-8" y="-40" width="16" height="46" rx="8" fill="${SK}" stroke="#E2B48E" stroke-width="1.2"/></g></g></g>`;
}

const fold = (i: number, delay: number, dur = 3) =>
  A("scale", ["1 1", "1 0.35", "1 1"], dur, i * delay);

function handFist() {
  return wrap(
    `${hand(100, 118, (i) => (i < 4 ? A("scale", ["1 1", "1 0.3", "1 1"], 2.4) : A("rotate", ["0", "38", "0"], 2.4)), 1.25)}`,
    "#F0FDF4",
  );
}
function handWave() {
  return wrap(`${hand(100, 118, (i) => fold(i, 0.4, 3.2), 1.25)}`, "#F0FDF4");
}
function handKnock() {
  return wrap(
    `<rect x="36" y="150" width="128" height="10" rx="5" fill="#B08968"/>${hand(100, 130, (i) => (i < 4 ? A("rotate", ["0", "-14", "0"], 1.2, i * 0.3) : ""), 1.05)}`,
    "#F0FDF4",
  );
}
function handRings() {
  const dots = [
    { x: 73, y: 56 },
    { x: 87, y: 44 },
    { x: 101, y: 40 },
    { x: 115, y: 46 },
  ];
  return wrap(
    `${hand(100, 130, () => "", 1.15)}
${dots.map((d, i) => `<circle cx="${d.x + 14}" cy="${d.y + 8}" r="6" fill="none" stroke="${OK}" stroke-width="3"><animate attributeName="opacity" values="0;1;0" keyTimes="0;.15;.3" dur="4s" begin="${i}s" repeatCount="indefinite"/></circle>`).join("")}
<circle r="9" fill="${AM}">${AT("cx", [76, 90, 104, 118, 76], 4)}${AT("cy", [118, 80, 74, 80, 118], 4)}</circle>`,
    "#F0FDF4",
  );
}
function handPalms() {
  const palm = (x: number, delay: number) =>
    `<g transform="translate(${x} 128)"><g>${A("scale", ["1 1", "0.04 1", "1 1"], 2.4, delay)}<rect x="-26" y="-34" width="52" height="64" rx="18" fill="${SK}" stroke="#E2B48E" stroke-width="1.2"><animate attributeName="fill" values="${SK};${SK};#E8B48C;#E8B48C;${SK}" keyTimes="0;.49;.5;.99;1" dur="4.8s" begin="${delay}s" repeatCount="indefinite"/></rect></g></g>`;
  return wrap(
    `<rect x="30" y="150" width="140" height="10" rx="5" fill="#B08968"/>${palm(66, 0)}${palm(134, 0)}`,
    "#F0FDF4",
  );
}
function handLock() {
  return wrap(
    `<g>${A("translate", ["-34 0", "0 0", "-34 0"], 2.6)}<rect x="30" y="94" width="68" height="34" rx="16" fill="${SK}" stroke="#E2B48E" stroke-width="1.2"/>${[0, 1, 2, 3].map((i) => `<rect x="${86 + i * 0}" y="${96 + i * 8}" width="30" height="8" rx="4" fill="${SK}" stroke="#E2B48E" stroke-width="1"/>`).join("")}</g>
<g>${A("translate", ["34 0", "0 0", "34 0"], 2.6)}<rect x="102" y="106" width="68" height="34" rx="16" fill="#F0B88F" stroke="#E2B48E" stroke-width="1.2"/>${[0, 1, 2, 3].map((i) => `<rect x="${84 - 0}" y="${100 + i * 8}" width="30" height="8" rx="4" fill="#F0B88F" stroke="#E2B48E" stroke-width="1"/>`).join("")}</g>`,
    "#F0FDF4",
  );
}
function handPropeller() {
  return wrap(
    `<g>${A("rotate", ["0 100 100", "360 100 100"], 2.2)}<rect x="30" y="92" width="140" height="16" rx="8" fill="${SD}"/><circle cx="30" cy="100" r="11" fill="${SK}"/><circle cx="170" cy="100" r="11" fill="${SK}"/></g><circle cx="100" cy="100" r="9" fill="${AM}"/>`,
    "#F0FDF4",
  );
}

/* ───── память ───── */

function memTen() {
  let s = "";
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = 100 + Math.cos(a) * 66;
    const y = 100 + Math.sin(a) * 66 + 7;
    s += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="22" fill="${SD}" opacity=".25">${i + 1}<animate attributeName="opacity" values=".25;1;.25" keyTimes="0;.06;.2" dur="6s" begin="${(i * 0.6).toFixed(1)}s" repeatCount="indefinite"/></text>`;
  }
  return wrap(
    `${s}<g transform="translate(100 100)"><g>${A("scale", ["1 1", "1.12 1.12", "1 1"], 3)}<circle r="34" fill="#FDE68A"/><text y="12" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="34" fill="#92400E">10</text></g></g>`,
    "#FFFBEB",
  );
}

function memCards() {
  const sym = [
    `<path d="M0-8c-9-12-22 2-10 12l10 9 10-9c12-10-1-24-10-12z" fill="#EF4444"/>`,
    `<path d="M0-12l4 9 10 1-8 7 3 10-9-6-9 6 3-10-8-7 10-1z" fill="${AM}"/>`,
    `<circle r="11" fill="${OK}"/><circle r="5" fill="#fff"/>`,
  ];
  const card = (x: number, i: number) =>
    `<g transform="translate(${x} 100)"><g>${A("scale", ["1 1", "0.02 1", "1 1"], 3, i)}<rect x="-24" y="-36" width="48" height="72" rx="10" fill="#fff" stroke="${AM}" stroke-width="3"/><text y="12" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="34" fill="${AM}">?<animate attributeName="opacity" values="1;0;0;1" keyTimes="0;.5;.5;1" dur="3s" begin="${i}s" repeatCount="indefinite"/></text><g opacity="0">${sym[i]}<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.5;.5;1" dur="3s" begin="${i}s" repeatCount="indefinite"/></g></g></g>`;
  return wrap(`${card(46, 0)}${card(100, 1)}${card(154, 2)}`, "#FFFBEB");
}

function memMimic() {
  const mouths = [
    "M72 120q28 28 56 0",
    "M78 128q22 -4 44 0",
    "M86 124q14 20 28 0q-14 -10 -28 0",
    "M72 120q28 28 56 0",
  ];
  return wrap(
    `<circle cx="100" cy="100" r="58" fill="${SK}"/><path d="M42 96c0-48 116-48 116 0c-20-26-96-26-116 0z" fill="${HAIR}"/>
<circle cx="78" cy="94" r="6" fill="#2B2F3A"/><circle cx="122" cy="94" r="6" fill="#2B2F3A"/>
<path d="M60 80q18-10 34 0M106 80q16-10 34 0" stroke="#7C6A5A" stroke-width="4" fill="none" stroke-linecap="round">${AT("d", ["M60 80q18-10 34 0M106 80q16-10 34 0", "M60 74q18-12 34 0M106 74q16-12 34 0", "M60 80q18-10 34 0M106 80q16-10 34 0"], 4)}</path>
<path d="${mouths[0]}" stroke="#B5524A" stroke-width="5" fill="none" stroke-linecap="round"><animate attributeName="d" values="${mouths.join(";")}" dur="6s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.33;.66;1" keySplines=".45 0 .55 1;.45 0 .55 1;.45 0 .55 1"/></path>`,
    "#FFFBEB",
  );
}

function memThink() {
  return wrap(
    `<g transform="translate(100 118)"><g>${A("scale", ["1 1", "1.06 1.06", "1 1"], 3)}<circle r="50" fill="${SK}"/><path d="M-52 -8c0-44 104-44 104 0c-18-24-86-24-104 0z" fill="${HAIR}"/><circle cx="-18" cy="0" r="5" fill="#2B2F3A"/><circle cx="18" cy="0" r="5" fill="#2B2F3A"/><path d="M-12 22q12 8 24 0" stroke="#B5524A" stroke-width="4" fill="none" stroke-linecap="round"/></g></g>
<circle cx="150" cy="52" r="6" fill="#DBEAFE"/><circle cx="162" cy="36" r="9" fill="#BFDBFE"/><g transform="translate(150 22)"><g>${A("scale", ["0.9 0.9", "1.1 1.1", "0.9 0.9"], 2.4)}<ellipse rx="26" ry="16" fill="#fff" stroke="#93C5FD" stroke-width="2"/><text y="9" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="24" fill="${SD}">?</text></g></g>`,
    "#FFFBEB",
  );
}

const MAP: Record<string, () => string> = {
  "body-breath": breath,
  "body-relax": breath,
  "body-head": headTilt,
  "body-shoulders": shoulders,
  "body-pelvis": hips,
  "body-knees": knees,
  "body-fists": handFist,
  "body-bend": bend,
  "body-swim": swim,
  "body-scissors": scissors,
  "body-box": box,
  "body-stretch": armsUp,
  "hands-elephants": handWave,
  "hands-earthmeter": handRings,
  "hands-rings": handRings,
  "hands-shiva": handWave,
  "hands-ladder": handWave,
  "hands-horns": handWave,
  "hands-cat": handFist,
  "hands-knock": handKnock,
  "hands-lock": handLock,
  "hands-palms": handPalms,
  "hands-cork": handFist,
  "hands-balls": handFist,
  "hands-propeller": handPropeller,
  "hands-mudras": handRings,
  "mem-ten": memTen,
  "mem-mimic": memMimic,
  "mem-describe": memThink,
  "mem-opposites": memCards,
  "mem-proverbs": memThink,
  "mem-relation": memCards,
  "mem-category": memCards,
};

export const sceneFor = (
  id: string,
  kind: "body" | "hands" | "memory" = "body",
) =>
  (
    MAP[id] ??
    (kind === "memory" ? memThink : kind === "hands" ? handWave : headTilt)
  )();
