// A tiny deterministic timeline: every frame is a pure function of time, so rendering can be split across workers.
const $ = (s) => typeof s === "string" ? document.querySelector(s) : s;
const E = {
  lin: (p) => p, out: (p) => 1 - (1 - p) ** 4, io: (p) => p < .5 ? 8 * p ** 4 : 1 - (-2 * p + 2) ** 4 / 2,
  back: (p) => 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2, in: (p) => p ** 3,
};
const base = { x: 0, y: 0, s: 1, r: 0, o: 1, b: 0, d: 0, sx: 1 };
const tracks = new Map(), scenes = [], hooks = [];
function to(sel, at, dur, props, ease = "out") {
  const el = $(sel);
  if (!el) throw Error("missing " + sel);
  const t = tracks.get(el) || {};
  tracks.set(el, t);
  for (const [k, v] of Object.entries(props)) {
    const list = (t[k] ||= []), prev = list.at(-1);
    if (prev && at < prev.at) throw Error("unordered " + sel + " " + k + " " + at);
    const [from, end] = Array.isArray(v) ? v : [prev ? prev.end : base[k], v];
    list.push({ at, dur, from, end, ease: E[ease] });
  }
}
const scene = (id, a, b) => scenes.push([$(id), a, b]);
const rise = (sel, at, dur = .7, y = 46) => to(sel, at, dur, { y: [y, 0], o: [0, 1] });
const gone = (sel, at, dur = .3) => to(sel, at, dur, { o: 0 }, "lin");
const pop = (sel, at, dur = .5) => to(sel, at, dur, { s: [.6, 1], o: [0, 1] }, "back");
const mark = (sel, at, dur = .5) => to(sel, at, dur, { sx: [0, 1] }, "io");
const ring = (sel, at) => to(sel, at, .45, { s: [1.35, 1], o: [0, 1] });
const line = (sel, at, dur = .7) => { $(sel).style.strokeDasharray = "1 1"; to(sel, at, dur, { d: [1, 0] }, "io"); };
const drift = (sel, a, b, props) => to(sel, a, b - a, props, "lin");
function value(list, t) {
  let cur = list[0];
  for (const seg of list) if (seg.at <= t) cur = seg;
  const p = cur.dur ? Math.min(1, Math.max(0, (t - cur.at) / cur.dur)) : t >= cur.at ? 1 : 0;
  return cur.from + (cur.end - cur.from) * cur.ease(p);
}
window.seek = (t) => {
  for (const [el, a, b] of scenes) el.style.display = t >= a && t < b ? "block" : "none";
  for (const [el, props] of tracks) {
    const v = { ...base };
    for (const k in props) v[k] = value(props[k], t);
    if (props.d) el.style.strokeDashoffset = v.d;
    if (props.x || props.y || props.s || props.r || props.sx)
      el.style.transform = `translate(${v.x}px,${v.y}px) rotate(${v.r}deg) scale(${v.s * v.sx},${v.s})`;
    if (props.o) { el.style.opacity = v.o; el.style.visibility = v.o <= .001 ? "hidden" : "visible"; }
    if (props.b) el.style.filter = v.b > .05 ? `blur(${v.b}px)` : "";
  }
  for (const h of hooks) h(t);
};
const UI = "../../tmp/film/ui/";
function layer(parent, name, a, b, cls = "l") {
  const i = new Image(); i.src = UI + name + ".png"; i.className = cls;
  $(parent).append(i);
  hooks.push((t) => { i.style.display = t >= a && t < b ? "block" : "none"; });
  return i;
}
function tap(sel, at, x, y) {
  if (!tracks.get($(sel))) to(sel, 0, 0, { o: [0, 0], s: [1, 1] });
  to(sel, at - .02, 0, { x: [x, x], y: [y, y] }, "lin");
  to(sel, at, .5, { s: [.35, 1.5], o: [1, 0] });
}

/* A: the doorstep */
to("#black", 0, .5, { o: [1, 0] }, "lin");
scene("#bell", 0, 2.0);
drift("#bellcam", 0, 2.1, { s: [1.02, 1.16] });
to("#bell .finger", 0, .45, { x: [220, 0], y: [260, 0] }); to("#bell .finger", 1.0, .7, { x: 200, y: 280 }, "io");
to("#bell .btn", .42, .1, { s: .9 }); to("#bell .btn", .95, .2, { s: 1 });
to("#bell .r1", .5, 1.1, { s: [.7, 3.4], o: [.8, 0] }); to("#bell .r2", 1.0, 1.0, { s: [.7, 3.4], o: [.7, 0] });
scene("#class", 2.0, 4.3);
drift("#desk", 2.0, 4.4, { s: [1.12, 1.04] });
to("#deskphone", 2.0, .8, { y: [220, 0], r: [16, 9], s: [1, 1] });
scene("#door", 4.3, 13.65);
for (let k = 0, g = $("#toran"); k < 17; k++) {
  const x = 556 + k * 35.4, u = ((x - 548) % 292) / 292, y = 128 + 4 * u * (1 - u) * 42 + 6;
  g.innerHTML += `<use href="#flower${k % 2 ? "Y" : ""}" x="${x}" y="${y}"/>` + (k % 4 === 2 ? `<path d="M${x} ${y + 16}q-16 34 0 62q16-28 0-62z" fill="#3f9a5b"/>` : "");
}
to("#doorcam", 4.3, 9.4, { s: [1.0, 1.09] }, "lin");
to("#courierG", 4.3, .8, { y: [30, 0] }); to("#maaG", 4.3, 1.0, { x: [240, 0] });
to("#call", 5.9, .6, { x: [-640, 0] }, "back");
for (let k = 0; k < 4; k++) for (let j = 0; j < 6; j++) to("#call", 6.55 + k + j * .08, .08, { r: j === 5 ? 0 : j % 2 ? -1.6 : 1.6 }, "lin");
to("#call .c1", 10.9, .15, { o: [1, 0] }, "lin"); to("#call .c2", 10.95, .25, { o: [0, 1] }, "lin");
pop(".b1", 6.9); to(".b1", 11.0, .25, { o: 0 }, "lin");
pop(".b2", 11.2);
to("#maaG", 6.9, .3, { y: -6 }); to("#maaG", 10.7, .4, { y: 0 });
scene("#decide", 13.65, 22.5);
to("#lab", 13.65, .9, { s: [.72, 1], r: [-7, -3], y: [60, 0] }); drift("#lab", 14.6, 22.5, { s: 1.04 });
mark("#lab .h1", 14.8);
pop(".p1", 15.0); pop(".p2", 17.15); pop(".p3", 19.2);
for (let k = 0; k < 4; k++) { to(".p3", 20 + k * BEAT(), .12, { s: 1.05 }); to(".p3", 20.12 + k * BEAT(), .4, { s: 1 }); }
function BEAT() { return .625; }

/* B: the name */
scene("#title", 22.5, 31.15);
to("#title .halo", 22.5, 1.4, { s: [.2, 1] }); to("#title .halo2", 22.5, 1.0, { s: [.1, 1] });
to("#hin .w1", 22.62, .5, { s: [.5, 1], o: [0, 1] }, "back"); to("#hin .w2", 22.98, .5, { s: [.5, 1], o: [0, 1] }, "back");
to("#hin", 24.5, .5, { y: [0, -150], o: [1, 0], s: [1, .8] }, "io");
to("#lat", 24.7, .7, { y: [130, 0], o: [0, 1] }); rise("#mean", 25.4);
pop(".k1", 27.6); pop(".k2", 28.0); pop(".k3", 28.4);

drift("#title .halo", 24, 31.2, { s: 1.12 }); drift("#title .halo2", 24, 31.2, { s: 1.16 });

/* C: the buyer, in the real app */
scene("#buyer", 31.15, 46.8);
const VW = 1520, VH = 886;
const cam = (cx, cy, z, h = 800) => ({ x: Math.min(0, Math.max(VW - 1280 * z, VW / 2 - cx * z)), y: Math.min(0, Math.max(VH - h * z, VH / 2 - cy * z)), s: z });
const C = [["d-create", 31, 34.55], ["d-scan", 34.55, 36.2], ["d-read", 36.2, 39.1], ["d-fields", 39.1, 40.35], ["d-one", 40.35, 41.3], ["d-2", 41.3, 42], ["d-3", 42, 44.2], ["d-link", 44.2, 47]];
for (const [n, a, b] of C) layer("#bcam", n, a, b);
to("#bw", 31.15, .9, { y: [120, 0], o: [0, 1] });
const start = cam(640, 400, 1.1875);
to("#bcam", 31.15, 0, { x: [start.x, start.x], y: [start.y, start.y], s: [start.s, start.s] });
to("#bcam", 32.4, 1.1, cam(440, 460, 1.62), "io");
to("#bcam", 34.6, .8, cam(640, 400, 1.5), "io");
to("#bcam", 36.3, 1.0, cam(640, 470, 2.25), "io");
to("#bcam", 39.1, .7, cam(640, 600, 2.0), "io");
to("#bcam", 40.4, .8, cam(520, 520, 1.62, 844), "io");
to("#bcam", 42.5, .9, cam(640, 700, 1.7, 942), "io");
to("#bcam", 44.3, .9, cam(640, 780, 1.66, 1042), "io");
// The cursor lives in stage space; where() maps app coordinates through the camera.
const cams = tracks.get($("#bcam"));
const where = (x, y, t) => { const s = value(cams.s, t); return [200 + value(cams.x, t) + x * s, 124 + value(cams.y, t) + y * s]; };
const hop = (at, dur, x, y, when = at + dur) => { const [a, b] = where(x, y, when); to("#bcur", at, dur, { x: a, y: b }, "io"); };
const press = (at) => { to("#bcur", at - .08, .08, { s: .82 }); to("#bcur", at + .02, .2, { s: 1 }); };
to("#bcur", 31.15, 0, { x: [1760, 1760], y: [900, 900], s: [1, 1] });
to("#bcur", 31.9, .9, { x: 1700, y: 640 }, "io");
const dropAt = where(414, 470, 34.4);
to("#drag", 31.7, .6, { x: [1920, 1540], y: [560, 560], r: [10, 5], s: [1, 1] });
press(32.9);
to("#drag", 33.0, 1.4, { x: dropAt[0] - 150, y: dropAt[1] - 100, r: -2 }, "io"); to("#bcur", 33.0, 1.4, { x: dropAt[0] + 10, y: dropAt[1] - 20 }, "io");
to("#drag", 34.42, .22, { s: .5, o: [1, 0] }, "in");
hop(39.2, .85, 640, 717); press(40.25); hop(40.6, .6, 270, 472); hop(42.7, 1.1, 860, 768); press(44.05); hop(44.9, 1.1, 560, 832); press(46.3);
{ const [x, y] = where(640, 717, 40.2); tap("#btap", 40.25, x + 6, y + 6); }
{ const [x, y] = where(860, 768, 44.05); tap("#btap", 44.05, x + 6, y + 6); }
{ const [x, y] = where(560, 832, 46.3); tap("#btap", 46.3, x + 6, y + 6); }

/* D: at the door, in the real app */
scene("#recv", 46.8, 76.7);
const P = [["m-card", 46, 51.6], ["m-scan", 53.2, 54.1], ["m-x-read", 54.1, 55.7], ["m-x-fields", 55.7, 56.5], ["m-x-used", 56.5, 58.4], ["m-x-type1", 58.4, 58.7], ["m-x-type2", 58.7, 59], ["m-x-type3", 59, 60.2], ["m-x-result", 60.2, 68.2], ["m-x-hindi", 68.2, 71.35], ["m-x-play", 71.35, 76]];
const pg = Object.fromEntries(P.map(([n, a, b]) => [n, layer("#pages", n, a, n === "m-x-play" ? 77 : b, "page")]));
to("#ph", 46.8, 1.0, { y: [900, 0], r: [8, 0], s: [1, 1] });
const near = (sel, at, s, y, dur = .8) => to(sel, at, dur, { s, y }, "io");
near("#ph", 48.4, 1.3, 128, 1.0); near("#ph", 50.2, 1.3, -40, 1.0); near("#ph", 51.5, 1.12, 0, .6);
near("#ph", 54.0, 1.36, 40, .8); near("#ph", 55.6, 1.3, -110, .7); near("#ph", 57.0, 1.36, -150, 1.0);
rise("#recv .t1", 47.4); gone("#recv .t1", 51.4);
to(pg["m-card"], 49.2, 1.3, { y: [0, -150] }, "io");
tap("#ptap", 51.4, 12 + 117, 52 + 646 - 150);
hooks.push((t) => { $("#camview").style.display = t >= 51.6 && t < 53.2 ? "block" : "none"; });
to("#camview .cw", 51.6, 1.4, { s: [1.35, 1.04], r: [-9, -2], x: [34, 0] });
to("#camview .flash", 53.0, .2, { o: [0, 1] }, "lin"); to("#camview .shut", 52.95, .1, { s: .85 });
to("#recv .t2", 51.7, .8, { y: [70, 0], o: [0, 1] }); gone("#recv .t2", 56.2);
to("#recv .scanline", 53.2, 1.0, { y: [-140, 500], o: [1, 1] }, "io"); to("#recv .scanline", 54.2, .2, { o: 0 }, "lin");
mark("#recv .g1", 54.1); mark("#recv .g2", 54.35); ring("#recv .g3", 54.6); rise("#recv .g4", 54.2);
tap("#ptap", 56.35, 12 + 195, 52 + 723);
to(pg["m-x-used"], 56.7, 1.0, { y: [0, -329] }, "io");
for (const k of [1, 2, 3]) to(pg["m-x-type" + k], 58, 0, { y: [-329, -329] });
rise("#recv .t3", 56.7); gone("#recv .t3", 60.0, .2);
hooks.push((t) => { $("#typed").textContent = "999".slice(0, t < 58.4 ? 0 : t < 58.7 ? 1 : t < 59 ? 2 : 3); });
tap("#ptap", 59.95, 12 + 195, 52 + 993 - 329);
to("#redwash", 60.2, .35, { o: [0, 1] }, "lin"); to("#redwash", 67.9, .8, { o: 0 }, "lin");
to(pg["m-x-result"], 60.2, 0, { y: [-196, -196] }); to(pg["m-x-hindi"], 68, 0, { y: [-190, -190] }); to(pg["m-x-play"], 71, 0, { y: [-190, -190] });
to("#ph", 60.2, .6, { s: 1.5, r: -2, y: 180 }, "back"); drift("#ph", 61, 67.2, { s: 1.54 });
to("#ph", 67.2, .7, { s: 1.35, r: 0, y: 140 }, "io"); near("#ph", 68.9, 1.46, 165, .9); near("#ph", 70.6, 1.4, 30, .7);
pop("#recv .t4", 60.35, .6); pop("#recv .e1", 62.6); pop("#recv .e2", 63.0); gone("#recv .t4", 67.4);
to(pg["m-x-result"], 67.3, .6, { y: 0 }, "io");
to(pg["m-x-hindi"], 68.8, .8, { y: -190 }, "io"); tracks.get(pg["m-x-hindi"]).y = [{ at: 68.2, dur: .001, from: 0, end: 0, ease: E.lin }, { at: 68.9, dur: .9, from: 0, end: -190, ease: E.io }];
tap("#ptap", 68.1, 12 + 341, 52 + 31);
tap("#ptap", 71.3, 12 + 58, 52 + 623 - 190);
rise("#recv .t5", 67.8); rise("#recv .t7", 68.6); gone("#recv .t7", 71.2, .25); rise("#recv .t6", 71.55);
for (let k = 0; k < 26; k++) $("#wave").innerHTML += '<i style="width:17px;border-radius:9px;background:#284fe6;display:block"></i>';
hooks.push((t) => { const on = t > 71.6 && t < 75.85; [...$("#wave").children].forEach((e, k) => { const v = Math.abs(Math.sin(t * 9 + k * 1.7) * Math.sin(t * 5.3 + k * .61)); e.style.height = (on ? 16 + 100 * v * (.35 + .65 * Math.sin(Math.PI * (k + .5) / 26)) : 16) + "px"; }); });

/* E: three tricky labels */
scene("#cases", 76.7, 97.1);
for (const [id, a, b] of [["#q1", 76.7, 85.1], ["#q2", 85.1, 92.0], ["#q3", 92.0, 97.2]]) { to(id, a, .7, { x: [160, 0], o: [0, 1] }); to(id, b - .22, .22, { o: 0, x: -80 }, "in"); }
const R = [["m-pre-used", 76, 82.6], ["m-pre-result", 82.6, 85.1], ["m-digit-used", 85.1, 89.9], ["m-digit-result", 89.9, 92], ["m-torn-used", 92, 94.2], ["m-torn-result", 94.2, 98]];
for (const [n, a, b] of R) { const i = layer("#pages2", n, a, b, "page"); const y = n.endsWith("used") ? -329 : -196; to(i, a, 0, { y: [y, y] }); }
to("#ph2", 76.7, .9, { y: [900, 0], s: [1, 1] });
for (const [a, b] of [[82.6, 85.0], [89.9, 91.9], [94.2, 97.2]]) { to("#ph2", a, .55, { s: 1.46, y: 175 }, "back"); to("#ph2", b, .5, { s: 1, y: 0 }, "io"); }
ring("#q1 .i1", 79.4); to("#q1 .i1", 81.1, .2, { o: 0 }); mark("#q1 .i2", 81.3); rise("#q1 .i3", 82.7);
to("#q2 .d2", 88.4, .18, { s: 1.5 }); to("#q2 .d2", 88.6, .6, { s: 1.12 });
ring("#q3 .j1", 93.0);
to("#q2 .sweep", 85.8, .3, { o: [0, 1] }, "lin"); to("#q2 .sweep", 85.9, 2.4, { x: [0, 469] }, "lin"); to("#q2 .sweep", 88.7, .4, { o: 0 }, "lin");

/* F: how it works */
$("#how").style.display = "block";
scene("#how", 97.1, 120.4);
rise("#read > .big", 97.5); to("#hd", 97.2, 1.0, { y: [120, 0], o: [0, 1] });
const nodes = [[1, 101.0], [2, 104.7], [3, 107.7]];
for (const [k, at] of nodes) { line("#read .l" + k, at, .7); to("#read .n" + k, at + .35, .6, { x: [60, 0], o: [0, 1] }); (k === 2 ? ring : mark)(`#hd .n${k}h`, at - .1); }
to("#hd .beam", 98.4, 0, { o: [1, 1] }); to("#hd .beam", 98.4, 1.2, { y: [-130, 600] }, "io"); to("#hd .beam", 99.7, 1.2, { y: -130 }, "io");
for (const [k, at] of nodes) for (let n = 0; n < 3; n++) {
  const c = document.createElementNS("http://www.w3.org/2000/svg", "circle"), path = $("#read .l" + k), len = path.getTotalLength();
  c.setAttribute("r", 8); $("#dots").append(c);
  hooks.push((t) => { const p = ((t - at - .7) / 2 + n / 3) % 1, on = t > at + .7, q = path.getPointAtLength(len * (on ? p : 0)); c.setAttribute("cx", q.x); c.setAttribute("cy", q.y); c.style.opacity = on ? Math.min(1, 5 * p, 5 * (1 - p)) : 0; });
}
to("#read", 111.65, .5, { x: [0, -260], o: [1, 0] }, "in");
to("#rules", 111.95, .7, { x: [260, 0], o: [0, 1] });
rise("#rules .u4", 112.8);
for (const [k, at] of [[1, 115.95], [2, 117.3], [3, 118.9]]) { to("#rules .u" + k, 112.5 + k * .16, .6, { x: [-90, 0], o: [0, 1] }); to(`#rules .u${k} em`, at - .15, .4, { x: [24, 0], o: [0, 1] }); pop(`#rules .u${k} svg`, at + .1); }
for (let k = 1; k < 5; k++) { pop("#rules .v" + k, 113.3 + k * .3); to("#rules .v" + k, 119.4, .4, k === 2 ? { s: 1.04 } : { o: .3 }); }

/* G: privacy */
scene("#safe", 120.4, 129.95);
rise("#safe .big", 120.6); rise("#safe .z1", 120.7);
line("#safe .s1", 122.5, .5); rise("#safe .z2", 122.8); line("#safe .s2", 123.4, .5); to("#safe .z3", 122.9, .8, { y: [1100, 40], s: [.9, .9] });
line("#safe .s3", 124.4, 1.0); pop("#safe .z4", 124.7);
{ const i = layer("#pages3", "m-card", 120, 127.2, "page"), k = layer("#pages3", "m-revoked", 127.2, 130, "page"); void i; void k; }
to("#safe .z3", 127.2, .15, { s: .95 }); to("#safe .z3", 127.35, .5, { s: .9 });
$("#cipher").textContent = "k9Xv2Qe0bT7mWc-4uRzLh8sYpA1fJdN6oGiV3xEaKtB5wHqMrU_CyS0nZlPj7DgFe2XvQk9bTmWc4uRz";

/* H: evidence and limits */
scene("#proof", 129.4, 142.3);
for (let k = 0; k < 16; k++) { $("#ticks").insertAdjacentHTML("beforeend", '<div style="height:138px;border-radius:30px;background:#0b7a5c;display:grid;place-items:center"><svg width="70" height="70"><path d="M14 37l14 14 29-31" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></div>'); pop($("#ticks").lastChild, 129.9 + k * .085, .4); }
to("#proof", 129.4, .5, { y: [1080, 0] }); rise("#proof .pt", 130.2); rise("#proof .pt2", 131.6); to("#proof .pr", 134.2, .7, { x: [960, 0] }, "io");
hooks.push((t) => { $("#cnt").textContent = Math.round(16 * E.out(Math.min(1, Math.max(0, (t - 129.8) / 1.3)))); });
rise("#proof .o1", 134.9); rise("#proof .o2", 136.6); pop("#proof .o3", 138.9);

/* I: close */
scene("#fin", 142.3, 151);
to("#fin .halo", 142.3, 1.4, { s: [.2, 1] }); to("#fin .art", 142.4, .8, { s: [.4, 1], o: [0, 1] }, "back"); drift("#fin .halo", 143.8, 149.8, { s: 1.1 }); drift("#fin .art", 143.3, 149.8, { y: [0, -16] }); to("#fin .nm", 142.6, .7, { y: [80, 0], o: [0, 1] });
rise("#fin .tg", 144.2); rise("#fin .cr", 145.6); to("#black", 148.6, 1.2, { o: 1 }, "lin");
hooks.push((t) => { $("#tag").style.display = (t > 31.6 && t < 97.1) || (t > 121 && t < 129.4) ? "block" : "none"; });
// Scale highlight bars from their left edge.
document.querySelectorAll(".hl").forEach((e) => (e.style.transformOrigin = "0 50%"));
window.ready = Promise.all([document.fonts.load("800 40px J", "K₹"), document.fonts.load("800 40px D", "कि"), ...[...document.images].map((i) => i.decode())]).then(() => { seek(0); return true; });
