// build.mjs — "Listyo Sigit" (9:16): format berita "timeline + kartu bukti" (skill video-berita-timeline-bukti).
// Gelap + satu aksen kuning. Tanpa foto tokoh: semua kartu dirender dari kode, kutipan persis + atribusi sumber.
// storyboard.json: scenes {at,type,tl,...}; setiap cue = "kemunculan berikutnya kata ini setelah cue sebelumnya".
// Types: presenter(still) | stamp | stat | word | doc.  "tl" = indeks tanggal aktif di bar timeline atas.
import fs from "node:fs";
import path from "node:path";

export const PLAN = [
  { beat: "S0 presenter hook",     from: "start", to: "next", hero: "slam", zones: "photo full | head 250 | caption 1580" },
  { beat: "S1 stempel DIPECAT",    from: "next",  to: "next", hero: "slam", zones: "pill 300 | stamp 620-860 | sub 1180 | caption 1580" },
  { beat: "S2 3 NOV",              from: "next",  to: "next", hero: "slam", zones: "tl 130 | pill 300 | words 560 | sub 900 | caption 1580" },
  { beat: "S3 kutipan Yusril",     from: "next",  to: "next", hero: "slam", zones: "tl 130 | tag 330 | card 470-960 | src 1010 | sub 1120 | caption 1580" },
  { beat: "S4 Istana 4 Nov",       from: "next",  to: "next", hero: "slam", zones: "tl 130 | tag 330 | card 470-960 | src 1010 | sub 1120 | caption 1580" },
  { beat: "S5 enam tersangka",     from: "next",  to: "next", hero: "slam", zones: "tl 130 | pill 300 | stat 500 | label 930 | sub 1060 | caption 1580" },
  { beat: "S6 kutipan Bareskrim",  from: "next",  to: "next", hero: "slam", zones: "tl 130 | tag 330 | card 470-960 | src 1010 | sub 1120 | caption 1580" },
  { beat: "S7 29 NOV",             from: "next",  to: "next", hero: "slam", zones: "tl 130 | pill 300 | words 560 | sub 900 | caption 1580" },
  { beat: "S8 judul Detik",        from: "next",  to: "next", hero: "slam", zones: "tl 130 | tag 330 | card 470-960 | src 1010 | sub 1120 | caption 1580" },
  { beat: "S9 tanpa bukti",        from: "next",  to: "next", hero: "slam", zones: "tl 130 | pill 300 | words 520-780 | sub 1010 | caption 1580" },
  { beat: "S10 30 NOV",            from: "next",  to: "next", hero: "slam", zones: "tl 130 | pill 300 | words 560 | sub 900 | caption 1580" },
  { beat: "S11 putusan PTDH",      from: "next",  to: "next", hero: "slam", zones: "tl 130 | tag 330 | card 470-960 | src 1010 | sub 1120 | caption 1580" },
  { beat: "S12 belum ada tanggapan", from: "next", to: "next", hero: "slam", zones: "tl 130 | pill 300 | words 520-780 | sub 1010 | caption 1580" },
  { beat: "END presenter",         from: "next",  to: "end",  hero: "slam", zones: "photo full | head 250 | caption 1580" },
];

const proj = process.argv[2] || ".";
const SB = JSON.parse(fs.readFileSync(path.join(proj, "storyboard.json"), "utf8"));
const meta = JSON.parse(fs.readFileSync(path.join(proj, "assets/vo/audio_meta.json"), "utf8"));
const VO = meta.scenes[0];
const W = 1080, H = 1920;
const INK = "#0B0B0C", WHITE = "#FFFFFF", YEL = "#F5C518", GREY = "#A8A8AE", PEACH = "#17171A", PAPER = "#F3EEE0";
const fx = (n) => +n.toFixed(3);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const VO_START = 0.35;

function TA(word, after) {
  for (const w of VO.words) {
    const t = fx(VO_START + w.start);
    if (t > after + 0.01 && norm(w.text).startsWith(norm(word))) return t;
  }
  throw new Error(`cue "${word}" after ${after}s not found — the script changed; fix storyboard.json`);
}
const VO_END = fx(VO_START + VO.duration);
const TOTAL = fx(VO_END + 1.5);
if (TOTAL > 179) throw new Error(`total ${TOTAL}s exceeds the 2:59 ceiling — cut words, never speed up the voice`);

let cur = -1;
const S = SB.scenes.map((sc) => {
  const start = sc.at == null ? 0 : (cur = TA(sc.at, cur));
  if (sc.at == null) cur = 0;
  return { ...sc, start };
});
S.forEach((sc, i) => { sc.end = i + 1 < S.length ? S[i + 1].start : TOTAL; });

const tl = [], els = [];
const bg = `<svg viewBox="0 0 1080 1920" width="1080" height="1920"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${INK}"/><stop offset="1" stop-color="${PEACH}"/></linearGradient></defs><rect width="1080" height="1920" fill="url(#g)"/><g stroke="#2A2A2E" stroke-width="2" opacity="0.7">${Array.from({ length: 14 }, (_, i) => `<line x1="${i * 80}" y1="0" x2="${i * 80}" y2="1920"/>`).join("")}${Array.from({ length: 25 }, (_, i) => `<line x1="0" y1="${i * 80}" x2="1080" y2="${i * 80}"/>`).join("")}</g></svg>`;

// timeline bar: titik tanggal, yang aktif kuning
const tlBar = (idx) => {
  const D = SB.timeline || [];
  if (idx == null || !D.length) return "";
  const items = D.map((d, k) => `<div class="tld${k === idx ? " on" : ""}" style="left:${90 + k * (900 / (D.length - 1))}px"><i></i><b>${esc(d)}</b></div>`).join("");
  return `<div class="tlb"><div class="tlline"></div>${items}</div>`;
};

S.forEach((sc, i) => {
  const id = `sc${i}`, dur = fx(sc.end - sc.start + 0.3), first = i === 0;
  const at0 = first ? 0 : fx(Math.max(0, sc.start - 0.1));
  const t0 = fx(Math.max(sc.start, at0));
  let inner = "";
  if (sc.type === "presenter") {
    const has = sc.img && fs.existsSync(path.join(proj, "assets/presenter", sc.img));
    inner = (has ? `<div id="${id}i" class="photo" style="background-image:url('assets/presenter/${esc(sc.img)}')"></div>`
      : `<div id="${id}i" class="photo ph"><span>FOTO PRESENTER</span></div>`) + `<div class="shade"></div><div class="hd">${sc.head || ""}</div>`;
    tl.push(`tl.fromTo("#${id}i",{scale:1.0,transformOrigin:"50% 30%"},{scale:1.12,transformOrigin:"50% 30%",duration:${dur},ease:"none"},${t0});`);
  } else if (sc.type === "stamp") {
    inner = `${bg}<div class="pill"><span>${esc(sc.pillLabel)}</span></div><div id="${id}s" class="stampb">${esc(sc.stamp)}</div><div id="${id}x" class="stats" style="top:1180px">${esc(sc.sub || "")}</div>`;
    tl.push(`tl.fromTo("#${id}s",{scale:2.4,opacity:0,rotation:-14},{scale:1,opacity:1,rotation:-6,duration:0.38,ease:"power4.in"},${fx(t0 + 0.1)});`);
    tl.push(`tl.fromTo("#${id}x",{y:40,opacity:0},{y:0,opacity:1,duration:0.4},${fx(t0 + 0.9)});`);
  } else if (sc.type === "stat") {
    const top = sc.top || 560, size = sc.size || 330;
    inner = `${bg}${tlBar(sc.tl)}<div class="pill"><span>${esc(sc.pillLabel)}</span></div><div id="${id}s" class="stat" style="font-size:${size}px;top:${top}px">${esc(sc.value)}</div><div id="${id}l" class="statl" style="top:${top + Math.round(size * 1.08) + 20}px">${esc(sc.caption)}</div><div id="${id}x" class="stats" style="top:${top + Math.round(size * 1.08) + 150}px">${esc(sc.sub || "")}</div>`;
    tl.push(`tl.fromTo("#${id}s",{scale:0.35,opacity:0},{scale:1,opacity:1,duration:0.55,ease:"back.out(2.4)"},${fx(t0 + 0.15)});`);
    tl.push(`tl.fromTo("#${id}l",{y:40,opacity:0},{y:0,opacity:1,duration:0.4},${fx(t0 + 0.7)});`);
    tl.push(`tl.fromTo("#${id}x",{y:40,opacity:0},{y:0,opacity:1,duration:0.4},${fx(t0 + 1.2)});`);
  } else if (sc.type === "word") {
    const size = sc.size || 190, step = Math.round(size * 1.1);
    inner = `${bg}${tlBar(sc.tl)}<div class="pill"><span>${esc(sc.pillLabel)}</span></div>${sc.words.map((w, k) => `<div id="${id}w${k}" class="wd" style="top:${620 + k * step}px;color:${k % 2 ? YEL : WHITE};font-size:${size}px">${esc(w)}</div>`).join("")}<div id="${id}x" class="stats" style="top:${620 + sc.words.length * step + 60}px">${esc(sc.sub || "")}</div>`;
    sc.words.forEach((_, k) => tl.push(`tl.fromTo("#${id}w${k}",{scale:1.9,opacity:0,x:-60},{scale:1,opacity:1,x:0,duration:0.35,ease:"power4.out"},${fx(t0 + 0.2 + k * 0.45)});`));
    tl.push(`tl.fromTo("#${id}x",{y:40,opacity:0},{y:0,opacity:1,duration:0.4},${fx(t0 + 0.2 + sc.words.length * 0.45)});`);
  } else if (sc.type === "doc") {
    const quote = sc.quote.replace('id="HL"', `id="${id}h"`);
    inner = `${bg}${tlBar(sc.tl)}<div class="col"><div id="${id}t" class="tag">${esc(sc.tag)}</div><div id="${id}c" class="paper"><div class="q">${quote}</div></div><div id="${id}r" class="src">${esc(sc.src)}</div><div id="${id}x" class="stats2">${esc(sc.sub || "")}</div></div>`;
    tl.push(`tl.fromTo("#${id}t",{y:-30,opacity:0},{y:0,opacity:1,duration:0.3},${fx(t0 + 0.05)});`);
    tl.push(`tl.fromTo("#${id}c",{y:180,rotation:-6,opacity:0},{y:0,rotation:-2,opacity:1,duration:0.55,ease:"back.out(1.5)"},${fx(t0 + 0.15)});`);
    tl.push(`tl.fromTo("#${id}h",{backgroundSize:"0% 100%"},{backgroundSize:"100% 100%",duration:0.6,ease:"power2.out"},${fx(t0 + 0.9)});`);
    tl.push(`tl.fromTo("#${id}r",{opacity:0},{opacity:1,duration:0.4},${fx(t0 + 0.7)});`);
    tl.push(`tl.fromTo("#${id}x",{y:40,opacity:0},{y:0,opacity:1,duration:0.4},${fx(t0 + 1.3)});`);
  }
  els.push(`<div id="${id}" class="scn footage${sc.type === "presenter" ? " pres" : ""}">${inner}</div>`);
  // frame 0 is the social thumbnail: the first scene is on screen at t=0, never entering from nothing
  tl.push(first ? `tl.set("#${id}",{autoAlpha:1},0);` : `tl.fromTo("#${id}",{autoAlpha:0},{autoAlpha:1,duration:0.12,ease:"none"},${at0});`);
  if (!first) tl.push(`tl.fromTo("#${id}",{scale:1.04},{scale:1,duration:0.25,ease:"power3.out"},${at0});`);
  if (i + 1 < S.length) {
    const out = fx(Math.max(sc.end, at0 + 0.9));
    tl.push(`tl.to("#${id}",{autoAlpha:0,duration:0.12,ease:"none"},${out});`, `tl.set("#${id}",{autoAlpha:0},${fx(out + 0.12)});`);
  }
});

// ------------------------------------------------------------ captions (serif, kata kunci kuning)
const KEY = new Set((SB.keys || []).map(norm));
const caps = [];
{
  const lines = []; let line = [];
  for (const w of VO.words) { line.push(w); if (line.length === 3 || /[.?!:,]$/.test(w.text)) { lines.push(line); line = []; } }
  if (line.length) lines.push(line);
  lines.forEach((ln, i) => {
    const st = fx(VO_START + ln[0].start - 0.06), nx = lines[i + 1];
    const en = fx(nx ? VO_START + nx[0].start - 0.06 : VO_START + ln.at(-1).end + 0.3);
    const txt = ln.map((w) => KEY.has(norm(w.text)) ? `<mark>${esc(w.text)}</mark>` : esc(w.text)).join(" ");
    caps.push(`<div class="cap clip" id="cap-${i}" data-start="${st}" data-duration="${fx(en - st)}" data-track-index="7">${txt}</div>`);
    tl.push(`tl.fromTo("#cap-${i}",{y:12,opacity:0},{y:0,opacity:1,duration:0.14,ease:"power2.out"},${st});`);
  });
}

const page = `<!doctype html>
<html lang="id"><head><meta charset="UTF-8" /><meta name="viewport" content="width=${W}, height=${H}" />
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:${INK}}
body{font-family:Inter,system-ui,sans-serif;color:${WHITE};-webkit-font-smoothing:antialiased}
#root{position:relative;width:${W}px;height:${H}px;overflow:hidden;background:${INK}}
#scene{position:absolute;inset:0;z-index:2}
.scn{position:absolute;inset:0;overflow:hidden;opacity:0;visibility:hidden}
.scn>svg{position:absolute;left:0;top:0}
.photo{position:absolute;inset:0;background-size:cover;background-position:50% 20%;will-change:transform}
.photo.ph{display:flex;align-items:center;justify-content:center;background:#222;font-size:70px;font-weight:900;color:${YEL}}
.shade{position:absolute;inset:0;background:linear-gradient(to bottom,rgba(11,11,12,0.8) 0,rgba(11,11,12,0) 38%,rgba(11,11,12,0) 55%,rgba(11,11,12,0.9) 100%);pointer-events:none}
.hd{position:absolute;left:50px;right:50px;top:250px;text-align:center;font-size:84px;line-height:1.05;font-weight:900;letter-spacing:-0.02em;color:#fff;text-shadow:0 4px 20px rgba(0,0,0,0.6);z-index:3}
.pill{position:absolute;left:0;right:0;top:300px;text-align:center;z-index:3;font-family:ui-monospace,Menlo,monospace;font-size:34px;font-weight:700;letter-spacing:0.16em;color:${INK}}
.pill span{background:${YEL};padding:8px 28px;border-radius:10px}
.tlb{position:absolute;left:0;right:0;top:130px;height:90px;z-index:4}
.tlline{position:absolute;left:90px;right:90px;top:20px;height:3px;background:#3A3A40}
.tld{position:absolute;top:0;width:0;text-align:center}
.tld i{position:absolute;left:-9px;top:12px;width:18px;height:18px;border-radius:50%;background:#55555C}
.tld b{position:absolute;left:-70px;width:140px;top:44px;font-family:ui-monospace,Menlo,monospace;font-size:26px;font-weight:700;color:#77777E}
.tld.on i{background:${YEL};box-shadow:0 0 0 8px rgba(245,197,24,0.25)}
.tld.on b{color:${YEL}}
.stampb{position:absolute;left:0;right:0;top:640px;text-align:center;font-family:Georgia,serif;font-size:210px;line-height:1;font-weight:900;letter-spacing:-0.03em;color:${INK};background:${YEL};padding:30px 0;margin:0 60px;border-radius:14px;opacity:0;z-index:3;transform-origin:50% 50%}
.stat{position:absolute;left:0;right:0;text-align:center;font-family:Georgia,serif;line-height:1;font-weight:900;letter-spacing:-0.04em;color:${YEL};opacity:0;z-index:3}
.statl{position:absolute;left:50px;right:50px;text-align:center;font-family:Georgia,serif;font-size:62px;font-weight:900;color:#fff;opacity:0;z-index:3}
.stats{position:absolute;left:50px;right:50px;text-align:center;font-size:46px;font-weight:700;color:${GREY};opacity:0;z-index:3}
.wd{position:absolute;left:30px;right:30px;text-align:center;font-family:Georgia,serif;line-height:1;font-weight:900;letter-spacing:-0.04em;opacity:0;z-index:3;white-space:nowrap}
.col{position:absolute;left:60px;right:60px;top:430px;z-index:4;display:flex;flex-direction:column;gap:26px}
.stats2{margin-top:40px;text-align:center;font-size:50px;font-weight:700;color:#A8A8AE;opacity:0}
.tag{align-self:flex-start;background:#fff;color:${INK};padding:12px 22px;font-family:ui-monospace,Menlo,monospace;font-size:30px;font-weight:800;letter-spacing:0.06em;z-index:4;opacity:0}
.paper{background:${PAPER};color:#1B1B1D;padding:56px 54px 62px;border-radius:6px;box-shadow:0 30px 60px rgba(0,0,0,0.6);z-index:3;opacity:0}
.paper .q{font-family:Georgia,"Times New Roman",serif;font-size:78px;line-height:1.18;font-weight:700}
.hl{background:linear-gradient(${YEL},${YEL}) no-repeat left center;background-size:0% 100%;padding:0 4px}
.src{font-family:ui-monospace,Menlo,monospace;font-size:28px;letter-spacing:0.08em;color:${GREY};opacity:0;z-index:3}
.cap{position:absolute;left:40px;right:40px;top:1580px;text-align:center;font-family:Georgia,"Times New Roman",serif;font-size:68px;font-weight:700;line-height:1.1;color:#fff;text-shadow:0 4px 16px rgba(0,0,0,0.8);opacity:0;z-index:6}
.cap mark{background:${YEL};color:${INK};padding:0 10px;border-radius:10px;text-shadow:none}
</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${TOTAL}" data-width="${W}" data-height="${H}">
  <div id="scene" class="clip" data-start="0" data-duration="${TOTAL}" data-track-index="3">
    ${els.join("\n    ")}
  </div>
  ${caps.join("\n  ")}
  <audio id="vo" src="assets/vo/${VO.wav}" data-start="${VO_START}" data-duration="${fx(VO.duration)}" data-track-index="30" data-volume="1"></audio>
</div>
<script>
  window.__timelines = window.__timelines || {};
  gsap.set(".scn",{autoAlpha:0});
  const tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
  ${tl.join("\n  ")}
  window.__timelines["main"] = tl;
</script>
</body></html>
`;
fs.writeFileSync(path.join(proj, "index.html"), page);
console.log(`wrote index.html  total=${TOTAL}s  scenes=${S.length}  tweens=${tl.length}  captions=${caps.length}`);
