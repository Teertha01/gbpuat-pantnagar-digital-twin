/* The crash alarm: tells the team when a screen breaks on somebody's phone. It is loaded first and needs no other file, so it also
   works when one of them does not start. It sends the error's text, the file and line, the screen without an id, the app's version and
   the kind of browser, without the login. What a person typed or is called never goes along (A.crashText). Counted in the database
   (supabase/migrations/20261228_crash_alarm.sql); the team reads it under Dashboard (team.js). */
(() => {
  "use strict";
  const A = (window.CampusApp = window.CampusApp || {});
  // Filled in by tools/app_site.mjs, which puts all files into one page: the version, and the line on which each file begins.
  const VERSION = "__VERSION__", FILES = "__FILES__", KEY = "pantnagar-app:v1:crash", A_DAY = 10, CUT = "[...]";
  A.version = /^[0-9a-f]{12}$/.test(VERSION) ? VERSION : "dev";
  const str = (f) => { try { const v = f(); return typeof v === "string" ? v : ""; } catch { return ""; } };

  // --- What is sent -------------------------------------------------------------------------------------------------
  // Browsers put values into their messages: `"Asha Rawat"... is not valid JSON`. So nothing in quotes is kept, except the names of
  // our own code in the places where browsers write them. `own`: words that must not appear, whatever they look like.
  const CODE = /((?:\b(?:reading|setting|evaluating|execute|construct|property|read|set|on|access property))\s*)(['"`])([A-Za-z_$][\w$.[\]()]{0,60})\2/g;
  A.cleanText = (text, own = []) => {
    const kept = []; let s = String(text).slice(0, 1000).replace(/[^\x20-\x7e]+/g, CUT);
    for (const w of own) if (w && w.length > 2) s = s.replace(new RegExp(w.replace(/[^\w\s]/g, "\\$&"), "gi"), CUT);
    s = s.replace(/\b(can)'t\b/gi, "$1not").replace(/\b(is|are|was|do|does|did|has)n't\b/gi, "$1 not");   // an apostrophe is not a quote
    s = s.replace(/\bon (string|number|boolean) (['"`]).*$/, "on $1 " + CUT);   // Cannot create property 'x' on string 'what somebody typed'
    s = s.replace(CODE, (_, a, q, c) => a + "<" + (kept.push(c) - 1) + ">");
    const q = s.match(/["'`]/g); if (q) s = s.replace(q.length % 2 || String(text).length > 1000 ? /["'`].*$/ : /["'`].*["'`]/, CUT);   // from the first quote to the last one, because a value may hold quotes itself
    s = s.replace(/(operator to search for ).*$/, "$1" + CUT).replace(/(Cannot convert ).*( to )/, "$1" + CUT + "$2").replace(/(regular expression: ?).*$/i, "$1" + CUT).replace(/(URL constructor: ).*$/, "$1" + CUT);
    s = s.replace(/<(\d+)>/g, (m, i) => (kept[i] ? "'" + kept[i] + "'" : m));
    s = s.replace(/\b[a-z][a-z0-9+.-]*:\/\/\S*/gi, CUT).replace(/\S*@\S*/g, CUT).replace(/\S*%40\S*/g, CUT)   // addresses of pages and people
      .replace(/\b[0-9a-f]{8}-[0-9a-f-]{4,}/gi, CUT).replace(/\beyJ[\w.-]*/g, CUT).replace(/\bBearer\s+\S+/gi, CUT)   // ids and logins
      .replace(/\+?\d[\d\s().-]{5,}\d/g, CUT).replace(/\w*\d{4,}\w*/g, CUT)   // phone numbers, PINs, student numbers
      .replace(/[\w-]{41,}/g, CUT).replace(/[\w-]{20,}/g, (w) => (/\d/.test(w) ? CUT : w))
      .replace(/\b[A-Z][a-z]+(?: [A-Z][a-z]+)+\b/g, CUT);   // Two Words like a name
    return s.replace(/(?:\[\.\.\.\][\s,;:.]*){2,}/g, CUT + " ").replace(/\s+/g, " ").trim().slice(0, 200);
  };
  const KINDS = /^(?:Error|EvalError|RangeError|ReferenceError|SyntaxError|TypeError|URIError|AggregateError|InternalError|DOMException|[A-Z][A-Za-z]{2,30}Error)$/;
  A.crashText = (e, message = "", own = []) => {
    // Words of the server may repeat what was sent to it, so only its number is kept. The same for things that are not errors.
    const status = e && typeof e === "object" ? +e.status || 0 : 0; if (status) return `The server said ${Math.min(999, Math.round(status))}`;
    const name = str(() => e.name), m = str(() => e.message) || (e == null ? String(message) : "");
    if (!m) return KINDS.test(name) ? name : `Something was thrown that is not an error (${e === null ? "null" : typeof e})`;
    const s = A.cleanText(m.replace(/^Uncaught (?:\(in promise\) ?)?/, ""), own); return (KINDS.test(name) && s.indexOf(name) !== 0 ? name + ": " + s : s).slice(0, 200);
  };
  // The file and line. In the built app all files are one page; `files` ("logic.js:120,groups.js:300") says which one it was.
  A.crashPlace = (url, line, page, files = "") => {
    const cut = (u) => String(u || "").split(/[?#]/)[0], u = cut(url), n = Math.max(0, Math.min(999999, Math.round(+line) || 0)); if (!u) return { file: "unknown", line: 0 };
    const at = u === cut(page) || u === cut(page) + "index.html" || cut(page) === u + "index.html"; let hit = null;
    if (at) for (const x of files.split(",")) { const p = x.split(":"); if (+p[1] && +p[1] <= n) hit = p; }
    if (hit) return { file: hit[0], line: n - +hit[1] + 1 };
    const f = at ? "index.html" : u.split("/").pop(); return { file: /^[\w.-]{1,60}$/.test(f) && !/\d{4}/.test(f) ? f : "unknown", line: n };
  };
  // The first line of a stack that names a file: Chrome writes "at f (address:12:5)", Safari and Firefox "f@address:12:5".
  A.crashFrame = (stack) => { const m = /((?:https?|file|blob|[a-z-]*extension):\/\/[^\s()]*?):(\d+):\d+\)?\s*$/m.exec(String(stack || "")); return m ? [m[1], +m[2]] : ["", 0]; };
  // The same way as go() in app.js finds a screen. "groups/id" is one: what stands behind it is never sent. `has` comes from team.js.
  A.crashScreen = (hash, has) => { if (!has) return "start"; const p = String(hash || "").replace(/^#/, "").split("?")[0].split("/"), a = p[0], b = p[1]; if (!has(a) && !(b && has(a + "/id"))) return "home"; return b ? (has(a + "/" + b) ? a + "/" + b : has(a + "/id") ? a + "/id" : a) : a; };
  A.crashBrowser = (ua) => {
    const is = (r) => r.test(ua), v = (r) => { const m = r.exec(ua); return m ? " " + m[1].slice(0, 3) : ""; };
    const os = is(/iPhone|iPod/) ? "iPhone" : is(/iPad/) ? "iPad" : is(/Android/) ? "Android" : is(/Windows/) ? "Windows" : is(/Macintosh/) ? "Mac" : is(/Linux|CrOS/) ? "Linux" : "other";
    const b = is(/FBAN|FBAV|Instagram|WhatsApp|; wv\)/) ? "Inside an app" + v(/(?:Chrome|Version)\/(\d+)/) : is(/SamsungBrowser/) ? "Samsung" + v(/SamsungBrowser\/(\d+)/) : is(/OPR\/|OPT\/|OPiOS/) ? "Opera" + v(/(?:OPR|OPT|OPiOS)\/(\d+)/) : is(/Edg/) ? "Edge" + v(/Edg\w*\/(\d+)/)
      : is(/Firefox|FxiOS/) ? "Firefox" + v(/(?:Firefox|FxiOS)\/(\d+)/) : is(/CriOS|Chrome/) ? "Chrome" + v(/(?:CriOS|Chrome)\/(\d+)/) : is(/Safari/) ? "Safari" + v(/Version\/(\d+)/) : "Other";
    return b + ", " + os;
  };
  // Not a broken screen: no internet (iPhones have their own sentences for it), a video that was stopped, a refused permission, and code that is not ours and tells us nothing.
  // Browsers on iPhones (Chrome, Firefox, Brave) put their own code into every page; its errors name these, and look as if they stood on our first line.
  const FOREIGN = /\b(?:__gCrWeb|__firefox__|DarkReader|window\.ethereum)\b/;
  A.crashForeign = (e, message, at) => FOREIGN.test(str(() => e.message) || String(message || "")) || (!!at && at.file === "index.html" && at.line <= 1);   // the first line of our page holds no code
  A.crashIgnore = (e, message) => !!(e && e.offline) || /^(?:AbortError|NotAllowedError|NetworkError)$/.test(str(() => e.name)) || /^(?:Uncaught )?(?:Script error\.?$|ResizeObserver loop|(?:TypeError: )?(?:Failed to fetch|Load failed|NetworkError when|Failed to update a ServiceWorker|The network connection was lost|The Internet connection appears to be offline|The request timed out|Could not connect to the server|A server with the specified hostname could not be found|cancelled\.?$))/i.test(str(() => e.message) || String(message || ""));

  // --- Noticing and sending -----------------------------------------------------------------------------------------
  if (typeof document === "undefined") return;
  const seen = new Set(), today = () => new Date().toDateString(); let sent = 0, busy = false;
  const count = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && v.d === today() ? +v.n || 0 : 0; } catch { return 0; } };
  const note = (n) => { try { localStorage.setItem(KEY, JSON.stringify({ d: today(), n })); } catch { /* storage is blocked: the limit for one visit still holds */ } };
  // The person's own name and number, and everything that stands in a field right now: looked for in the text, only to take it out.
  const own = () => {
    const l = [], add = (v) => { v = String(v || "").trim(); if (v) l.push(v, ...v.split(/\s+/)); };
    try { for (const k of ["session", "profile"]) { const v = JSON.parse(localStorage.getItem("pantnagar-app:v1:" + k)) || {}; for (const f of ["name", "email", "uid", "id"]) add(v[f]); } } catch { /* nobody is logged in */ }
    try { for (const f of document.querySelectorAll("textarea, input:not([type=radio]):not([type=checkbox]):not([type=hidden])")) add(f.value); } catch { /* no fields */ }
    return l.sort((a, b) => b.length - a.length).slice(0, 400);
  };
  const local = (h) => /^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(h);
  const send = async (v) => {
    const c = await (await fetch("../tuktuk/config.json")).json(), to = String(c.supabaseUrl);
    if (local(location.hostname) ? !/^http:\/\/localhost(?::\d+)?$/.test(to) : !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(to)) return;   // trying things out on a computer never reaches the real server
    const r = await fetch(to + "/rest/v1/rpc/crash_note", { method: "POST", keepalive: true, credentials: "omit", referrerPolicy: "no-referrer", headers: { apikey: c.supabaseAnonKey, Authorization: "Bearer " + c.supabaseAnonKey, "Content-Type": "application/json" }, body: JSON.stringify(v) });
    if (r.status === 404) note(A_DAY);   // the database does not have the alarm yet: quiet until tomorrow
  };
  const notice = (e, message, url, line) => {
    if (busy) return; busy = true;
    try {
      if (!/^http/.test(location.protocol) || navigator.onLine === false || A.crashIgnore(e, message)) return;
      if (!url) { const f = A.crashFrame(str(() => e.stack)); url = f[0]; line = f[1]; }
      if (url && url.split("/").slice(0, 3).join("/") !== location.origin) return;   // an extension of the browser, or another site's code
      const at = A.crashPlace(url, line, location.href, FILES); if (A.crashForeign(e, message, url && at)) return;
      const words = A.crashText(e, message, own()), key = [words, at.file, at.line].join("|");
      const n = Math.max(sent, count()); if (!words || seen.has(key) || n >= A_DAY) return;
      seen.add(key); sent = n + 1; note(sent);
      send({ words, file_name: at.file, line_no: at.line, screen: A.crashScreen(location.hash, A.isScreen), app_version: A.version, browser: A.crashBrowser(navigator.userAgent) }).catch(() => {});
    } catch { /* the alarm itself must never break anything */ } finally { busy = false; }
  };
  addEventListener("error", (e) => notice(e.error, e.message, e.filename, e.lineno));
  addEventListener("unhandledrejection", (e) => notice(e.reason === undefined ? null : e.reason, "", "", 0));
})();
