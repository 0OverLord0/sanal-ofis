#!/usr/bin/env node
// Claude Code durum çubuğu. Ekrana model ve limit yazar; limit bilgisini
// ofis/veri/limit.json dosyasına kaydeder (şef ve ofis ekranı buradan okur).
"use strict";

const fs = require("fs");
const path = require("path");

let veri = {};
try { veri = JSON.parse(fs.readFileSync(0, "utf-8") || "{}"); } catch {}

try {
  const c = require(path.join(__dirname, "cekirdek.js"));
  if (veri.rate_limits) {
    fs.mkdirSync(c.YOL.veri, { recursive: true });
    const gecici = c.YOL.limit + ".tmp";
    fs.writeFileSync(gecici, JSON.stringify({ rate_limits: veri.rate_limits, model: veri.model && veri.model.id }));
    fs.renameSync(gecici, c.YOL.limit);
  }
} catch {}

const parca = [];
const model = veri.model && (veri.model.display_name || veri.model.id);
if (model) parca.push(model);
const rl = veri.rate_limits || {};
if (rl.five_hour && typeof rl.five_hour.used_percentage === "number") parca.push("5s %" + Math.round(rl.five_hour.used_percentage));
if (rl.seven_day && typeof rl.seven_day.used_percentage === "number") parca.push("hafta %" + Math.round(rl.seven_day.used_percentage));
parca.push("ofis: http://127.0.0.1:4848");
process.stdout.write(parca.join(" · "));
