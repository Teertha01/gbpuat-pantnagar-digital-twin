// Checks the crash alarm (campus/app/crash.js) without a browser: node --test tools/crash.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import vm from "node:vm";
import { stamp } from "./app_site.mjs";

const read = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8"), JS = read("campus/app/crash.js"), SQL = read("supabase/migrations/20261228_crash_alarm.sql");
const plain = (v) => JSON.parse(JSON.stringify(v)), tick = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); };
const pure = { window: {} }; vm.createContext(pure); vm.runInContext(JS, pure); const A = pure.window.CampusApp;
const ID = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed", PAGE = "https://example.org/app/";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
// The same rules as in the database, read from the migration: what the phone sends has to pass them, or it would be left out there.
const rule = (r) => new RegExp(r.exec(SQL)[1]), RULES = { private: new RegExp(/words ~\* '([^']+)'/.exec(SQL)[1], "i"), file: rule(/file_name !~ '([^']+)'/), screen: rule(/screen !~ '([^']+)'/), version: rule(/app_version !~ '([^']+)'/), browser: rule(/browser !~ '([^']+)'/) };

// A phone with the alarm on it. `server` answers the report; `store` is what lies on the phone; `fields` is what stands in the fields of the screen.
const phone = ({ hash = "#home", server = () => ({ status: 204 }), store = {}, fields = [], online = true, page = PAGE, config = "https://example.supabase.co", blocked = false, has = (k) => ["home", "groups", "groups/id", "learn", "learn/id", "learn/topic", "market"].includes(k), js = JS, ua = ANDROID } = {}) => {
  const on = {}, sent = [], m = new Map(Object.entries(store).map(([k, v]) => ["pantnagar-app:v1:" + k, JSON.stringify(v)])), at = new URL(page + hash), nav = { onLine: online, userAgent: ua };
  const w = { document: { querySelectorAll: () => fields.map((value) => ({ value })) }, location: { href: at.href, hash: at.hash, origin: at.origin, protocol: at.protocol, hostname: at.hostname }, navigator: nav, setTimeout,
    localStorage: { getItem: (k) => { if (blocked) throw new Error("blocked"); return m.has(k) ? m.get(k) : null; }, setItem: (k, v) => { if (blocked) throw new Error("blocked"); m.set(k, v); } },
    addEventListener: (k, f) => { on[k] = f; }, fetch: async (url, o) => { if (url.endsWith("config.json")) return { json: async () => ({ supabaseUrl: config, supabaseAnonKey: "public" }) }; sent.push({ url, o, body: JSON.parse(o.body) }); return server(sent.length); } };
  w.window = w; vm.createContext(w); vm.runInContext(js, w); if (has) w.CampusApp.isScreen = has;
  return { sent, m, nav, A: w.CampusApp, error: async (message, line = 5, file = PAGE + hash, name = "TypeError") => { on.error({ error: { name, message, stack: "" }, message: "Uncaught " + message, filename: file, lineno: line }); await tick(); }, reject: async (reason) => { on.unhandledrejection({ reason }); await tick(); }, raw: async (e) => { on.error(e); await tick(); } };
};

test("private things never survive in the text of an error", () => {
  const SECRETS = ["Asha", "Rawat", "asha.rawat", "example.com", "98765", "43210", "482913", "50123", ID, ID.slice(0, 8), "eyJhbGciOi", "s3cr3t", "भट्ट", "आशा", "hostel 7 at night", "token=", "Tagore"];
  for (const s of ["Unexpected token 'A', \"Asha Rawat\" is not valid JSON", "Unexpected token 'O', \"O'Asha said \"hostel 7 at night\"\"... is not valid JSON", 'JSON Parse error: Unexpected identifier "Asha"', "Cannot create property 'x' on string 'Asha Rawat'", "Cannot use 'in' operator to search for 'id' in Asha Rawat",
    "Cannot convert Asha to a BigInt", "Invalid regular expression: /asha.rawat(/: Unterminated group", "URL constructor: Asha is not a valid URL.", "Failed to execute 'querySelector' on 'Document': '#Asha' is not a valid selector.", `Failed to execute 'setItem' on 'Storage': Setting the value of 'draft-team${ID}' exceeded the quota.`,
    "mail asha.rawat@example.com now", "mailto:asha.rawat%40example.com", "call +91 98765 43210", "call 98765-43210", "call 9876543210", "code 482913", "student 50123 is here", `no row ${ID}`, `person_${ID.slice(0, 18)}`, `GET https://example.com/a?token=s3cr3t failed`, "Bearer s3cr3t", "jwt eyJhbGciOi.eyJzdWIi.s3cr3t9", "key s3cr3ts3cr3ts3cr3ts3cr3t", "hello Asha Rawat", "नाम आशा भट्ट है",
    "unclosed 'Asha", "\"a\" then \"Asha", 'can\'t access property "name", "Asha Rawat" is undefined', "x ".repeat(480) + "'a' \"" + "Asha ".repeat(40)]) {
    const t = A.cleanText(s); for (const x of SECRETS) assert.ok(!t.toLowerCase().includes(x.toLowerCase()), `${s}\n -> ${t}`); assert.ok(t && t.length <= 200 && /^[ -~]*$/.test(t) && !RULES.private.test(t), t);
  }
});

test("a single name or typed word is taken out when it is the person's own or stands in a field", async () => {
  assert.equal(A.cleanText("asha is not iterable, nor (x+", ["Asha", "(x+"]), "[...] is not iterable, nor [...]");
  const p = phone({ store: { profile: { id: ID, name: "Asha Rawat", email: "a@b.in" }, session: { uid: ID, access: "tok", email: "a@b.in" } }, fields: ["samosa at gate", ""] });
  await p.error("no such thing: RAWAT wants samosa"); assert.equal(p.sent[0].body.words, "TypeError: no such thing: [...] wants [...]");
});

test("what helps to repair it stays readable", () => {
  for (const [s, t] of [["Cannot read properties of undefined (reading 'name')"], ["Cannot set properties of null (setting 'innerHTML')"], ["undefined is not an object (evaluating 'p.name')"], ["Can't find variable: foo", "Cannot find variable: foo"], ['can\'t access property "name", p is undefined', "cannot access property 'name', p is undefined"], ["l.filter is not a function"], ["Maximum call stack size exceeded"],
    ["Failed to execute 'insertBefore' on 'Node': parameter 1 is not of type 'Node'.", "Failed to execute 'insertBefore' on 'Node': parameter 1 is not of type [...]."]]) assert.equal(A.cleanText(s), t || s);
});

test("words of the server and things that are not errors are never repeated", () => {
  assert.equal(A.crashText({ name: "Error", message: "Email address asha is taken", status: 422 }), "The server said 422");
  assert.equal(A.crashText("Asha Rawat", "Uncaught Asha Rawat"), "Something was thrown that is not an error (string)"); assert.equal(A.crashText({ asha: 1 }), "Something was thrown that is not an error (object)"); assert.equal(A.crashText(null), "Something was thrown that is not an error (null)");
  assert.equal(A.crashText({ name: "Asha", message: "x is not defined" }), "x is not defined"); assert.equal(A.crashText(null, "Uncaught ReferenceError: x is not defined"), "ReferenceError: x is not defined");
  assert.ok(A.crashText({ get message() { throw new Error("no"); } }));
});

test("exactly six things are sent, without the login, in the form that the database takes", async () => {
  const p = phone({ hash: `#groups/${ID}`, store: { session: { uid: ID, access: "login-token", refresh: "r", email: "asha@example.com" }, profile: { id: ID, name: "Asha Rawat" } } });
  await p.error("Cannot read properties of undefined (reading 'title')", 42); const { url, o, body } = p.sent[0];
  assert.deepEqual(body, { words: "TypeError: Cannot read properties of undefined (reading 'title')", file_name: "index.html", line_no: 42, screen: "groups/id", app_version: "dev", browser: "Chrome 143, Android" });
  assert.equal(url, "https://example.supabase.co/rest/v1/rpc/crash_note"); assert.equal(o.headers.Authorization, "Bearer public"); assert.equal(o.credentials, "omit"); assert.equal(o.referrerPolicy, "no-referrer");
  for (const x of [ID, "login-token", "Asha", "asha@"]) assert.ok(!JSON.stringify(p.sent).includes(x), x);
  const args = /function public\.crash_note\(([^)]*)\)/.exec(SQL)[1].split(",").map((x) => x.trim().split(" ")[0]); assert.deepEqual(Object.keys(body), args);
  assert.match(body.file_name, RULES.file); assert.match(body.screen, RULES.screen); assert.match(body.app_version, RULES.version); assert.match(body.browser, RULES.browser);
});

test("the screen is named the way the app finds it, and never with what stands behind it", () => {
  const has = (k) => ["home", "market", "market/id", "learn", "learn/topic", "learn/id", "chats", "chats/id", "teamchat/id", "news"].includes(k), s = (h) => A.crashScreen(h, has);
  assert.deepEqual([s(""), s("#home"), s("#market/new"), s(`#chats/p.${ID}`), s("#learn/topic?c=AGR101&t=0,1"), s("#teamchat/" + ID), s("#asha"), s("#access_token=abc"), s("#news/asha"), A.crashScreen("#chats", null)], ["home", "home", "market/id", "chats/id", "learn/topic", "teamchat/id", "home", "home", "news", "start"]);
  const dir = new URL("../campus/app/", import.meta.url); let n = 0;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".js"))) for (const m of fs.readFileSync(new URL(f, dir), "utf8").matchAll(/\bS(?:\.(\w+)|\["([^"]+)"\]) = (?:async )?(?:\(|\w+ =>)/g)) { n++; assert.match(m[1] || m[2], RULES.screen, f); } assert.ok(n > 40);
});

test("the kind of browser is a name, a big version and a kind of phone", () => {
  for (const [ua, is] of [[IPHONE, "Safari 17, iPhone"], [ANDROID, "Chrome 143, Android"], [ANDROID.replace("Chrome", "SamsungBrowser/28.0 Chrome"), "Samsung 28, Android"], [IPHONE.replace("Version/17.5", "CriOS/142.0"), "Chrome 142, iPhone"], ["Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0", "Firefox 146, Windows"], [ANDROID.replace("; K)", "; Asha's phone; wv)"), "Inside an app 143, Android"], ["", "Other, other"]]) { assert.equal(A.crashBrowser(ua), is); assert.match(is, RULES.browser); }
});

test("the built page knows which of its files broke, and its version", async () => {
  const files = [["crash.js", JS], ["phone-size.js", "// one\n// two"], ["groups.js", "// a\n// b\nboom();\n// d"]], page = "<!doctype html>\n<head>\n" + files.map(([, js]) => `<script>\n${js}\n</script>`).join("\n") + "\n</head>";
  const out = stamp(page, files, "0123456789ab"), lines = out.split("\n"), boom = lines.indexOf("boom();") + 1; assert.equal(lines.length, page.split("\n").length);
  const js = out.slice(out.indexOf("<script>\n") + 9, out.indexOf("\n</script>")), p = phone({ js }); await p.error("boom is not defined", boom, PAGE + "?go=x#groups/" + ID, "ReferenceError");
  assert.deepEqual([p.sent[0].body.file_name, p.sent[0].body.line_no, p.sent[0].body.app_version], ["groups.js", 3, "0123456789ab"]);
  assert.throws(() => stamp("<head></head>", files, "x"), /crash alarm/);
  assert.deepEqual(plain(A.crashPlace("https://example.org/tuktuk/campus-core.js?x=1", 9, PAGE)), { file: "campus-core.js", line: 9 }); assert.deepEqual(plain(A.crashPlace("", 0, PAGE)), { file: "unknown", line: 0 });
});

test("a promise nobody caught is placed by its stack, in Chrome, Safari and Firefox", async () => {
  for (const stack of [`TypeError: x\n    at draw (${PAGE}:77:12)\n    at ${PAGE}:80:1`, `draw@${PAGE}:77:12\nmodule@${PAGE}:80:1`, `draw@${PAGE}#groups/${ID}:77:12`]) { const p = phone(); await p.reject({ name: "TypeError", message: "x is null", stack }); assert.equal(p.sent[0].body.line_no, 77); assert.ok(!JSON.stringify(p.sent).includes(ID)); }
});

test("each error once for a visit, ten a day, also when the app is opened again", async () => {
  const p = phone(); for (let i = 0; i < 5; i++) await p.error("a is not defined"); assert.equal(p.sent.length, 1);
  for (let i = 0; i < 40; i++) await p.error("a is not defined", 100 + i); assert.equal(p.sent.length, 10);
  const day = JSON.parse(p.m.get("pantnagar-app:v1:crash")); assert.equal(day.n, 10);
  const again = phone({ store: { crash: day } }); await again.error("b is not defined"); assert.equal(again.sent.length, 0); const next = phone({ store: { crash: { ...day, d: "Mon Jan 01 2024" } } }); await next.error("b is not defined"); assert.equal(next.sent.length, 1);
  const shut = phone({ blocked: true }); for (let i = 0; i < 40; i++) await shut.error("a is not defined", i + 1); assert.equal(shut.sent.length, 10, "a phone that keeps nothing");
});

test("quiet without internet, for things that are not a broken screen, and on a computer where somebody tries things out", async () => {
  const off = phone({ online: false }); await off.error("a is not defined"); assert.equal(off.sent.length, 0); off.nav.onLine = true; await off.error("a is not defined"); assert.equal(off.sent.length, 1);
  const p = phone(); await p.raw({ error: null, message: "Script error.", filename: "", lineno: 0 }); await p.raw({ error: null, message: "ResizeObserver loop completed with undelivered notifications.", filename: PAGE, lineno: 0 }); await p.error("x is not defined", 1, "chrome-extension://abc/x.js");
  for (const e of [{ name: "AbortError", message: "The play() request was interrupted" }, { message: "offline", offline: true }, { name: "TypeError", message: "Failed to fetch" }, { name: "TypeError", message: "Load failed" },
    ...["The network connection was lost.", "The Internet connection appears to be offline.", "The request timed out.", "Could not connect to the server.", "A server with the specified hostname could not be found.", "cancelled"].map((message) => ({ name: "TypeError", message }))]) await p.reject(e); assert.equal(p.sent.length, 0); await p.reject({ name: "TypeError", message: "cancelled is not a function", stack: "" }); assert.equal(p.sent.length, 1, "a real error with such a word");
  const here = { page: "http://localhost:8080/app/" }, real = phone(here); await real.error("x is not defined", 9, here.page); assert.equal(real.sent.length, 0); const own = phone({ ...here, config: "http://localhost:9000" }); await own.error("x is not defined", 9, here.page); assert.equal(own.sent.length, 1);
  const file = phone({ page: "file:///app/index.html" }); await file.error("x is not defined"); assert.equal(file.sent.length, 0);
});

test("the alarm never breaks the app: no database yet, no answer, odd errors", async () => {
  const old = phone({ server: () => ({ status: 404 }) }); await old.error("a is not defined"); await old.error("b is not defined"); assert.equal(old.sent.length, 1, "asks once a day");
  let loose = 0; const count = () => { loose++; }; process.on("unhandledRejection", count);
  const p = phone({ server: () => { throw new Error("down"); } }); await p.error("a is not defined"); await p.error("a is not defined"); assert.equal(p.sent.length, 1);
  for (const e of [undefined, null, 0, "", Symbol("x"), () => {}, { get stack() { throw new Error("no"); } }, Object.create(null), new Proxy({}, { get() { throw new Error("no"); } })]) await p.reject(e);
  await tick(); process.off("unhandledRejection", count); assert.equal(loose, 0);
});

test("it is the first script of the app", () => { assert.equal(/<script src="([^"]+)"/.exec(read("campus/app/index.html"))[1], "crash.js"); });

test("the database: nobody reads the table, only the app without a login writes, only the team sees the list", () => {
  assert.match(SQL, /alter table private\.crashes enable row level security/); assert.match(SQL, /revoke all on private\.crashes from public, anon, authenticated/); assert.doesNotMatch(SQL, /create policy|auth\.uid|profiles/);
  assert.match(SQL, /revoke all on function public\.crash_note\([^)]*\) from public, anon, authenticated;\r?\ngrant execute on function public\.crash_note\([^)]*\) to anon;/);
  assert.match(SQL, /if not private\.is_admin\(\) then raise exception 'not allowed'/); assert.match(SQL, /grant execute on function public\.crash_list\(\) to authenticated;/); assert.equal((SQL.match(/security definer set search_path = ''/g) || []).length, 2);
});

test("the team's list: the newest or the most frequent first", () => {
  const w = { window: {} }; w.window = w; vm.createContext(w); vm.runInContext(read("campus/app/team.js"), w); const B = w.CampusApp, l = [{ what: "a", times: 9, last_at: "2026-12-01T00:00:00Z" }, { what: "b", times: 2, last_at: "2026-12-20T00:00:00Z" }, { what: "c", times: 9, last_at: "2026-12-10T00:00:00Z" }], o = (by) => plain(B.crashOrder(l, by)).map((x) => x.what).join("");
  assert.equal(o("new"), "bca"); assert.equal(o("often"), "cab"); B.ago = (t) => t; assert.deepEqual(["now", "5 min", "2 h", "3 d", "3 Dec"].map((t) => B.crashWhen(t)), ["a moment ago", "5 min ago", "2 h ago", "3 d ago", "3 Dec"]);
});
test("errors of code that an iPhone browser puts into the page are not ours", async () => {
  const at = (line, file = "index.html") => ({ file, line }), e = (message) => ({ name: "TypeError", message });
  for (const m of ["Can't find variable: __gCrWeb", "Can't find variable: DarkReader", "Can't find variable: __firefox__", "undefined is not an object (evaluating 'window.__firefox__.reader')", "undefined is not an object (evaluating 'window.ethereum.emit')"]) assert.ok(A.crashForeign(e(m), "", at(40, "logic.js")), m);
  assert.ok(A.crashForeign(e("undefined is not an object (evaluating 'a.b')"), "", at(1))); assert.ok(A.crashForeign(null, "ReferenceError: Can't find variable: __gCrWeb", null));
  for (const [x, p] of [[e("undefined is not an object (evaluating 'a.b')"), at(2)], [e("x is not defined"), at(1, "logic.js")], [e("x is not defined"), at(0, "unknown")], [e("x is not defined"), null], [e("ethereum is not defined"), at(9)]]) assert.ok(!A.crashForeign(x, "", p), x.message);
  assert.match(read("campus/app/index.html").split("\n")[0].trim(), /^<!doctype html>$/i);
  const p = phone(); await p.error("x is not defined", 1, PAGE); await p.error("Can't find variable: __gCrWeb", 700, PAGE); assert.equal(p.sent.length, 0); await p.error("x is not defined", 700, PAGE); assert.equal(p.sent.length, 1);
});
