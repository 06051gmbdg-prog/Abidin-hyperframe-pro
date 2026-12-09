#!/usr/bin/env node
// buffer-post.mjs — kirim video render ke channel Buffer lain (mis. TikTok di akun Buffer C) lewat Buffer MCP (HTTP).
// pakai: BUFFER_TOKEN=... node buffer-post.mjs --video <slug> --service tiktok [--when 2026-12-04T19:00:00+07:00] [--channel "nama"] [--live]
// Tanpa --live hanya uji coba: memeriksa token dan channel, mencetak isi posting, TIDAK mengirim.
import fs from "node:fs";
import path from "node:path";

const A = process.argv.slice(2), arg = (k, d = "") => { const i = A.indexOf("--" + k); return i >= 0 && A[i + 1] && !A[i + 1].startsWith("--") ? A[i + 1] : d; };
const LIVE = A.includes("--live");
const TOKEN = (process.env.BUFFER_TOKEN || "").trim();
const URL_MCP = process.env.BUFFER_MCP_URL || "https://mcp.buffer.com/mcp";
const slug = arg("video"), service = arg("service", "tiktok"), when = arg("when", "queue"), chName = arg("channel");
const repo = process.env.GITHUB_REPOSITORY || "06051gmbdg-prog/Abidin-hyperframe-pro";
if (!TOKEN) { console.error("BUFFER_TOKEN kosong (isi secret BUFFER_C_TOKEN)."); process.exit(1); }
if (!slug) { console.error("--video <slug> wajib"); process.exit(1); }

let sid = null, rid = 0;
async function rpc(method, params, note = false) {
  const body = { jsonrpc: "2.0", method, params: params || {} };
  if (!note) body.id = ++rid;
  const r = await fetch(URL_MCP, { method: "POST", headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...(sid ? { "Mcp-Session-Id": sid } : {}) }, body: JSON.stringify(body) });
  sid = r.headers.get("Mcp-Session-Id") || sid;
  const txt = (await r.text()).trim();
  if (!r.ok) throw new Error(`HTTP ${r.status} dari Buffer: ${txt.slice(0, 300)}`);
  if (note || !txt) return null;
  let msg = null;
  if (txt.startsWith("event:") || txt.startsWith("data:")) { for (const l of txt.split("\n")) if (l.startsWith("data:")) { try { const m = JSON.parse(l.slice(5)); if (m.id === rid) msg = m; } catch {} } } else msg = JSON.parse(txt);
  if (!msg) throw new Error("respons kosong");
  if (msg.error) throw new Error("Buffer error: " + (msg.error.message || JSON.stringify(msg.error)));
  return msg.result;
}
async function tool(name, args) {
  const res = await rpc("tools/call", { name, arguments: args });
  const texts = (res.content || []).filter((c) => c.type === "text").map((c) => c.text);
  if (res.isError) throw new Error(`tool ${name} gagal: ${texts.join(" ").slice(0, 300)}`);
  for (const t of texts) { try { const j = JSON.parse(t); if (!(j && Object.keys(j).join() === "rateLimit")) return j; } catch {} }
  return {};
}

await rpc("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "hyperframe-pro", version: "1.0" } });
await rpc("notifications/initialized", {}, true).catch(() => {});
const acc = await tool("get_account", {});
const orgs = acc.organizations || [];
if (!orgs.length) throw new Error("akun Buffer tidak punya organisasi");
let chosen = null;
for (const o of orgs) {
  const chs = await tool("list_channels", { organizationId: o.organizationId ?? o.id });
  const list = Array.isArray(chs) ? chs : chs.channels || chs.data || [];
  for (const x of list) console.log(`DAFTAR | org=${o.name} | ${x.service} | ${x.displayName || x.name} | ${x.isDisconnected ? "TERPUTUS" : "aktif"}`);
  const c = list.find((x) => x.service === service && !x.isDisconnected && (!chName || (x.name || "").toLowerCase().includes(chName.toLowerCase()) || (x.displayName || "").toLowerCase().includes(chName.toLowerCase())));
  if (c) { chosen = { org: o, ch: c }; break; }
}
if (!chosen) throw new Error(`tidak ada channel ${service} yang terhubung di akun Buffer ini`);
console.log(`organisasi: ${chosen.org.name} | channel: ${chosen.ch.displayName || chosen.ch.name} (${service})`);

const D = path.join("videos", slug), post = JSON.parse(fs.readFileSync(path.join(D, "publish/post.json"), "utf8"));
const tags = (post.hashtags || []).map((h) => "#" + h.replace(/^#/, "")).join(" ");
const caption = post.caption.includes("#") && /#\w+\s*$/.test(post.caption) ? post.caption : `${post.caption}\n\n${tags}`;
const title = (post.title || "").replace(/#\w+/g, "").trim().slice(0, 90);
const video = `https://raw.githubusercontent.com/${repo}/renders-${slug}/video.mp4?v=${arg("v", "1")}`;
const args = { channelId: chosen.ch.id, schedulingType: "automatic", text: caption, assets: [{ video: { url: video } }] };
if (when === "queue") args.mode = "addToQueue"; else if (when === "now") args.mode = "shareNow"; else { args.mode = "customScheduled"; args.dueAt = when; }
if (service === "tiktok") args.metadata = { tiktok: { title, isAiGenerated: true } };
else if (service === "youtube") args.metadata = { youtube: { type: "short", title: title || slug, categoryId: "27", isAiGenerated: true } };
else if (service === "instagram") args.metadata = { instagram: { type: "reel", shouldShareToFeed: true, isAiGenerated: true } };
else if (service === "facebook") args.metadata = { facebook: { type: "reel" } };

console.log(JSON.stringify({ ...args, text: args.text.slice(0, 160) + "…" }, null, 1));
if (!LIVE) { console.log("UJI COBA: tidak ada yang dikirim. Tambahkan --live (atau live=true di workflow) untuk mengirim."); process.exit(0); }
const res = await tool("create_post", args);
console.log(`terkirim: id=${res.id || "?"} status=${res.status || "?"} dueAt=${res.dueAt || "-"}`);
