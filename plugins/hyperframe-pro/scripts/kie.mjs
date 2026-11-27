#!/usr/bin/env node
// kie.mjs — kie.ai provider, same CLI as fal.mjs (drop-in alternative; fal.mjs stays untouched).
//
//   node kie.mjs image  --prompt "..." --out raw/frame.png [--size 1088x1920 | --aspect 9:16]
//   node kie.mjs edit   --prompt "..." --image in.png[,in2.png] --out out.png
//   node kie.mjs video  --image first.png --prompt "..." --out out.mp4 [--duration 6]   # Hailuo 02 Standard i2v, 768P
//   node kie.mjs avatar --image face.png --audio line.mp3 --out clip.mp4 [--prompt "..."]  # Kling AI Avatar Standard
//   node kie.mjs tts    --text-file script.txt --voice <voiceId|Name> --out vo.mp3 [--speed 1] [--stability .5] [--similarity .8] [--style .25]   # ElevenLabs Multilingual v2 via kie (NO word timestamps)
//   node kie.mjs probe                                    # auth check, free
//   node kie.mjs credit                                   # remaining credits, free (1 credit ≈ $0.005)
//
// Models (kie.ai market): gpt-image-2-text-to-image, gpt-image-2-image-to-image,
//   hailuo/02-image-to-video-standard, kling/ai-avatar-standard (override with env KIE_AVATAR_MODEL=kling/ai-avatar-pro).
// API: POST https://api.kie.ai/api/v1/jobs/createTask -> data.taskId; GET /api/v1/jobs/recordInfo?taskId= ->
//   data.state (waiting|queuing|generating|success|fail), data.resultJson = '{"resultUrls":[...]}'.
//   Errors come back as HTTP 200 with a non-200 `code` in the body. Local files are sent through kie's upload
//   API (kieai.redpandaai.co, kept 3 days) because the models take public URLs.
// Credentials: KIE_API_KEY from env, else ~/.config/hyperframe-pro/kie.env (chmod 600). Never commit the key.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const API = "https://api.kie.ai";
const UPLOAD = "https://kieai.redpandaai.co/api/file-base64-upload";
const ENV_FILE = path.join(os.homedir(), ".config/hyperframe-pro/kie.env");
function key() {
  if (process.env.KIE_API_KEY) return process.env.KIE_API_KEY.trim();
  if (fs.existsSync(ENV_FILE)) {
    const m = fs.readFileSync(ENV_FILE, "utf8").match(/^\s*KIE_API_KEY\s*=\s*(.+)$/m);
    if (m) return m[1].trim();
  }
  throw new Error(`no KIE_API_KEY in env or ${ENV_FILE}`);
}
const H = () => ({ Authorization: `Bearer ${key()}`, "Content-Type": "application/json" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function jfetch(url, opt, label) {
  const r = await fetch(url, opt);
  const txt = await r.text();
  let j; try { j = JSON.parse(txt); } catch { throw new Error(`${label}: HTTP ${r.status} ${txt.slice(0, 400)}`); }
  if (!r.ok || (j.code !== undefined && j.code !== 200)) throw new Error(`${label}: code ${j.code ?? r.status} ${j.msg || ""} ${txt.slice(0, 300)}`);
  return j;
}

/** createTask + poll recordInfo. Returns the array of result URLs. */
async function run(model, input, { pollMs = 4000, maxMs = 20 * 60 * 1000, label = model } = {}) {
  const c = await jfetch(`${API}/api/v1/jobs/createTask`, { method: "POST", headers: H(), body: JSON.stringify({ model, input }) }, `${label} create`);
  const taskId = c.data?.taskId;
  if (!taskId) throw new Error(`${label}: no taskId ${JSON.stringify(c).slice(0, 300)}`);
  process.stderr.write(`  ${label}: queued ${taskId}\n`);
  const t0 = Date.now();
  for (;;) {
    await sleep(pollMs);
    const j = await jfetch(`${API}/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`, { headers: H() }, `${label} poll`);
    const d = j.data || {};
    if (d.state === "success") {
      let urls = [];
      try { urls = JSON.parse(d.resultJson || "{}").resultUrls || []; } catch {}
      if (!urls.length) throw new Error(`${label}: success but no resultUrls ${String(d.resultJson).slice(0, 300)}`);
      if (d.creditsConsumed != null) process.stderr.write(`  ${label}: ${d.creditsConsumed} credits (~$${(d.creditsConsumed * 0.005).toFixed(3)})\n`);
      return urls;
    }
    if (d.state === "fail") throw new Error(`${label}: FAILED ${d.failCode || ""} ${d.failMsg || ""}`);
    if (Date.now() - t0 > maxMs) throw new Error(`${label}: timed out after ${Math.round((Date.now() - t0) / 1000)}s (task ${taskId} may still finish)`);
    process.stderr.write(`  ${label}: ${d.state || "…"} ${Math.round((Date.now() - t0) / 1000)}s\n`);
  }
}

const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4" };
/** local file -> public URL through kie's upload API (URLs pass through unchanged). */
async function toUrl(p) {
  if (/^https?:\/\//.test(p)) return p;
  const ext = path.extname(p).slice(1).toLowerCase();
  const b64 = `data:${MIME[ext] || "application/octet-stream"};base64,${fs.readFileSync(p).toString("base64")}`;
  const j = await jfetch(UPLOAD, { method: "POST", headers: H(), body: JSON.stringify({ base64Data: b64, uploadPath: "abidin", fileName: `${Date.now()}-${path.basename(p)}` }) }, "upload");
  const u = j.data?.downloadUrl;
  if (!u) throw new Error(`upload: no downloadUrl ${JSON.stringify(j).slice(0, 300)}`);
  return u;
}
async function download(url, out) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download ${r.status} ${url}`);
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, Buffer.from(await r.arrayBuffer()));
  return out;
}
function args(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) { const k = argv[i].slice(2); const v = argv[i + 1]?.startsWith("--") ? true : argv[++i]; o[k] = v ?? true; }
    else o._.push(argv[i]);
  }
  return o;
}
/** "1088x1920" -> "9:16" (nearest ratio kie accepts); "9:16"/"auto" pass through. Default 9:16 (our videos are vertical). */
function aspect(a) {
  if (a.aspect) return String(a.aspect);
  const m = String(a.size || "").match(/^(\d+)x(\d+)$/);
  if (!m) return "9:16";
  const r = +m[1] / +m[2];
  return r > 1.6 ? "16:9" : r > 1.2 ? "4:3" : r > 0.9 ? "1:1" : r > 0.7 ? "3:4" : "9:16";
}

const cmd = process.argv[2];
const a = args(process.argv.slice(3));

if (cmd === "probe") {
  const r = await fetch(`${API}/api/v1/jobs/recordInfo?taskId=probe-000`, { headers: H() });
  const j = await r.json().catch(() => ({}));
  const bad = r.status === 401 || j.code === 401;
  console.log(`kie reachable, auth ${bad ? "REJECTED" : "accepted"} (http ${r.status}, code ${j.code} on a bogus task id — 422 is the healthy answer)`);
  if (bad) process.exit(1);
} else if (cmd === "credit") {
  const j = await jfetch(`${API}/api/v1/chat/credit`, { headers: H() }, "credit");
  console.log(`kie credits: ${j.data} (~$${(j.data * 0.005).toFixed(2)})`);
} else if (cmd === "image") {
  if (!a.prompt || !a.out) throw new Error("image needs --prompt and --out");
  const urls = await run("gpt-image-2-text-to-image", { prompt: a.prompt, aspect_ratio: aspect(a) }, { pollMs: 3000, label: "gpt-image-2" });
  for (let i = 0; i < urls.length; i++) { const out = urls.length === 1 ? a.out : a.out.replace(/(\.\w+)$/, `-${i + 1}$1`); await download(urls[i], out); console.log(out); }
} else if (cmd === "edit") {
  if (!a.prompt || !a.image || !a.out) throw new Error("edit needs --prompt --image --out");
  const input_urls = [];
  for (const f of String(a.image).split(",")) input_urls.push(await toUrl(f.trim()));
  const urls = await run("gpt-image-2-image-to-image", { prompt: a.prompt, input_urls, aspect_ratio: a.aspect || "auto" }, { pollMs: 3000, label: "gpt-image-2/edit" });
  await download(urls[0], a.out); console.log(a.out);
} else if (cmd === "video") {
  if (!a.prompt || !a.out || !a.image) throw new Error("video needs --image --prompt --out");
  const dur = +(a.duration || 6) > 6 ? "10" : "6";      // Hailuo 02 clips are 6 s or 10 s
  const urls = await run("hailuo/02-image-to-video-standard", { prompt: a.prompt, image_url: await toUrl(a.image), duration: dur, resolution: "768P", prompt_optimizer: true }, { pollMs: 5000, label: "hailuo-02/i2v" });
  await download(urls[0], a.out); console.log(`${a.out}  ${dur}s`);
} else if (cmd === "tts") {
  if (!a["text-file"] || !a.out) throw new Error("tts needs --text-file and --out");
  const text = fs.readFileSync(a["text-file"], "utf8").trim();
  const input = { text, voice: a.voice || "Brian", stability: +(a.stability ?? 0.5), similarity_boost: +(a.similarity ?? 0.8), style: +(a.style ?? 0.25), speed: +(a.speed ?? 1), language_code: "" };
  const urls = await run("elevenlabs/text-to-speech-multilingual-v2", input, { pollMs: 3000, label: "tts-v2" });
  await download(urls[0], a.out); console.log(`${a.out}  ${text.length} chars (~$${(text.length * 0.00006).toFixed(3)})`);
} else if (cmd === "avatar") {
  if (!a.image || !a.audio || !a.out) throw new Error("avatar needs --image --audio --out");
  const input = {
    image_url: await toUrl(a.image),
    audio_url: await toUrl(a.audio),
    prompt: a.prompt || "A presenter speaks naturally to the camera with a calm, friendly expression, small natural head movement, camera stays still.",
  };
  const urls = await run(process.env.KIE_AVATAR_MODEL || "kling/ai-avatar-standard", input, { pollMs: 5000, label: "kling-avatar" });
  await download(urls[0], a.out); console.log(a.out);
} else {
  console.log(fs.readFileSync(new URL(import.meta.url), "utf8").split("\n").filter((l) => l.startsWith("//")).join("\n"));
  process.exit(1);
}
