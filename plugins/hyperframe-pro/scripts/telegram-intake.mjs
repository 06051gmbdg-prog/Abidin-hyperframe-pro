#!/usr/bin/env node
// Terima link afiliasi Shopee dari bot Telegram -> queue/products.json (+ foto produk di queue/product-images/).
//   node telegram-intake.mjs whoami            # cetak chat id pengirim terbaru (untuk secret TELEGRAM_CHAT_ID)
//   node telegram-intake.mjs pull              # baca pesan baru, simpan produk, balas konfirmasi
//   node telegram-intake.mjs parse "<teks>"    # uji parser tanpa jaringan
// Env: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID (hanya pesan dari chat id ini yang diterima)
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const QUEUE = path.join(ROOT, "queue");
const PRODUCTS = path.join(QUEUE, "products.json");
const STATE = path.join(QUEUE, "telegram-state.json");
const IMG_DIR = path.join(QUEUE, "product-images");
const readJson = (p, d) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : d);
const writeJson = (p, v) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(v, null, 2) + "\n"); };
const LINK = /https:\/\/(?:s\.shopee\.co\.id|shope\.ee)\/[A-Za-z0-9_-]+/;

// Format bagikan Shopee: "Cek <NAMA> dengan harga Rp123.456. Dapatkan di Shopee sekarang! <link>"
// Nama diambil; harga sengaja dibuang (harga tidak ditampilkan di video).
export function parse(text) {
  const link = (text.match(LINK) || [])[0];
  if (!link) return null;
  let name = null;
  const m = text.match(/^\s*Cek\s+([\s\S]+?)\s+dengan\s+harga\s+Rp/i);
  if (m) name = m[1].replace(/\s+/g, " ").trim();
  else {
    const first = text.replace(LINK, "").replace(/Rp\s?[\d.,]+/g, "").replace(/Dapatkan di Shopee sekarang!?/i, "").trim();
    if (first) name = first.split("\n")[0].trim().slice(0, 200);
  }
  return { name: name || null, link };
}

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const API = (m) => `https://api.telegram.org/bot${TOKEN}/${m}`;
async function tg(method, body) {
  const r = await fetch(API(method), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body || {}) });
  const j = await r.json();
  if (!j.ok) throw new Error(`telegram ${method}: ${j.description}`);
  return j.result;
}

const cmd = process.argv[2];
if (cmd === "parse") { console.log(JSON.stringify(parse(process.argv.slice(3).join(" ")), null, 2)); process.exit(0); }
if (!TOKEN) { console.error("TELEGRAM_BOT_TOKEN belum diisi (Settings > Secrets and variables > Actions)"); process.exit(1); }

if (cmd === "whoami") {
  const ups = await tg("getUpdates", { timeout: 0, allowed_updates: ["message"] });
  const seen = new Map();
  for (const u of ups) if (u.message) seen.set(u.message.chat.id, `${u.message.chat.type} ${u.message.from?.first_name || ""} @${u.message.from?.username || "-"}`);
  if (!seen.size) console.log("Belum ada pesan. Kirim 'halo' ke bot Anda lalu jalankan lagi.");
  for (const [id, who] of seen) console.log(`CHAT_ID ${id}  (${who})`);
  process.exit(0);
}

if (cmd === "pull") {
  const ALLOWED = process.env.TELEGRAM_CHAT_ID;
  if (!ALLOWED) { console.error("TELEGRAM_CHAT_ID belum diisi. Jalankan 'whoami' dulu."); process.exit(1); }
  const state = readJson(STATE, { offset: 0 });
  const data = readJson(PRODUCTS, { items: [] });
  data.items ||= [];
  const ups = await tg("getUpdates", { offset: state.offset, timeout: 0, allowed_updates: ["message"] });
  let added = 0;
  for (const u of ups) {
    state.offset = u.update_id + 1;
    const msg = u.message;
    if (!msg || String(msg.chat.id) !== String(ALLOWED)) continue; // abaikan pengirim lain
    const text = msg.text || msg.caption || "";
    const p = parse(text);
    if (!p) { if (text) await tg("sendMessage", { chat_id: msg.chat.id, text: "Tidak ada link Shopee (s.shopee.co.id) di pesan ini, jadi tidak disimpan." }); continue; }
    if (data.items.some((i) => i.link === p.link)) { await tg("sendMessage", { chat_id: msg.chat.id, text: "Link ini sudah ada di katalog." }); continue; }
    const item = { name: p.name, link: p.link, added: new Date().toISOString().slice(0, 10) };
    if (msg.photo?.length) {
      const best = msg.photo[msg.photo.length - 1];
      const f = await tg("getFile", { file_id: best.file_id });
      const buf = Buffer.from(await (await fetch(`https://api.telegram.org/file/bot${TOKEN}/${f.file_path}`)).arrayBuffer());
      const fn = `${p.link.split("/").pop()}.jpg`;
      fs.mkdirSync(IMG_DIR, { recursive: true });
      fs.writeFileSync(path.join(IMG_DIR, fn), buf);
      item.image = `queue/product-images/${fn}`;
    }
    data.items.push(item); added++;
    await tg("sendMessage", { chat_id: msg.chat.id, text: `Tersimpan: ${item.name || "(tanpa nama)"}${item.image ? " + foto" : " (tanpa foto)"}. Total katalog: ${data.items.length}.` });
  }
  writeJson(STATE, state);
  if (added) writeJson(PRODUCTS, data);
  console.log(`pesan diproses: ${ups.length}, produk baru: ${added}, total: ${data.items.length}`);
}
