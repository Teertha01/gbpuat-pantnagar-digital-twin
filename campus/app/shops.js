/* Shops on campus: the menu, an order with its total and number, a call. The app sends nothing to the shop: the student calls first and then passes the order on.
   What a shop asks about later (orders, calls, what students say they bought)
   is counted in the database (supabase/migrations/20261226_shops.sql). Students' names are never shown to a shop. */
(() => {
  "use strict";
  const A = (window.CampusApp = window.CampusApp || {}), C = A.cloud;
  A.SHOP = { food: ["Food", "bowl", "o"], stationery: ["Stationery", "study", "b"], grocery: ["Grocery", "market", "g"], print: ["Print and photocopy", "dues", "k"], repair: ["Repair", "service", "t"], medical: ["Medical", "help", "r"], clothes: ["Clothes", "product", "p"], other: ["Other", "more", "c"] };
  A.PLACES = ["Chhoti Market", "Badi Market"];
  A.money = (n) => "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  // A menu as people write it, one thing on each line with its price at the end; a line that ends with ":" starts a part.
  // "Samosa 10", "Tea - Rs. 10/-", "Maggi 30/50" (half and full), "Chart paper" (price asked at the shop).
  A.readMenu = (text) => {
    const out = [], seen = new Set(); let g = "";
    const add = (n, p) => { n = A.text(n.replace(/[\s.:=\-–—|]+$/, "").replace(/^[\s.•*\-–—]+/, ""), 60); const k = g + "|" + n.toLowerCase(); if (!n || seen.has(k) || out.length >= 400) return; seen.add(k); out.push({ g, n, p }); };
    for (const raw of String(text || "").split(/\r?\n/)) {
      const line = raw.replace(/\s+/g, " ").trim(); if (!line) continue;
      if (/^[^\d₹]+:$/.test(line)) { g = A.text(line.slice(0, -1), 30); continue; }
      const m = /^(.*?[^\d\s₹.,].*?)[\s.:=\-–—|]+(?:₹|rs\.?|inr)?\s*(\d{1,5}(?:\.\d{1,2})?)(?:\s*\/\s*(\d{1,5}))?\s*(?:\/-|\/|₹|rs\.?|rupees)?-?$/i.exec(line);
      if (!m) add(line, null); else if (m[3]) { add(m[1] + ", half", +m[2]); add(m[1] + ", full", +m[3]); } else add(m[1], +m[2]);
    }
    return out;
  };
  A.writeMenu = (l) => { let g = ""; return (l || []).map((x) => { const h = x.g && x.g !== g ? x.g + ":\n" : ""; g = x.g; return h + x.n + (x.p == null ? "" : " " + x.p); }).join("\n"); };
  A.listSum = (menu, picked) => { let n = 0, sum = 0, open = false; const l = []; for (const x of menu) { const q = picked[x.n]; if (!(q > 0)) continue; n += q; if (x.p == null) open = true; else sum += q * x.p; l.push({ n: x.n, q, p: x.p }); } return { l, n, sum, open }; };
  A.findShops = (list, kind, q) => { const w = String(q || "").toLowerCase().split(/\s+/).filter(Boolean); return list.filter((s) => !kind || s.kind === kind).map((s) => { const head = `${s.name} ${s.place} ${(A.SHOP[s.kind] || [""])[0]} ${s.note}`.toLowerCase(), hits = w.length ? s.menu.filter((x) => w.every((v) => `${x.n} ${x.g}`.toLowerCase().includes(v))) : []; return !w.length || hits.length || w.every((v) => head.includes(v)) ? { s, hits } : null; }).filter(Boolean); };
  // A long food menu, put in order: similar things together under the same names in every shop, sizes of one thing on one row.
  // The first line that fits decides. [key, name, test of the thing's name, test of the shop's own heading]
  A.DISHES = [["extra", "Extras", /^extra |topping/i], ["rice", "Rice, biryani, thali", /rice|chawal|biryani|thali/i], ["snack", "Snacks and starters", /bread roll|pakora|pakoda|samos|potato|fries|chaap|kabab|triangle|manchurian|bun tikki/i, /starter/i], ["burger", "Burgers and sandwiches", /burger|sandwich|toast|pav bhaji|^bun (makkhan|cream)/i], ["roll", "Rolls", /\broll$/i], ["noodles", "Noodles and thuppa", /noodle|chowmein|thupp?a/i], ["momo", "Momo", /momo/i], ["maggi", "Maggi and pasta", /maggi|pasta/i], ["soup", "Soup", /soup/i], ["egg", "Omelettes and eggs", /omelette|(full|half) fry|^egg bhuj/i], ["roti", "Roti and paratha", /paratha|roti|naan/i], ["cold", "Shakes and cold drinks", /shake|mojito|lassi|shikanji|jal jeera|cold coffee|juice/i], ["tea", "Tea and coffee", /\btea\b|chai|coffee/i], ["chicken", "Chicken and mutton", /chicken|mutton/i], ["paneer", "Paneer", /paneer/i], ["dal", "Dal, sabzi, raita", /dal\b|daal|aloo|curry|masala|raita|mix veg|soya|chana|rajma/i, /sab[jz]i|da+l|curry/i]];
  A.DISHORDER = ["snack", "momo", "noodles", "roll", "maggi", "burger", "rice", "paneer", "chicken", "dal", "roti", "egg", "soup", "tea", "cold", "extra"];
  A.dishKind = (x) => { const w = x.n.replace(/, (quarter|half|full)$/i, ""), d = A.DISHES.find(([, , n, g]) => (g && g.test(x.g)) || n.test(w)); return d ? d[0] : ""; };
  A.dishName = (k) => (A.DISHES.find((d) => d[0] === k) || ["", k])[1];
  // "n" meat, "e" egg, "v" surely without both; "" when the name does not say it: such a thing is never called veg.
  A.dishSign = (x, kind = A.dishKind(x)) => { const n = x.n; return /non.?veg|chicken|mutton|fish|keema/i.test(n) ? "n" : /\begg|omelette|(full|half) fry/i.test(n) ? "e" : /veg|paneer|mushroom|aloo|potato|corn|chaap|soya|samos|pakoda|pakora|gobhi|mooli|pyaaz|fries|hara bhara|maggi|makkhan$/i.test(n) || /^veg\b/i.test(x.g) || ["tea", "cold", "dal", "roti", "paneer"].includes(kind) || (kind === "rice" && /plain|jeera|rajma|chole|da+l|matar/i.test(n)) || (kind === "soup" && /tomato/i.test(n)) ? "v" : ""; };
  const SIZE = /^(.*?)(?:, (quarter|half|full|\d+ ?(?:gm|kg|g|ml))| \((\d+ egg)\))$/i, cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  A.menuOf = (s) => {
    const food = s.kind === "food", m = new Map();
    s.menu.forEach((x, i) => {
      const k = food ? A.dishKind(x) || x.g || "More" : x.g || "", z = food && SIZE.exec(x.n), n = z ? z[1] : x.n, one = { i, size: z ? cap(z[2] || z[3]) : "", p: x.p }; if (!m.has(k)) m.set(k, new Map()); const g = m.get(k), old = g.get(n.toLowerCase());
      if (old && z) old.sizes.push(one); else g.set(old ? n.toLowerCase() + i : n.toLowerCase(), { n, sign: food ? A.dishSign({ ...x, n }, k) : "", sizes: [one] });
    });
    const at = (k) => { const i = A.DISHORDER.indexOf(k); return i < 0 ? 50 : i; }, low = (d) => Math.min(...d.sizes.map((z) => (z.p == null ? 1e6 : z.p))), rank = { v: 0, "": 1, e: 2, n: 3 };
    const l = [...m].map(([k, g]) => { const items = [...g.values()]; for (const d of items) if (d.sizes.length === 1 && d.sizes[0].size && /egg$/i.test(d.sizes[0].size)) { d.n += ` (${d.sizes[0].size})`; d.sizes[0].size = ""; } if (food) items.sort((a, b) => rank[a.sign] - rank[b.sign] || low(a) - low(b)); const from = Math.min(...items.map(low)); return { k, name: food ? A.dishName(k) : k, items, from: from < 1e6 ? from : null }; });
    return food ? l.sort((a, b) => at(a.k) - at(b.k)) : l;
  };
  // The same thing is written in many ways: "Kadhai Paneer", "Kadai Paneer"; "Curry Chicken", "Chicken Curry".
  const SAME = [[/kadhai/g, "kadai"], [/haandi/g, "handi"], [/kaali/g, "kali"], [/daal/g, "dal"], [/bhujiya/g, "bhujia"], [/samose/g, "samosa"], [/\bchai\b/g, "tea"], [/^plain (?=maggi$)/, ""], [/^hot (?=coffee$)/, ""]];
  A.sameDish = (n) => SAME.reduce((t, [a, b]) => t.replace(a, b), n.toLowerCase().replace(/[^a-z0-9 ]/g, "")).split(/\s+/).filter(Boolean).sort().join(" ");
  // One kind of food in all shops: first what more than one shop makes, side by side, then the rest shop by shop.
  A.dishAcross = (shops, k, sign = "") => {
    const by = new Map(), rest = [];
    for (const s of shops) { const g = s.kind === "food" && A.menuOf(s).find((x) => x.k === k); if (g) for (const d of g.items) if (!sign || d.sign === sign) { const c = A.sameDish(d.n); if (!by.has(c)) by.set(c, []); by.get(c).push({ s, d }); } }
    const both = []; for (const l of by.values()) { if (new Set(l.map((x) => x.s.id)).size > 1) both.push(l); else for (const x of l) { let r = rest.find((q) => q.s === x.s); if (!r) rest.push((r = { s: x.s, items: [] })); r.items.push(x.d); } }
    return { both: both.sort((a, b) => b.length - a.length), rest };
  };
  A.sizeText = (d) => d.sizes.map((z) => (z.p == null ? "ask" : A.money(z.p))).join(" / ");
  A.orderNo = (id) => "PC-" + String(id).replace(/[^0-9a-f]/gi, "").slice(0, 5).toUpperCase();
  A.orderText = (o, who) => [`Order ${A.orderNo(o.id)} for ${o.name}`, ...o.l.map((x) => `${x.q} x ${x.n}${x.p == null ? "" : " = " + A.money(x.q * x.p)}`), o.sum ? `Total: about ${A.money(o.sum)}${o.open ? " and more" : ""}` : "", who ? "Name: " + who : "", "Made on Pantnagar Campus"].filter(Boolean).join("\n");
  // What a shop is told: only counts, and money only when students said that they bought.
  A.shopWords = (s, r, wanted, from, to) => [`${s.name} on Pantnagar Campus`, `${from} to ${to}`, "", `${r.orders} orders made and ${r.calls} calls, from ${r.callers} students`, `${r.seen} students opened your page`, +r.listed ? `The orders were worth about ${A.money(r.listed)} on your prices` : "", r.buys ? `${r.buys} of them told us they bought, for ${A.money(r.spent)}` : "", wanted.length ? "Most asked for: " + wanted.slice(0, 5).map((w) => w.name).join(", ") : "", "", "Orders are made in the app; the student then calls you. Each one has a number that starts with PC."].filter((x, i, l) => x || (i && l[i - 1])).join("\n");
  // The poster that introduces the markets on the home screen. `until`: the last moment it is shown.
  A.MARKET_AD = { until: "2027-01-03T23:59:59+05:30" };
  A.shortShop = (n) => String(n).replace(/ (restaurant|and fast food|by) ?.*$/i, "");
  // Each shop is shown by the food it makes most kinds of, no two alike, with that food's lowest price on its own menu today.
  const STAR = { noodles: ["Noodles", /noodle|chowmein/i], momo: ["Momo", /momo/i], paratha: ["Paratha", /paratha/i], biryani: ["Biryani", /biryani/i], burger: ["Burgers", /burger/i, /burger|sandwich|fries/i] }, sort = (k) => STAR[k][2] || STAR[k][1];
  A.stallFoods = (shops) => {
    const all = [], out = {}, used = new Set();
    for (const s of shops) for (const k in STAR) { const n = s.menu.filter((x) => sort(k).test(x.n)).length; if (n) all.push([n / s.menu.length, s.id, k]); }
    const want = new Map(shops.map((s) => [s.id, all.filter((x) => x[1] === s.id).sort((a, b) => b[0] - a[0])]));
    // The shop with the fewest kinds to choose from chooses first, so that nobody is left without one.
    for (const [id, l] of [...want].sort((a, b) => a[1].length - b[1].length)) { const x = l.find(([, , k]) => !used.has(k)); if (x) { out[id] = x[2]; used.add(x[2]); } }
    return out;
  };
  A.starLine = (s, k) => { if (!STAR[k]) return ""; const p = s.menu.filter((x) => STAR[k][1].test(x.n) && x.p > 0).map((x) => x.p); return STAR[k][0] + (p.length ? ` from ${A.money(Math.min(...p))}` : ""); };
  const lg = (id, a, b, v = 1) => `<linearGradient id="mf-${id}" x1="0" y1="0" x2="${v ? 0 : 1}" y2="${v ? 1 : 0}"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`, rg = (id, a, b, c) => `<radialGradient id="mf-${id}" cx=".38" cy=".25" r=".85"><stop stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`;
  const leaf = (x, y, r, k = 1) => `<path transform="translate(${x} ${y}) rotate(${r}) scale(${k})" d="M0 0c4-9 14-11 21-6-4 9-13 12-21 6z" fill="#3f9b3a"/><path transform="translate(${x} ${y}) rotate(${r}) scale(${k})" d="M1 0c7-1 12-3 17-5" stroke="#1f6a2a" stroke-width="1.4" fill="none"/>`;
  const FOOD = {
    burger: () => `<defs>${rg("bun", "#ffd58c", "#eb9a3c", "#b95a16")}${lg("bot", "#f0a748", "#b95a16")}${lg("pat", "#7a3a1c", "#3f1a0b")}${lg("box", "#ff4b3a", "#c21a1a")}${lg("fry", "#ffe07a", "#f0a51e")}${lg("moj", "#d9f7c8", "#53b86a")}</defs>
      <g transform="translate(150 6) rotate(7)"><path d="M0 26h44l-6 84a6 6 0 0 1-6 5H12a6 6 0 0 1-6-5z" fill="#fff" opacity=".35"/><path d="M2 40h40l-5 68a5 5 0 0 1-5 4H12a5 5 0 0 1-5-4z" fill="url(#mf-moj)"/><path d="M26 44L36-4" stroke="#ff4b3a" stroke-width="5" stroke-linecap="round"/><rect x="9" y="48" width="14" height="13" rx="3" fill="#fff" opacity=".6" transform="rotate(-14 16 54)"/><rect x="20" y="66" width="14" height="13" rx="3" fill="#fff" opacity=".5" transform="rotate(16 27 72)"/><circle cx="6" cy="30" r="15" fill="#c9ea6a" stroke="#5da02c" stroke-width="3.5"/><path d="M6 18v24M-6 30h24M-2 22l16 16M14 22L-2 38" stroke="#f3ffd0" stroke-width="1.8"/><path d="M8 46l4 54" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".7"/>${leaf(22, 42, -40, 0.9)}</g>
      <g transform="translate(4 8) rotate(-6)">${[[4, 14, -9], [14, 2, -4], [25, 8, 2], [35, -4, 4], [45, 7, 8], [54, 0, 12], [20, 16, -2], [40, 16, 5]].map(([x, y, r]) => `<rect x="${x}" y="${y}" width="9" height="62" rx="2" fill="url(#mf-fry)" stroke="#d98a12" stroke-width=".8" transform="rotate(${r} ${x} 70)"/>`).join("")}<path d="M-2 50q33 20 68 0l-7 64a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z" fill="url(#mf-box)"/><path d="M14 59l3 58M32 62v56M50 59l-3 58" stroke="#fff" stroke-width="6" opacity=".9"/></g>
      <g transform="translate(46 26)"><ellipse cx="59" cy="99" rx="58" ry="8" fill="#000" opacity=".2"/><path d="M8 78h102c1 15-8 22-22 22H30C16 100 7 93 8 78z" fill="url(#mf-bot)"/><path d="M4 66h110q6 8-1 14-55 7-108 0-7-6-1-14z" fill="url(#mf-pat)"/><path d="M3 62h112l-20 6-9 17-14-17-22 2-10 10-9-12z" fill="#ffc22e"/><path d="M3 62h112l-20 6h-68z" fill="#ffd968"/><path d="M8 54h102q5 5 0 10H8q-5-5 0-10z" fill="#e8402c"/><path d="M0 52q7-9 14-2t14 0 14 0 14 0 14 0 14 0 14 0 16 1q5 8-4 9-7-6-14 0t-14 0-14 0-14 0-14 0-14 0-14 1q-8-2-2-9z" fill="#6cc04a"/><path d="M6 47C6 14 30 0 59 0s53 14 53 47q0 5-6 5H12q-6 0-6-5z" fill="url(#mf-bun)"/><path d="M20 28c6-13 18-19 32-20" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" opacity=".5"/>${[[42, 20, 20], [60, 12, -10], [78, 20, 30], [54, 30, -24], [72, 34, 10], [92, 33, 40], [34, 36, -30]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="4.2" ry="2.5" fill="#fff3d1" transform="rotate(${r} ${x} ${y})"/>`).join("")}</g>`,
    biryani: () => `<defs>${rg("pot", "#ffb27a", "#c75c26", "#6d260c")}${lg("rim", "#ffcf9e", "#a8481a")}${rg("leg", "#f0913c", "#b4501a", "#6b2509")}${lg("ric", "#ffe39a", "#f2a92c")}</defs><ellipse cx="88" cy="138" rx="66" ry="8" fill="#000" opacity=".22"/><path d="M60 24c-8-9 8-13 0-24M92 18c-8-9 8-13 0-24M120 26c-7-8 7-11 0-20" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".45"/><path d="M22 72c4-28 34-44 66-44s62 16 66 44z" fill="url(#mf-ric)"/>${Array.from({ length: 52 }, (_, i) => { const a = (i * 137.5 * Math.PI) / 180, r = Math.sqrt((i + 1) / 52), x = 88 + Math.cos(a) * r * 58, y = 58 - Math.abs(Math.sin(a)) * r * 25; return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="6" ry="1.9" transform="rotate(${(i * 47) % 180} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${["#fffdf2", "#ffe9ae", "#ff9d2e", "#fff6d8"][i % 4]}"/>`; }).join("")}<g transform="translate(62 28) rotate(-34)"><path d="M46 30l28 13" stroke="#fff3dc" stroke-width="8" stroke-linecap="round"/><circle cx="76" cy="40" r="5.5" fill="#fff3dc"/><circle cx="74" cy="48" r="5.5" fill="#fff3dc"/><path d="M4 22C2 6 20-4 36 4c14 7 22 20 18 29-5 9-18 11-30 8C12 38 5 33 4 22z" fill="url(#mf-leg)"/><path d="M13 16c4-8 12-10 20-7" stroke="#ffd9a0" stroke-width="4" stroke-linecap="round" fill="none" opacity=".8"/></g>${leaf(40, 50, -20, 1.1)}${leaf(56, 40, 30, 1)}<path d="M16 72h144c4 36-18 66-50 66H66c-32 0-54-30-50-66z" fill="url(#mf-pot)"/><rect x="8" y="64" width="160" height="13" rx="6.5" fill="url(#mf-rim)"/><path d="M32 88c2 18 10 31 21 38" stroke="#ffe2c2" stroke-width="7" stroke-linecap="round" fill="none" opacity=".6"/><path d="M12 80c-14 2-14 24 4 24M164 80c14 2 14 24-4 24" stroke="#8a3a14" stroke-width="7" fill="none" stroke-linecap="round"/>`,
    noodles: () => `<defs>${rg("bowl", "#fffdf6", "#e9e2d2", "#a89f8c")}${lg("noo", "#ffd873", "#ea9a25")}</defs><ellipse cx="88" cy="138" rx="58" ry="8" fill="#000" opacity=".22"/><path d="M20 70c4-24 32-36 68-36s64 12 68 36c-14 14-122 14-136 0z" fill="#c9701a"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => `<path d="M${24 + i * 11} ${70 - (i % 3) * 4}c${6 + (i % 4) * 5}-${30 - (i % 3) * 5} ${30 - i * 3}-${26 + (i % 2) * 8} ${20 - i} 2" stroke="url(#mf-noo)" stroke-width="6.5" fill="none" stroke-linecap="round"/><path d="M${26 + i * 11} ${66 - (i % 3) * 4}c${6 + (i % 4) * 5}-${28 - (i % 3) * 5} ${28 - i * 3}-${24 + (i % 2) * 8} ${18 - i} 0" stroke="#fff0b8" stroke-width="1.6" fill="none" opacity=".8"/>`).join("")}${[96, 104, 112, 120].map((x, i) => `<path d="M${x} 60C${x - 8} 40 ${x + 10} 30 ${x + 2 - i} 6" stroke="url(#mf-noo)" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M${x - 1} 58C${x - 9} 40 ${x + 9} 30 ${x + 1 - i} 8" stroke="#fff0b8" stroke-width="1.4" fill="none" opacity=".8"/>`).join("")}<path d="M74 14L176-6M78 22L178 8" stroke="#8c3b17" stroke-width="6" stroke-linecap="round"/><path d="M76 12.500L174-7M80 20.500L176 7" stroke="#e08a4a" stroke-width="1.8" stroke-linecap="round"/><path d="M44 56l22-9M62 66l18-14M128 64l16-10" stroke="#e8302a" stroke-width="6" stroke-linecap="round"/><path d="M36 64l14-3M84 60l8 9M142 66l-13 1M74 45l12-3" stroke="#4fae3f" stroke-width="6" stroke-linecap="round"/><path d="M12 66c0 46 28 72 76 72s76-26 76-72c-30 13-122 13-152 0z" fill="url(#mf-bowl)"/><path d="M15 84c36 14 110 14 146 0l-3 12c-36 13-104 13-140 0z" fill="#e8302a"/><path d="M30 104c5 12 12 19 22 24" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none"/>`,
    momo: () => { const one = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-27 14c-3-22 10-34 27-36 17 2 30 14 27 36-8 10-46 10-54 0z" fill="url(#mf-mo)"/><path d="M0-21c-5 9-14 16-22 25M0-21c-3 10-6 18-10 29M0-21c0 12 0 20 1 31M0-21c4 10 8 18 12 28M0-21c6 9 14 15 21 24" stroke="#c9a77a" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M-6-21q6-8 12 0q-6 5-12 0z" fill="#fff7e6" stroke="#c9a77a" stroke-width="1.500"/><path d="M-19 4c1-8 5-13 10-17" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/></g>`; return `<defs>${rg("mo", "#fffefa", "#f7e6c9", "#cfa877")}${lg("bam", "#f2c373", "#b06f22")}${rg("chu", "#ff7a4a", "#e02a14", "#8f0f08")}</defs><ellipse cx="84" cy="138" rx="80" ry="8" fill="#000" opacity=".22"/><path d="M58 20c-8-9 8-12 0-22M92 14c-8-9 8-12 0-22" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".45"/><ellipse cx="82" cy="78" rx="76" ry="22" fill="#8a5216"/><ellipse cx="82" cy="78" rx="68" ry="17" fill="#e6b768"/>${one(56, 56, 0.95)}${one(108, 56, 0.95)}${one(82, 44, 0.9)}${one(36, 72)}${one(128, 72)}${one(82, 74, 1.15)}<path d="M6 78c0 13 34 24 76 24s76-11 76-24v36c0 14-34 25-76 25S6 128 6 114z" fill="url(#mf-bam)"/><path d="M6 92c0 13 34 24 76 24s76-11 76-24" stroke="#8a5216" stroke-width="3.500" fill="none"/>${[20, 44, 70, 96, 122, 146].map((x) => `<path d="M${x} ${x < 30 || x > 140 ? 96 : 104}v30" stroke="#8a5216" stroke-width="1.600" opacity=".5"/>`).join("")}<g transform="translate(142 118)"><ellipse cx="0" cy="8" rx="30" ry="15" fill="#fff"/><ellipse cx="0" cy="2" rx="30" ry="12" fill="#f4efe4"/><ellipse cx="0" cy="2" rx="25" ry="9" fill="url(#mf-chu)"/><path d="M-14 0q8-5 17-4" stroke="#ffd2b8" stroke-width="2.500" stroke-linecap="round" fill="none"/></g>`; },
    paratha: () => `<defs>${rg("pa", "#ffdf9a", "#e9a546", "#b56a1c")}${lg("st", "#ffffff", "#9aa6b0")}${lg("da", "#ffffff", "#e8e4da")}${rg("ac", "#ffb03a", "#d3541a", "#8a2a0a")}</defs><ellipse cx="88" cy="136" rx="86" ry="9" fill="#000" opacity=".22"/><ellipse cx="88" cy="108" rx="88" ry="30" fill="url(#mf-st)"/><ellipse cx="88" cy="103" rx="78" ry="24" fill="#dfe6ea"/>${[104, 94, 84, 74].map((y, i) => `<ellipse cx="${74 + (i % 2) * 5}" cy="${y + 6}" rx="60" ry="21" fill="#a45c17"/><ellipse cx="${74 + (i % 2) * 5}" cy="${y}" rx="60" ry="21" fill="url(#mf-pa)"/>`).join("")}${[[48, 70, 10, 4], [72, 62, 12, 4], [104, 68, 11, 4], [60, 82, 13, 4], [92, 84, 14, 4], [116, 78, 8, 3], [36, 78, 7, 3], [82, 90, 8, 2.5]].map(([x, y, a, b]) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="#8c4310" opacity=".62"/>`).join("")}<path d="M58 72q16-12 38 0 12 6 4 12-16 8-36 2-16-6-6-14z" fill="#ffe873" opacity=".9"/><path d="M66 62l16-7 17 6v11l-16 8-17-7z" fill="#ffd93d"/><path d="M66 62l16-7 17 6-16 8z" fill="#fff4a8"/><path d="M83 69v11l16-8V61z" fill="#efb91f"/><g transform="translate(146 92)"><path d="M-30 0h60c0 20-12 30-30 30S-30 20-30 0z" fill="url(#mf-st)"/><ellipse rx="30" ry="10" fill="#c3ccd3"/><ellipse rx="26" ry="8" fill="url(#mf-da)"/><circle cx="-6" cy="-1" r="1.800" fill="#c0392b"/><circle cx="6" cy="2" r="1.600" fill="#c0392b"/>${leaf(-2, 0, -15, 0.7)}</g><g transform="translate(146 122)"><ellipse rx="15" ry="7" fill="url(#mf-ac)"/><path d="M-8-2q6-4 12-2" stroke="#ffe0a0" stroke-width="2" fill="none" stroke-linecap="round"/></g><path d="M70 40c-8-9 8-12 0-22M100 36c-8-9 8-12 0-22" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".45"/>`,
  };
  A.foodArt = (k) => (FOOD[k] ? `<svg viewBox="${k === "burger" ? "-4 -8 212 142" : "-2 -12 184 160"}" aria-hidden="true">${FOOD[k]()}</svg>` : "");
  // One tile for each shop, all of them, the newest first; an odd one out gets a wide tile. Names come escaped.
  A.marketTiles = (stalls) => `<div class="mad-shops">${stalls.map((s, i) => `<a class="mad-shop k-${s.food || "none"}${!i && stalls.length % 2 ? " wide" : ""}" style="--i:${i}" href="#shop/${s.id}"><b>${s.name}</b>${s.line ? `<span>${s.line}</span>` : ""}${A.foodArt(s.food)}</a>`).join("")}</div>`;
  // --- Opening hours ---
  // What the shop told us, as the team wrote it: "8 am to 9 pm, closed on Tuesday" -> { ranges: [[480, 1260]], closed: [2] }, minutes of the day
  // and 0 for Sunday. An end after midnight is more than 1440. Anything that is not understood completely gives null, and then the app
  // says nothing about open or closed: a wrong "Open now" sends somebody on a walk for nothing.
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], DAY = "(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*", dayNo = (w) => DAYS.findIndex((d) => d.toLowerCase().startsWith(w.slice(0, 3))), realDay = (w) => /^(sun|mon|tues?|wed(nes)?|thu(rs?)?|fri|sat(ur)?)(day)?s?$/.test(w);
  A.readHours = (text) => {
    let t = ` ${String(text || "").toLowerCase()} `.replace(/[–—]/g, "-").replace(/\b([ap])\.\s?m\b\.?/g, "$1m").replace(/\b(12 )?noon\b/g, "12 pm").replace(/\b(12 )?midnight\b/g, "12 am"), bad = false; const closed = new Set(), ranges = [];
    const days = (s) => (s.match(new RegExp(DAY, "g")) || []).map((w) => { if (!realDay(w)) bad = true; return dayNo(w); }), list = `${DAY}(?:\\s*(?:,|and|&)\\s*${DAY})*`, take = (re, f) => { t = t.replace(re, (...m) => { f(m); return " "; }); };
    take(new RegExp(`\\b(?:closed|off|holiday)\\s*(?:on\\s+|every\\s+|:\\s*)*(${list})`, "g"), (m) => days(m[1]).forEach((d) => closed.add(d)));
    take(new RegExp(`\\b(${list})\\s*(?:is\\s+|:\\s*)?(?:closed|off|holiday)\\b`, "g"), (m) => days(m[1]).forEach((d) => closed.add(d)));
    take(new RegExp(`\\b(${DAY})\\s*(?:to|-)\\s*(${DAY})\\b`, "g"), (m) => { const [a, b] = days(m[1] + " " + m[2]), open = new Set(); for (let d = a; ; d = (d + 1) % 7) { open.add(d); if (d === b) break; } for (let d = 0; d < 7; d++) if (!open.has(d)) closed.add(d); });
    take(/\b(?:24\s*(?:hours|hrs|x\s*7|\/\s*7)|day and night)\b/g, () => ranges.push([0, 1440]));
    take(/\b(?:7 days(?: a week)?|every ?day|daily|all days)\b/g, () => {});
    take(/\b(\d{1,2})(?:[:.](\d\d))?\s*(am|pm)?\s*(?:to|-|till|until)\s*(\d{1,2})(?:[:.](\d\d))?\s*(am|pm)?(?![\w:.]*\d)/g, ([, h1, m1, p1, h2, m2, p2]) => {
      const at = (h, m, p) => { h = +h; m = +(m || 0); if (m > 59) bad = true; if (p) { if (h < 1 || h > 12) bad = true; return (h % 12 + (p === "pm" ? 12 : 0)) * 60 + m; } if (h > 24) bad = true; return h * 60 + m; };
      if (!p1 !== !p2 || (!p1 && !(m1 && m2 && +h2 > 12))) { bad = true; return; }   // "10 to 8": nobody can be sure
      const a = at(h1, m1, p1); let b = at(h2, m2, p2); if (b <= a) b += 1440; if (b - a > 1440) bad = true; ranges.push([a, b]);
    });
    if (bad || !ranges.length || closed.size > 6 || t.replace(/\b(?:open|opens|from|and|on|timings?|time|hours|also)\b/g, " ").replace(/[\s,.;:&()+-]/g, "")) return null;
    return { ranges: ranges.sort((x, y) => x[0] - y[0]), closed: [...closed].sort() };
  };
  const clock = (m) => { const h = Math.floor(m / 60) % 24, r = m % 60; return `${h % 12 || 12}${r ? ":" + String(r).padStart(2, "0") : ""} ${h < 12 ? "am" : "pm"}`; };
  // Open or not at this moment in India, whatever the phone's own clock zone is. null: we do not know.
  A.shopOpen = (text, now = Date.now()) => {
    const h = A.readHours(text); if (!h) return null;
    const ist = new Date(now + 198e5), d = ist.getUTCDay(), m = ist.getUTCHours() * 60 + ist.getUTCMinutes(), works = (k) => !h.closed.includes((k + 7) % 7);
    const end = Math.max(...h.ranges.flatMap(([a, b]) => [works(d) && a <= m && m < b ? b : 0, works(d - 1) && m < b - 1440 ? b - 1440 : 0]));
    if (end) return h.ranges.some(([a, b]) => b - a === 1440) ? { open: true, soon: false, say: "Open day and night" } : { open: true, soon: end - m <= 30, say: `${end - m <= 30 ? "Closes soon, at" : "Open until"} ${clock(end)}` };
    const later = works(d) && h.ranges.find(([a]) => a > m); if (later) return { open: false, soon: false, say: `Closed. Opens at ${clock(later[0])}` };
    for (let i = 1; i < 8; i++) if (works(d + i)) return { open: false, soon: false, say: `Closed. Opens ${i === 1 ? "tomorrow" : "on " + DAYS[(d + i) % 7]} at ${clock(h.ranges[0][0])}` };
    return null;
  };
  // Open shops first, then those whose hours we do not know, then the closed ones. Otherwise the order stays.
  A.openFirst = (shops, now = Date.now()) => { const rank = (s) => { const o = A.shopOpen(s.hours, now); return !o ? 1 : o.open ? 0 : 2; }; return shops.map((s, i) => [rank(s), i, s]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]); };
  if (typeof document === "undefined") return;

  const get = (k, d) => { try { return JSON.parse(localStorage.getItem("pantnagar-app:v1:" + k)) || d; } catch { return d; } }, put = (k, v) => { try { localStorage.setItem("pantnagar-app:v1:" + k, JSON.stringify(v)); } catch { /* kept until the app closes */ } };
  // Calls work without internet, so what could not be counted now is counted later.
  const flush = async () => { const l = get("shop-wait", []); if (!l.length) return; put("shop-wait", []); for (const x of l) try { await C.shopTap(x.id, x.shop, x.how, x.items); } catch (e) { if (e.offline) put("shop-wait", [...get("shop-wait", []), x].slice(-30)); } };
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
  const count = (shop, how, items = [], id = newId()) => { const x = { id, shop, how, items }; C.shopTap(x.id, shop, how, items).then(flush).catch((e) => { if (e.offline && how !== "open") put("shop-wait", [...get("shop-wait", []), x].slice(-30)); }); };

  A.shopScreens = ({ S, app, $, page, esc, ul, icon, toast, onForm, share, openMap }) => {
    const live = () => C.on && C.session && C.profile && C.profile.ready, here = () => location.hash, may = () => live() && C.profile.admin;
    const failed = (box, e, again) => { if (!box) return; box.innerHTML = `<p class="err" role="alert">${esc(e.status === 404 ? "Shops open soon." : C.say(e))}</p><button class="btn" data-again>Try again</button>`; box.querySelector("[data-again]").onclick = again; };
    const tone = (k) => A.SHOP[k] || A.SHOP.other, pic = (s) => (s.photo ? `<img class="want-pic" src="${esc(C.shopPic(s.photo))}" alt="" loading="lazy">` : `<span class="found t-${tone(s.kind)[2]}">${icon(tone(s.kind)[1])}</span>`);
    let all = get("shops", []), at0 = 0;
    const load = async (fresh) => { if (!fresh && all.length && Date.now() - at0 < 6e4) return all; try { all = await C.shops(); at0 = Date.now(); put("shops", all); } catch (e) { if (!all.length || !e.offline) throw e; } return all; };
    const telOf = (s) => "tel:" + (s.phone.length === 10 ? "+91" + s.phone : s.phone), called = (s) => { if (!s.live) return; count(s.id, "call"); if (!get("shop-ask", null)) put("shop-ask", { shop: s.id, name: s.name, sum: 0, at: Date.now() }); };
    const dayOf = (t) => new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

    const SIGN = { v: ["Veg", "Without meat and egg"], e: ["Egg", "With egg"], n: ["Non-veg", "With meat"] }, dot = (k) => (SIGN[k] ? `<i class="sign ${k}" role="img" aria-label="${SIGN[k][0]}"></i>` : ""), signs = (has) => { const l = ["v", "e", "n"].filter(has); return l.length > 1 ? `<div class="pills" role="group" aria-label="Show"><button type="button" data-sign="" aria-pressed="true">All</button>${l.map((k) => `<button type="button" data-sign="${k}" aria-pressed="false">${dot(k)}${SIGN[k][0]}</button>`).join("")}</div>` : ""; };
    let jump = null;   // which group to open when a shop is reached from a kind of food
    const state = (s) => { const o = A.shopOpen(s.hours); return o ? `<small class="opn opn-${o.soon ? "soon" : o.open ? "yes" : "no"}">${o.say}</small>` : ""; };
    // While a screen stays open the clock goes on: it is drawn again only when a shop has opened or closed.
    const watch = (at, shops, draw) => { const now = () => shops().map(state).join(); let was = now(); const t = setInterval(() => { if (here() !== at) { clearInterval(t); return; } const n = now(); if (n !== was) { was = n; draw(); } }, 30000); };

    S.shops = async () => {
      if (!live()) { location.replace("#market"); return; }
      const at = here(), st = S.shops.st || (S.shops.st = { kind: "", q: "", open: false });
      page("Shops", `${A.marketTabs("shops")}<label class="seekbar">${A.glyph("seek")}<input type="search" data-q placeholder="Samosa, notebook, a shop" aria-label="Search all shops" autocomplete="off" value="${esc(st.q)}"></label><div data-kinds></div><div data-list aria-live="polite"><p class="dim">Loading…</p></div><div data-foods></div>${may() ? '<div class="acts"><a class="btn" href="#shopedit/new">Add a shop</a><a class="btn" href="#shopnums">Numbers</a></div>' : ""}`); A.bindMarketTabs();
      let l; try { l = await load(); } catch (e) { if (here() === at) failed($("[data-list]"), e, S.shops); return; } if (here() !== at) return;
      const draw = () => {
        const foods = st.q ? [] : A.DISHORDER.filter((k) => k !== "extra").map((k) => { const g = l.filter((x) => x.live && x.kind === "food").map((x) => A.menuOf(x).find((y) => y.k === k)).filter(Boolean); return { k, n: g.length, from: Math.min(...g.map((y) => y.from ?? 1e6)) }; }).filter((x) => x.n);
        $("[data-foods]").innerHTML = foods.length ? `<h2>What do you want to eat?</h2><div class="foods">${foods.map((x) => `<a href="#dish/${x.k}"><b>${esc(A.dishName(x.k))}</b><small>${x.n} ${x.n === 1 ? "shop" : "shops"}${x.from < 1e6 ? ", from " + A.money(x.from) : ""}</small></a>`).join("")}</div>` : "";
        const kinds = [...new Set(l.map((s) => s.kind))]; if (!kinds.includes(st.kind)) st.kind = "";
        const told = l.filter((s) => A.shopOpen(s.hours)).length, nOpen = l.filter((s) => (A.shopOpen(s.hours) || {}).open).length; if (!told) st.open = false;
        $("[data-kinds]").innerHTML = kinds.length > 1 || told ? `<div class="pills" role="group" aria-label="Show">${told ? `<button type="button" data-open aria-pressed="${st.open}">Open now, ${nOpen}</button>` : ""}${kinds.length > 1 ? [["", "All"], ...kinds.map((k) => [k, tone(k)[0]])].map(([k, t]) => `<button type="button" data-kind="${k}" aria-pressed="${st.kind === k}">${t}</button>`).join("") : ""}</div>` : "";
        const op = $("[data-open]"); if (op) op.onclick = () => { st.open = !st.open; draw(); const b = $("[data-open]"); if (b) b.focus({ preventScroll: true }); };
        for (const b of app.querySelectorAll("[data-kind]")) b.onclick = () => { st.kind = b.dataset.kind; draw(); };
        const found = A.findShops(A.openFirst(l), st.kind, st.q), hit = st.open ? found.filter(({ s }) => (A.shopOpen(s.hours) || {}).open) : found, places = [...new Set(hit.map((h) => h.s.place))].sort((a, b) => (A.PLACES.indexOf(b) - A.PLACES.indexOf(a)) || a.localeCompare(b));
        $("[data-list]").innerHTML = hit.length ? places.map((p) => `<h2>${esc(p || "On campus")}</h2>${ul(hit.filter((h) => h.s.place === p).map(({ s, hits }) => `<li><a class="hit" href="#shop/${s.id}">${pic(s)}<span class="mid"><b>${esc(s.name)}</b><small class="one">${hits.length ? hits.slice(0, 3).map((x) => esc(x.n) + (x.p == null ? "" : " " + A.money(x.p))).join(", ") : [tone(s.kind)[0], state(s) ? "" : s.hours].filter(Boolean).map(esc).join(", ")}</small>${state(s)}</span>${s.live ? '<span class="go" aria-hidden="true">›</span>' : '<span class="tag">Not shown yet</span>'}</a></li>`).join(""))}`).join("") + (st.open && l.length > told ? `<p class="dim">${l.length - told === 1 ? "One more shop has not told us when it is" : `${l.length - told} more shops have not told us when they are`} open.</p>` : "") + (hit.some((h) => h.s.lat) ? '<button class="btn wide" data-map>See them on the map</button>' : "")
          : st.open && found.length ? `<p>${nOpen ? "No open shop has that." : "No shop is open now."}${l.length > told ? " Some shops have not told us when they are open." : ""}</p><button class="btn wide" data-all>Show all shops</button>` : l.length ? "<p>No shop has that yet.</p>" : '<div class="empty"><b>Shops are coming</b><p>We are visiting the markets one by one. Soon you see what each shop sells, make your order and call from here.</p></div>';
        const every = $("[data-all]"); if (every) every.onclick = () => { st.open = false; draw(); };
        const m = $("[data-map]"); if (m) m.onclick = () => openMap({ choose: false, pins: hit.filter((h) => h.s.lat).map(({ s }) => ({ place: { lat: s.lat, lng: s.lng }, name: s.name, go: "#shop/" + s.id })) });
      };
      $("[data-q]").oninput = (e) => { st.q = e.target.value; draw(); }; draw(); watch(at, () => l, draw);
    };

    // One kind of food in every shop, to compare.
    S["dish/id"] = async (k) => {
      if (!live()) { location.replace("#market"); return; } if (!A.DISHORDER.includes(k)) { location.replace("#shops"); return; }
      const at = here(); page(A.dishName(k), '<div data-box><p class="dim">Loading…</p></div>', "#shops"); let l; try { l = (await load()).filter((s) => s.live); } catch (e) { if (here() === at) failed($("[data-box]"), e, () => S["dish/id"](k)); return; } if (here() !== at) return;
      const seen = l.filter((s) => s.kind === "food").flatMap((s) => (A.menuOf(s).find((g) => g.k === k) || { items: [] }).items); let sign = "";
      const go = (s, inner) => `<button type="button" data-shop="${s.id}">${inner}</button>`, short = (s) => esc(A.shortShop(s.name)), shut = l.filter((s) => s.kind === "food" && (A.shopOpen(s.hours) || { open: true }).open === false && A.menuOf(s).some((g) => g.k === k));
      $("[data-box]").innerHTML = `${signs((x) => seen.some((d) => d.sign === x))}${shut.length ? `<p class="dim">Closed now: ${shut.map(short).join(", ")}.</p>` : ""}<div data-list class="dishes"></div><p class="dim">Two prices: half and full. Tap a shop to order there.</p>`;
      const draw = () => {
        const { both, rest } = A.dishAcross(l, k, sign);
        $("[data-list]").innerHTML = `${both.length ? `<h2>Compare</h2><ul class="cmp">${both.map((x) => `<li><span class="mid">${dot(x[0].d.sign)}<b>${esc(x[0].d.n)}</b></span>${x.map(({ s, d }) => go(s, `<span>${short(s)}</span><b>${A.sizeText(d)}</b>`)).join("")}</li>`).join("")}</ul>` : ""}${rest.length ? `<h2>${both.length ? "Only in one shop" : "In the shops"}</h2>${rest.map((r) => `<details${rest.length === 1 ? " open" : ""}><summary><span><b>${esc(r.s.name)}</b><small>${r.items.length} ${r.items.length === 1 ? "thing" : "things"}</small></span><i aria-hidden="true"></i></summary><ul class="cmp">${r.items.map((d) => `<li>${go(r.s, `<span>${dot(d.sign)}${esc(d.n)}</span><b>${A.sizeText(d)}</b>`)}</li>`).join("")}</ul></details>`).join("")}` : ""}` || "<p>Nothing like that here.</p>";
      };
      $("[data-list]").onclick = (e) => { const b = e.target.closest("[data-shop]"); if (b) { jump = { id: +b.dataset.shop, k }; location.hash = "#shop/" + b.dataset.shop; } };
      for (const b of app.querySelectorAll("[data-sign]")) b.onclick = () => { sign = b.dataset.sign; for (const o of app.querySelectorAll("[data-sign]")) o.setAttribute("aria-pressed", o === b); draw(); }; draw();
    };

    S["shop/id"] = async (id) => {
      if (!live()) { location.replace("#market"); return; }
      const at = here(); page("Shop", '<div data-box><p class="dim">Loading…</p></div>', "#shops");
      let s; try { s = (await load()).find((x) => x.id === +id) || (await load(true)).find((x) => x.id === +id); } catch (e) { if (here() === at) failed($("[data-box]"), e, () => S["shop/id"](id)); return; }
      if (here() !== at) return; if (!s) { page("Shop", "<p>This shop is not here any more.</p>", "#shops"); return; }
      if (s.live) count(s.id, "open");
      const key = "shop-list-" + s.id, picked = get(key, {}), groups = A.menuOf(s), all1 = groups.flatMap((g) => g.items), small = all1.length <= 14, want = jump && jump.id === s.id ? jump.k : ""; jump = null; let sign = "";
      const has = (k) => all1.some((d) => d.sign === k), dishRow = (d) => `<li class="dish" data-d="${d.sizes[0].i}"><span class="mid">${dot(d.sign)}<b>${esc(d.n)}</b></span><span class="sizes">${d.sizes.map((z) => { const x = s.menu[z.i], q = picked[x.n] || 0; return `<button type="button" data-add="${z.i}" class="${q ? "on" : ""}" aria-label="Add ${esc(x.n)}, ${z.p == null ? "ask the price" : A.money(z.p)}">${z.size ? `<small>${esc(z.size)}</small>` : ""}<b>${z.p == null ? "Ask" : A.money(z.p)}</b></button>`; }).join("")}</span>${d.sizes.filter((z) => picked[s.menu[z.i].n]).map((z) => { const x = s.menu[z.i]; return `<span class="took"><span>${esc(z.size || "In your order")}</span><span class="qty"><button type="button" data-less="${z.i}" aria-label="One less ${esc(x.n)}">−</button><b>${picked[x.n]}</b><button type="button" data-more="${z.i}" aria-label="One more ${esc(x.n)}">+</button></span></span>`; }).join("")}</li>`;
      page(s.name, `<p class="shophead">${[tone(s.kind)[0], s.place, s.hours].filter(Boolean).map(esc).join(", ")}</p><div data-state>${state(s)}</div>${s.live ? "" : '<div class="note"><b>Not shown yet.</b> Only the team sees this page.</div>'}${s.photo ? `<img class="shoppic" src="${esc(C.shopPic(s.photo))}" alt="${esc(s.name)}">` : ""}${s.note ? `<p>${esc(s.note)}</p>` : ""}
        <div class="pills">${s.lat ? '<button type="button" data-map>Map</button><a href="../#shop=' + s.id + '">3D</a>' : ""}<button type="button" data-share>Share</button>${may() ? `<a href="#shopedit/${s.id}">Change</a><a href="#shopnums/${s.id}">Numbers</a>` : ""}</div>
        ${s.menu.length > 12 && !small ? `<label class="seekbar">${A.glyph("seek")}<input type="search" data-q placeholder="Search this shop" aria-label="Search this shop" autocomplete="off"></label>` : ""}${signs(has)}<div data-menu class="dishes"></div>${s.menu.length ? `<p class="dim">Prices${s.hours ? " and hours" : ""} written down on ${dayOf(s.updated_at)}. The shop may have changed them.</p>` : '<p>Its menu is not written down yet. Call and ask.</p>'}<div class="buybar" data-bar></div>`, "#shops");
      watch(at, () => [s], () => { const b = $("[data-state]"); if (b) b.innerHTML = state(s); });
      const q = $("[data-q]"), menu = () => {
        const w = q ? q.value.trim().toLowerCase().split(/\s+/).filter(Boolean) : [], l = groups.map((g) => ({ ...g, items: g.items.filter((d) => (!sign || d.sign === sign) && w.every((v) => `${d.n} ${g.name}`.toLowerCase().includes(v))) })).filter((g) => g.items.length);
        $("[data-menu]").innerHTML = l.map((g) => { const body = `<ul>${g.items.map(dishRow).join("")}</ul>`, mine = g.items.reduce((n, d) => n + d.sizes.reduce((m, z) => m + (picked[s.menu[z.i].n] || 0), 0), 0); return small || !g.name ? body : `<details data-g="${esc(g.k)}"${w.length || l.length === 1 || g.k === want ? " open" : ""}><summary><span><b>${esc(g.name)}</b><small>${g.items.length} ${g.items.length === 1 ? "thing" : "things"}${g.from == null ? "" : ", from " + A.money(g.from)}</small></span><em data-mine>${mine || ""}</em><i aria-hidden="true"></i></summary>${body}</details>`; }).join("") || (s.menu.length ? "<p>Not on the menu.</p>" : "");
        // One group open at a time, and its name stays in sight.
        for (const d of app.querySelectorAll("[data-menu] summary")) d.onclick = () => { const me = d.parentElement; if (me.open) return; const t = d.getBoundingClientRect().top; for (const o of app.querySelectorAll("[data-menu] details[open]")) if (o !== me) o.open = false; scrollBy(0, d.getBoundingClientRect().top - t); };
      };
      const bar = () => { const r = A.listSum(s.menu, picked), last = get("shop-order-" + s.id, null); $("[data-bar]").innerHTML = r.n ? `<button class="btn main" data-make>Make the order${r.sum ? ", " + A.money(r.sum) : ""}<small>${r.n} ${r.n === 1 ? "thing" : "things"}</small></button>` : last ? `<a class="btn main" href="#shoporder/${s.id}">See your order</a>` : s.phone ? '<button class="btn main" data-ring>Call the shop</button>' : ""; const m = $("[data-make]"), c = $("[data-ring]"); if (m) m.onclick = make; if (c) c.onclick = () => { called(s); location.href = telOf(s); }; };
      const make = () => {
        const r = A.listSum(s.menu, picked), old = get("shop-order-" + s.id, null), o = { id: old && !old.called && Date.now() - old.at < 36e5 ? old.id : newId(), shop: s.id, name: s.name, l: r.l, sum: r.sum, open: r.open, at: Date.now() };
        put("shop-order-" + s.id, o); if (s.live) { count(s.id, "order", r.l.map(({ n, q: k }) => ({ n, q: k })), o.id); put("shop-ask", { shop: s.id, name: s.name, sum: r.sum, at: Date.now() }); }
        for (const k of Object.keys(picked)) delete picked[k]; put(key, picked); location.hash = "#shoporder/" + s.id;
      };
      $("[data-menu]").onclick = (e) => {
        const b = e.target.closest("button"), li = e.target.closest("[data-d]"); if (!b || !li) return; const i = +(b.dataset.add ?? b.dataset.more ?? b.dataset.less), x = s.menu[i], n = Math.max(0, Math.min(99, (picked[x.n] || 0) + (b.dataset.less == null ? 1 : -1))); if (n) picked[x.n] = n; else delete picked[x.n]; put(key, picked);
        const d = all1.find((y) => y.sizes[0].i === +li.dataset.d), box = li.closest("details"); li.outerHTML = dishRow(d); const f = $(`[data-d="${li.dataset.d}"] ${b.dataset.less != null && n ? `[data-less="${i}"]` : b.dataset.more != null ? `[data-more="${i}"]` : `[data-add="${i}"]`}`); if (f) f.focus({ preventScroll: true });
        if (box) { const g = groups.find((y) => y.k === box.dataset.g), t = g.items.reduce((m, y) => m + y.sizes.reduce((o, z) => o + (picked[s.menu[z.i].n] || 0), 0), 0); box.querySelector("[data-mine]").textContent = t || ""; } bar();
      };
      for (const b of app.querySelectorAll("[data-sign]")) b.onclick = () => { sign = b.dataset.sign; for (const o of app.querySelectorAll("[data-sign]")) o.setAttribute("aria-pressed", o === b); menu(); };
      if (q) q.oninput = menu; menu(); bar(); if (want) { const o = $(`[data-g="${want}"]`); if (o) setTimeout(() => o.scrollIntoView({ block: "start" }), 60); }
      const m = $("[data-map]"); if (m) m.onclick = () => openMap({ choose: false, pins: [{ place: { lat: s.lat, lng: s.lng }, name: s.name }] });
      $("[data-share]").onclick = () => share(s.name, `${s.name}, ${s.place || "Pantnagar"}: menu and prices on Pantnagar Campus ${location.href.split("#")[0]}#shop/${s.id}`);
    };

    // The order, as the student made it. Nothing has gone to the shop yet, and the screen says so.
    S["shoporder/id"] = async (id) => {
      if (!live()) { location.replace("#market"); return; }
      const at = here(), o = get("shop-order-" + id, null); if (!o) { location.replace("#shop/" + id); return; }
      let s; try { s = (await load()).find((x) => x.id === +id); } catch { /* shown without the number */ } if (here() !== at) return; s = s || { id: +id, phone: "", whatsapp: false };
      const say = (n) => (n.length === 10 ? n.slice(0, 5) + " " + n.slice(5) : n);
      page("Your order", `<p class="shophead">${esc(o.name)}, ${A.orderNo(o.id)}</p><div class="pane"><ul class="slist all">${o.l.map((x) => `<li><b>${x.q} ×</b><span>${esc(x.n)}</span><em>${x.p == null ? "ask" : A.money(x.p * x.q)}</em></li>`).join("")}</ul><p class="stotal"><span>Total, about</span><b>${A.money(o.sum)}${o.open ? " and more" : ""}</b></p></div>
        ${(A.shopOpen(s.hours) || { open: true }).open ? "" : `<div class="note"><b>The shop is closed now.</b> ${A.shopOpen(s.hours).say.replace("Closed. ", "")}, as far as we know.</div>`}<div class="note"><b>The shop does not have this yet.</b> Call first, then send it.</div>
        ${s.phone ? `<h2>1. Call the shop</h2><a class="btn main wide" data-call href="${telOf(s)}">Call ${say(s.phone)}</a><p class="dim">Ask if it is there, the final price, and if you pick it up.</p><h2>2. Send the order</h2><button class="btn wide" data-copy>Copy the order</button>${s.whatsapp ? '<button class="btn wide" data-num>Copy the number</button><p class="dim">Paste the order in WhatsApp to this number, or read it out on the call.</p>' : '<p class="dim">Read it out on the call, or show it at the counter.</p>'}` : '<p>This shop gave no number. Show this at the counter.</p><button class="btn wide" data-copy>Copy the order</button>'}
        <button class="btn wide" data-change>Change the order</button>`, "#shop/" + id);
      const copy = async (b, text, done) => { try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement("textarea"); t.value = text; t.style.cssText = "position:fixed;opacity:0"; document.body.append(t); t.select(); const ok = document.execCommand("copy"); t.remove(); if (!ok) { A.sheet(`<h2>Copy this</h2><textarea rows="8" readonly>${esc(text)}</textarea>`); return; } } const was = b.textContent; b.textContent = done; setTimeout(() => { if (b.isConnected) b.textContent = was; }, 2500); };
      const c = $("[data-call]"), n = $("[data-num]"); if (c) c.onclick = () => { called(s); put("shop-order-" + id, { ...o, called: 1 }); }; if (n) n.onclick = () => copy(n, s.phone, "Number copied");
      $("[data-copy]").onclick = (e) => { copy(e.currentTarget, A.orderText(o, C.profile.name || ""), "Copied. Now paste it"); A.moment("order"); };
      $("[data-change]").onclick = () => { put("shop-list-" + id, Object.fromEntries(o.l.map((x) => [x.n, x.q]))); location.hash = "#shop/" + id; };
    };

    // Asked once, when the student is back in the app after the call.
    A.askBought = () => {
      const a = get("shop-ask", null); if (!a || !live() || document.hidden || document.querySelector("dialog[open]")) return; const age = Date.now() - a.at; if (age < 45e3 || (a.later && Date.now() < a.later)) return; if (age > 6 * 864e5) { put("shop-ask", null); return; }
      const d = A.sheet(`<h2>Did you buy from ${esc(a.name)}?</h2><p>It helps the shop see that students come from here. These numbers carry no names.</p><form><label>How much, about? <small>(₹)</small><input name="n" inputmode="numeric" maxlength="6" autocomplete="off" value="${a.sum ? Math.round(a.sum) : ""}"></label><p class="err" role="alert"></p><button class="btn main wide">Yes, I bought</button></form><button class="btn wide" data-no>No</button><button class="btn wide" data-later>Not yet</button>`);
      const say = async (n) => { put("shop-ask", null); d.close(); try { await C.shopBought(a.shop, n); if (n) toast("Thank you"); } catch (e) { if (e.offline) put("shop-ask", { ...a, later: Date.now() + 36e5 }); } };
      d.querySelector("form").onsubmit = (e) => { e.preventDefault(); const n = +String(e.target.n.value).replace(/[₹,\s]/g, ""); if (!(n > 0 && n <= 50000)) { d.querySelector(".err").textContent = "Write the amount in rupees."; return; } say(n); };
      d.querySelector("[data-no]").onclick = () => say(0); d.querySelector("[data-later]").onclick = () => { put("shop-ask", { ...a, later: Date.now() + 864e5 / 2 }); d.close(); };
      put("shop-ask", { ...a, later: Date.now() + 864e5 / 2 });
    };
    document.addEventListener("visibilitychange", () => { if (!document.hidden && live()) { setTimeout(A.askBought, 700); flush(); } });

    // The market's own poster: each time the app is opened, until the day in A.MARKET_AD, and only if there is an open shop to go to.
    let shown = false;
    A.marketAd = async () => {
      if (shown || !live() || Date.now() > Date.parse(A.MARKET_AD.until) || document.querySelector("dialog[open]")) return; shown = true;
      let l; try { l = (await load()).filter((s) => s.live); } catch { return; }
      if (!l.length || A.gate() || document.querySelector("dialog[open]") || (location.hash && location.hash !== "#home")) return;
      l.sort((a, b) => b.id - a.id); const foods = A.stallFoods(l), d = document.createElement("dialog"), at = [...new Set(l.map((s) => s.place))]; d.className = "mad"; d.setAttribute("aria-labelledby", "mad-h");
      d.innerHTML = `<div class="mad-in"><h2 id="mad-h" tabindex="-1" autofocus>Introducing Markets</h2><p>${at.length === 1 && at[0] ? `Pilot: ${esc(at[0])}. ` : ""}Make your order here, then call the shop.</p>${A.marketTiles(l.map((s) => ({ id: s.id, name: esc(A.shortShop(s.name)), food: foods[s.id], line: A.starLine(s, foods[s.id]) })))}</div><div class="mad-end"><a class="btn main" href="#shops">See ${l.length > 1 ? `all ${l.length} shops` : "the shop"}</a><button class="btn">Not now</button></div>`;
      d.onclick = (e) => { if (e.target === d || e.target.closest("a, button")) d.close(); }; d.onclose = () => d.remove(); document.body.append(d); d.showModal();
    };

    // --- The team ---------------------------------------------------------------------------------------------------
    const edit = async (id) => {
      if (!may()) { location.replace("#shops"); return; }
      const at = here(); page(id ? "Change the shop" : "Add a shop", '<div data-box><p class="dim">Loading…</p></div>', id ? "#shop/" + id : "#shops");
      let s = { name: "", kind: "food", place: "", phone: "", whatsapp: false, hours: "", note: "", photo: "", menu: [], agreed: false, live: false, lat: null, lng: null };
      if (id) { try { s = (await load(true)).find((x) => x.id === +id); } catch (e) { if (here() === at) failed($("[data-box]"), e, () => edit(id)); return; } if (!s) { location.replace("#shops"); return; } } if (here() !== at) return;
      const st = { place: s.lat ? { lat: s.lat, lng: s.lng, name: "Marked on the map" } : null, blob: null };
      page(id ? "Change the shop" : "Add a shop", `<form><label>Name on the board<input name="name" maxlength="60" required autocomplete="off" value="${esc(s.name)}"></label>
        <fieldset class="picks"><legend>What kind?</legend>${Object.entries(A.SHOP).map(([k, [t]]) => `<label><input type="radio" name="kind" value="${k}"${k === s.kind ? " checked" : ""}><span>${t}</span></label>`).join("")}</fieldset>
        <label>Which market?<input name="place" list="shop-places" maxlength="60" autocomplete="off" value="${esc(s.place)}" placeholder="Chhoti Market"></label><datalist id="shop-places">${A.PLACES.map((p) => `<option value="${p}">`).join("")}</datalist>
        <p class="lab">Where it stands</p><button type="button" class="btn wide" data-where>${st.place ? "Marked. Change it" : "Mark it on the map"}</button><p class="warn1">Stand in front of the shop and tap "Where I am". Move the pin if it is on the wrong shop.</p>
        <label>Phone<input name="phone" type="tel" maxlength="16" autocomplete="off" value="${esc(s.phone)}"></label><label class="latt"><input type="checkbox" name="whatsapp"${s.whatsapp ? " checked" : ""}><span>This number has WhatsApp</span></label>
        <label>Open <small>(if you know)</small><input name="hours" maxlength="60" autocomplete="off" value="${esc(s.hours)}" placeholder="8 am to 9 pm, closed on Tuesday"></label><p class="warn1" data-hours></p>
        <label>Menu or things it sells<textarea name="menu" rows="10" placeholder="Snacks:&#10;Samosa 10&#10;Maggi 30/50&#10;Drinks:&#10;Tea 10">${esc(A.writeMenu(s.menu))}</textarea></label><p class="warn1" data-read></p>
        <label>One line about it <small>(if you want)</small><input name="note" maxlength="160" autocomplete="off" value="${esc(s.note)}"></label>
        <p class="lab">Photo of the shop</p><label class="drop"><span data-prev>${s.photo ? `<img src="${esc(C.shopPic(s.photo))}" alt=""><em>Change it</em>` : `${A.UI.camera}<b>Front of the shop</b><small>No people in the photo</small>`}</span><input type="file" accept="image/*" data-photo aria-label="Photo of the shop"></label>
        <label class="latt"><input type="checkbox" name="agreed"${s.agreed ? " checked" : ""}><span>The owner said yes to showing the name, number and prices</span></label><label class="latt"><input type="checkbox" name="live"${s.live ? " checked" : ""}><span>Show it to everybody</span></label>
        <p class="err" role="alert"></p><button class="btn main">Save</button></form>${id ? '<button class="btn stop wide" data-del>Remove the shop</button>' : ""}`, id ? "#shop/" + id : "#shops");
      const f = $("form"), read = () => { const l = A.readMenu(f.menu.value), no = l.filter((x) => x.p == null).length; $("[data-read]").textContent = l.length ? `${l.length} things${no ? `, ${no} without a price` : ""}. Last one: ${l[l.length - 1].n}${l[l.length - 1].p == null ? "" : ", " + A.money(l[l.length - 1].p)}` : "One thing on each line, the price at the end."; }; f.menu.oninput = read; read();
      const hours = () => { const v = f.hours.value.trim(), r = A.readHours(v), o = r && A.shopOpen(v); $("[data-hours]").textContent = !v ? "Write it like this: 8 am to 9 pm, closed on Tuesday" : o ? `People see now: ${o.say}.${r.closed.length ? ` Closed on ${r.closed.map((d) => DAYS[d]).join(", ")}.` : ""}` : "The app cannot read this, so it will not say open or closed. Write it like this: 8 am to 9 pm, closed on Tuesday"; }; f.hours.oninput = hours; hours();
      $("[data-where]").onclick = async (e) => { const b = e.currentTarget, p = await openMap({ at: st.place }); if (p) { st.place = p; b.textContent = "Marked. Change it"; } };
      $("[data-photo]").onchange = async (e) => { const x = e.target.files[0]; if (!x) return; try { st.blob = await C.small(x); $("[data-prev]").innerHTML = `<img src="${URL.createObjectURL(st.blob)}" alt=""><em>Take it again</em>`; } catch { toast("That picture could not be read."); } };
      onForm((v, wrong) => {
        const phone = String(v.phone || "").replace(/\D/g, "").replace(/^(?:91|0)(?=[6-9]\d{9}$)/, ""); if (phone && !/^(0\d{10}|[6-9]\d{9})$/.test(phone)) return "Check the phone number."; if (v.live && !v.agreed) return "Ask the owner first, then tick both boxes."; if (v.live && !st.place) return "Mark it on the map first.";
        const b = $("form .main"); b.disabled = true; b.textContent = "Saving…";
        C.shopSave(id ? +id : null, { name: v.name, kind: v.kind, place: v.place, lat: st.place ? st.place.lat : null, lng: st.place ? st.place.lng : null, phone, whatsapp: !!v.whatsapp, hours: v.hours, note: v.note, photo: s.photo, menu: A.readMenu(v.menu), agreed: !!v.agreed, live: !!v.live }, st.blob).then((r) => { at0 = 0; all = []; toast("Saved"); location.hash = "#shop/" + r; }).catch((x) => { b.disabled = false; b.textContent = "Save"; wrong(C.say(x)); }); return "";
      });
      const del = $("[data-del]"); if (del) del.onclick = async () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = "Tap again. Its numbers go too"; return; } del.disabled = true; try { await C.shopDrop(+id); at0 = 0; all = []; location.hash = "#shops"; } catch (e) { del.disabled = false; toast(C.say(e)); } };
    };
    S["shopedit/new"] = () => edit(""); S["shopedit/id"] = (id) => edit(id);

    const SPAN = [[7, "7 days"], [14, "14 days"], [30, "30 days"], [90, "3 months"]];
    const numbers = async (id) => {
      if (!may()) { location.replace("#home"); return; }
      const at = here(), st = numbers.st || (numbers.st = { days: 14 }), back = id ? "#shopnums" : "#dashboard"; page("Shop numbers", '<div data-box><p class="dim">Loading…</p></div>', back);
      let l, days, want; try { [l, days, want] = await Promise.all([C.shopNumbers(st.days), C.shopDays(id ? +id : null, Math.min(st.days, 90)), C.shopWanted(id ? +id : null, st.days)]); } catch (e) { if (here() === at) failed($("[data-box]"), e, () => numbers(id)); return; } if (here() !== at) return;
      const one = id ? l.find((x) => x.id === +id) : null; if (id && !one) { location.replace("#shopnums"); return; }
      const sum = (k) => l.reduce((n, x) => n + Number(x[k]), 0), r = one || { seen: sum("seen"), orders: sum("orders"), calls: sum("calls"), callers: sum("callers"), listed: sum("listed"), buys: sum("buys"), spent: sum("spent") }, top = Math.max(1, ...days.map((d) => +d.orders)), short = (d) => new Date(String(d).slice(0, 10) + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
      page(one ? one.name : "Shop numbers", `<div class="pills" role="group" aria-label="How long">${SPAN.map(([n, t]) => `<button type="button" data-days="${n}" aria-pressed="${n === st.days}">${t}</button>`).join("")}</div>
        <div class="nums">${[[r.orders, "orders made"], [A.money(r.listed), "worth of orders"], [r.calls, "calls"], [one ? r.callers : r.seen, one ? "students ordered or called" : "shop pages opened"], [one ? r.seen : l.filter((x) => x.live).length, one ? "students opened the page" : "shops shown"], [A.money(r.spent), `${r.buys} said they bought`]].map(([n, t]) => `<div><b>${n}</b><small>${t}</small></div>`).join("")}</div>
        <h2>Orders, day by day</h2><div class="days" role="img" aria-label="${esc(days.map((d) => short(d.d) + ": " + d.orders).join(", "))}">${days.map((d) => `<span><em>${days.length <= 14 && +d.orders ? d.orders : ""}</em><i style="height:${Math.round((d.orders / top) * 90)}px"></i></span>`).join("")}</div><div class="ends"><span>${short(days[0].d)}</span><span>Today</span></div>
        ${want.length ? `<h2>Most asked for</h2>${ul(want.map((w) => `<li><div class="row"><span class="mid">${esc(w.name)}</span><b>${Number(w.times)}</b></div></li>`).join(""))}` : ""}
        ${one ? '<button class="btn main wide" data-share>Send this to the shop</button>' : `<h2>Each shop</h2>${l.length ? ul(l.map((x) => `<li><a class="hit" href="#shopnums/${x.id}"><span class="found t-${tone(x.kind)[2]}">${icon(tone(x.kind)[1])}</span><span class="mid"><b>${esc(x.name)}</b><small>${x.orders} orders, ${x.calls} calls, ${x.seen} opened it</small></span><span class="go" aria-hidden="true">›</span></a></li>`).join("")) : '<p>No shop yet.</p><a class="btn main" href="#shopedit/new">Add a shop</a>'}`}
        <p class="dim">An order is made in the app; the student then calls the shop, so not every order is a sale. A call is a tap on Call. Bought is what students told us, never a guess. Taps by the team are left out. Shops see only these counts, no names.</p>`, back);
      for (const b of app.querySelectorAll("[data-days]")) b.onclick = () => { st.days = +b.dataset.days; numbers(id); };
      const s = $("[data-share]"); if (s) s.onclick = () => share(one.name, A.shopWords(one, r, want, dayOf(Date.now() - (st.days - 1) * 864e5), dayOf(Date.now())));
    };
    S.shopnums = () => numbers(""); S["shopnums/id"] = (id) => numbers(id);
  };
})();
