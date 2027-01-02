// Checks the Pantnagar Campus app's storage and calculations without a browser: node --test tools/app.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { indexOf, readGuides } from "./guides.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const box = { crypto: globalThis.crypto, URLSearchParams };
box.window = box;
vm.createContext(box);
for (const f of ["logic.js", "groups.js", "ask.js", "who.js", "heritage.js", "sky.js", "weather.js", "find.js", "market.js", "wanted.js", "people.js", "talk.js", "cases.js", "gym.js", "hub.js", "chat.js", "safety.js", "shops.js", "usage.js", "ids.js", "barcode.js", "team.js", "watch.js", "outlines.js", "study.js", "guides.js", "studio.js", "learn.js", "quiz.js", "syllabus.js", "mindmap.js", "exams.js", "services.js", "surveys.js"]) vm.runInContext(fs.readFileSync(path.join(root, "campus/app", f), "utf8"), box);
const A = box.CampusApp;
const memory = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }; };
const plain = (v) => JSON.parse(JSON.stringify(v));
const place = { lat: 29.02, lng: 79.49, name: "Tagore Bhawan" };

test("records are saved, changed, removed, and survive damaged storage", () => {
  const s = memory(), db = A.createStore(s), id = A.newId("R");
  assert.ok(db.put("reports", { id, kind: "light", place, at: 5 }));
  assert.ok(db.put("reports", { ...db.get("reports", id), done: 9 }));
  assert.equal(db.all("reports").length, 1);
  assert.equal(db.get("reports", id).done, 9);
  db.remove("reports", id); assert.equal(db.all("reports").length, 0);
  s.m.set("pantnagar-app:v1:trees", "{broken"); assert.deepEqual(plain(db.all("trees")), []);
});
test("a failed write is reported", () => {
  const db = A.createStore({ getItem: () => null, setItem() { throw new Error("full"); } });
  assert.equal(db.put("trees", { id: "T-1234" }), false);
});
test("backup moves to another phone, never overwrites, and refuses other files", () => {
  const a = A.createStore(memory()), b = A.createStore(memory());
  a.put("trees", { id: "T-AAAA", species: "Neem", place }); a.put("reports", { id: "R-AAAA", kind: "waste", place });
  b.put("trees", { id: "T-AAAA", species: "Mango", place });
  assert.equal(b.restore(a.backup()), 1);
  assert.equal(b.get("trees", "T-AAAA").species, "Mango");
  assert.equal(b.restore(a.backup()), 0);
  for (const bad of ["", "[]", "{}", '{"app":"other"}']) assert.equal(b.restore(bad), null);
  assert.equal(b.restore('{"app":"pantnagar-campus","trees":[null,{"id":"<img>"},{"id":"T-BBBB","girth":"x","health":"??"}]}'), 1);
  assert.equal(b.get("trees", "T-BBBB").health, "Good"); assert.equal(b.get("trees", "T-BBBB").girth, null);
});
test("a tree tag carries the whole record and bad tags are refused", () => {
  const t = A.clean("trees", { id: "T-7K2QMN", species: "Neem (Azadirachta indica)", girth: 142, height: 11.5, health: "Fair", place, at: 1766000000000 });
  const r = A.readTag(new URLSearchParams(A.tagHash(t).split("?")[1]));
  for (const k of ["id", "species", "girth", "height", "health", "at"]) assert.equal(r[k], t[k]);
  assert.ok(Math.abs(r.place.lat - place.lat) < 1e-5);
  assert.equal(A.readTag(new URLSearchParams("s=Neem")), null);
  assert.equal(A.readTag(new URLSearchParams("i=T-1234&a=999&o=79")).place.lat, 90);
});
test("CSV cells cannot run as formulas, and quotes survive", () => {
  const out = A.csv([{ a: '=HYPERLINK("x")', b: 'say "hi", ok', c: -4.5 }], [["a", (r) => r.a], ["b", (r) => r.b], ["c", (r) => r.c]]);
  assert.equal(out, '\ufeffa,b,c\r\n"\'=HYPERLINK(""x"")","say ""hi"", ok",-4.5\r\n');
});
test("food: waste per person and the next amount to cook", () => {
  const m = (o) => A.clean("meals", { id: "F-1234", day: "2026-12-20", meal: "Lunch", mess: "A", people: 200, cooked: 100, left: 12, plate: 8, ...o });
  const s = A.foodStats([m(), m({ people: 100, cooked: 50, left: 6, plate: 4 })]);
  assert.equal(s.gramsEach, 100); assert.equal(s.share, 0.2);
  assert.ok(Math.abs(A.cookFor([m()], 300) - 0.44 * 300 * 1.05) < 1e-9);
  assert.equal(A.foodStats([]), null);
  for (const bad of [{ people: 0 - 0, cooked: "" }, { left: 90, plate: 20 }, { day: "today" }, { people: "" }]) assert.equal(m(bad), null);
});
test("water: reuse is capped by what is treated and by what is needed", () => {
  const r = A.water({ people: 100, perPerson: 100, greyShare: 50, recover: 80, flush: 30, garden: 0, gardenRate: 0 });
  assert.equal(r.used, 10000); assert.equal(r.treated, 4000); assert.equal(r.reused, 3000); assert.equal(r.saved, 0.3); assert.equal(r.tank, 3); assert.equal(r.year, 1095);
  assert.equal(A.water({ people: 100, perPerson: 100, greyShare: 10, recover: 50, flush: 30, garden: 0 }).reused, 500);
  assert.equal(A.water({ people: 0, garden: 0 }).saved, 0);
});
test("no dues is complete only when every office has cleared", () => {
  const d = (...st) => A.duesState(A.clean("dues", { id: "D-1234", steps: st.map((state, i) => ({ office: "O" + i, state })) }));
  assert.equal(d("clear", "waiting").all, false); assert.equal(d("clear", "held").held, 1); assert.equal(d("clear", "clear").all, true); assert.equal(d().all, false);
});
test("GeoJSON has longitude first and only records with a place", () => {
  const g = JSON.parse(A.geojson([{ id: "a", place }, { id: "b", place: null }]));
  assert.equal(g.features.length, 1); assert.deepEqual(g.features[0].geometry.coordinates, [79.49, 29.02]);
});
test("exam data is complete, in range and holds no student IDs, rooms or teachers", () => {
  const E = box.CAMPUS_EXAMS;
  assert.equal(E.rows.length, 668);
  for (const [code, name, date, meeting] of E.rows) {
    assert.match(code, /^[A-Z][A-Z0-9/]+$/); assert.ok(name.length > 3 && !/Deptt|\bDr\b|\d{5}/.test(name), name);
    assert.ok(date >= "2026-12-28" && date <= "2027-01-13" && new Date(date).getUTCDay() !== 0 && E.times[meeting], code + date);
  }
});
test("exams are found by code however it is typed, and by name", () => {
  const R = box.CAMPUS_EXAMS.rows, first = (q) => A.findExams(R, q)[0];
  for (const q of ["TME322", "tme 322", "TME-322"]) assert.deepEqual([...first(q)], ["TME322", "Kinematics of Machines", "2026-12-29", 1]);
  assert.equal(first("kinematics machines")[0], "TME322");
  assert.equal(first("BBC218")[0], "AGP218/BBC218");
  assert.equal(A.findExams(R, "t").length, 0); assert.equal(A.findExams(R, "zzzz").length, 0);
  assert.equal(A.myExams(R, ["TIT308"]).length, 2);
  const mine = A.myExams(R, ["TME416", "AECN202", "TIT308"]).map((r) => r[2]); assert.deepEqual([...mine], [...mine].sort());
});
test("services link only to known official sites over https, and phone numbers are numbers", () => {
  const V = box.CAMPUS_SERVICES, hosts = new Set(["gbpuat.ac.in", "ifmspantnagar.org", "auams.gbpuat.org.in", "www.gbpuat-tech.ac.in", "nad.digilocker.gov.in", "scholarships.gov.in", "www.onos.gov.in", "krishikosh.egranth.ac.in", "shodhganga.inflibnet.ac.in"]);
  for (const [, , u] of [...V.papers, ...V.study, ...V.library, ...V.help, ...V.fees.more, ["", "", V.fees.pay], ["", "", V.fees.steps]]) { const x = new URL(u); assert.ok(x.protocol === "https:" && hosts.has(x.host), u); }
  for (const [, , n] of [...V.urgent, ...V.phones]) assert.match(n, /^(112|\+?\d{10,13})$/);
});
test("groups follow from who a student is, and are not made twice", () => {
  const me = A.cleanMe({ name: "Demo", college: "Basic Sciences & Humanities", programme: "B.Tech Biotechnology", from: "2023", to: "2027", department: "Molecular Biology & Genetic Engineering", hostel: "Tagore Bhawan", lab: "Lab 1", societies: "Dance\n\nQuiz" });
  const g = A.groupsFor(me);
  assert.deepEqual(plain(g.map((x) => x.type)), ["class", "department", "lab", "college", "hostel", "society", "society"]);
  assert.equal(g[0].name, "B.Tech Biotechnology 2023–27");
  assert.equal(A.missingGroups(me, [{ type: "hostel", name: "tagore bhawan" }]).length, 6);
  assert.equal(A.missingGroups(me, g).length, 0);
  assert.equal(A.cleanMe({ name: " " }), null);
});
test("a student never gets the staff room or another student's complaint, at any kind of group", () => {
  for (const t of Object.keys(A.TYPES)) { assert.ok(!A.rooms(t, 1).includes("staff")); assert.ok(A.rooms(t, 2).includes("staff") && A.rooms(t, 3).includes("staff")); assert.deepEqual(plain(A.rooms(t, 0)), ["posts"]); }
  const c = { room: "complaints", by: "Asha" };
  assert.equal(A.seesItem(c, 1, "Asha"), true); assert.equal(A.seesItem(c, 1, "Ravi"), false); assert.equal(A.seesItem(c, 2, "Warden"), true);
  assert.equal(A.seesItem({ room: "staff", by: "Asha" }, 1, "Asha"), false);
  assert.equal(A.mayWrite("posts", 1), false); assert.equal(A.mayWrite("complaints", 1), true); assert.equal(A.mayWrite("roll", 1), false);
});
test("attendance counts and task states", () => {
  const db = A.createStore(memory());
  db.put("rolls", { id: "L-1111", group: "G-1111", day: "2026-12-23", names: ["A", "B"], present: ["A", "Z"] }); db.put("rolls", { id: "L-2222", group: "G-1111", day: "2026-12-24", names: ["A", "B", "C"], present: ["A", "B"] });
  assert.deepEqual(plain(A.presence(db.all("rolls"))), [{ name: "A", here: 2, of: 2 }, { name: "B", here: 1, of: 2 }, { name: "C", here: 0, of: 1 }]);
  assert.deepEqual(["todo", "doing", "done"].map(A.nextState), ["doing", "done", "todo"]);
  assert.equal(A.dueTasks([{ state: "todo", due: "2026-12-22" }, { state: "done", due: "2026-12-22" }, { state: "todo", due: "" }, { state: "doing", due: "2026-12-25" }], "2026-12-23").length, 1);
  assert.equal(db.put("tasks", { id: "K-1111", title: "x" }), false);
});
test("sign-in: only university addresses count, and only the right people confirm a student", () => {
  assert.equal(A.uniEmail(" 12345@GBPUAT.ac.in "), "12345@gbpuat.ac.in"); assert.equal(A.uniEmail("a.b@gbpuat-tech.ac.in"), "a.b@gbpuat-tech.ac.in");
  for (const e of ["a@gmail.com", "x@gbpuat.ac.in.evil.com", "x@evilgbpuat.ac.in", "x@y@gbpuat.ac.in", ""]) assert.equal(A.uniEmail(e), "");
  assert.deepEqual([1, 1.5, 2, 3].map((l) => A.mayConfirm("hostel", l)), [false, true, true, true]);
  assert.deepEqual([1, 2, 3].map((l) => A.mayConfirm("class", l)), [false, false, true]);
  assert.equal(A.mayConfirm("society", 3), false);
  assert.ok(!A.rooms("hostel", 1.5).includes("staff") && !A.seesItem({ room: "complaints", by: "Asha" }, 1.5, "Counsellor"));
  const me = A.cleanMe({ name: "Asha" });
  assert.equal(A.isIn(me, []), false); assert.equal(A.isIn(me, [{ mine: true, state: "waiting" }]), false); assert.equal(A.isIn(me, [{ mine: false, state: "approved" }]), false);
  assert.equal(A.isIn(me, [{ mine: true, state: "approved" }]), true); assert.equal(A.isIn(A.cleanMe({ name: "Asha", email: "1234@gbpuat.ac.in" }), []), true);
});
test("asks: repeats are caught, unrelated ones are not", () => {
  const L = [{ title: "Can anyone build a sanitary napkin dispensing machine for Mandakini Bhawan?" }, { title: "Can anybody give a blanket to a stray dog?" }, { title: "Is the reading room open on Sunday?" }], s = (t) => plain(A.similarAsks(L, t).map((x) => L.indexOf(x)));
  assert.deepEqual(s("Need sanitary napkins machine in Mandakini bhavan"), [0]);
  assert.deepEqual(s("old blankets for stray dogs"), [1]);
  assert.deepEqual(s("Can anyone help me"), []); assert.deepEqual(s("machine learning notes"), []); assert.deepEqual(s(""), []);
});
test("asks: closing needs an answer, order and search work, anonymous stores no name", () => {
  const db = A.createStore(memory()), put = (o) => db.put("asks", { id: A.newId("A"), at: 1, title: "x", ...o });
  put({ title: "Old", at: 1, same: 9 }); put({ title: "New", at: 5 }); put({ title: "Lab coat", at: 3, state: "solved", answer: "Ask the store room" }); put({ title: "No answer", at: 2, state: "solved" }); assert.equal(put({ title: "  " }), false);
  assert.deepEqual(plain(A.askList(db.all("asks"), "open").map((x) => x.title)), ["Old", "New", "No answer"]);
  assert.deepEqual(plain(A.askList(db.all("asks"), "solved", "store").map((x) => x.title)), ["Lab coat"]);
  assert.equal(A.askList(db.all("asks"), "open", "zebra").length, 0);
  put({ title: "Secret", by: "" }); assert.equal(db.all("asks").find((x) => x.title === "Secret").by, "");
});

test("a pasted outline becomes units and topics, also when copied from a PDF with broken lines", () => {
  const p = (s) => plain(A.parseOutline(s));
  assert.deepEqual(p("Unit 1: Basics\nClassification, active site (shape, charge), cofactors\n\nUnit II - Kinetics\nMichaelis-Menten\nInhibition"), [
    { name: "Unit 1: Basics", topics: ["Classification", "active site (shape, charge)", "cofactors"] }, { name: "Unit II: Kinetics", topics: ["Michaelis-Menten", "Inhibition"] }]);
  assert.deepEqual(p("Structure of DNA, forms of\nDNA, replication in pro-\nkaryotes, repair"), [{ name: "Topics", topics: ["Structure of DNA", "forms of DNA", "replication in prokaryotes", "repair"] }]);
  assert.equal(p("UNIT-I: Cells: membrane, nucleus UNIT-II: Genes: operon, codon").length, 2);
  assert.deepEqual(p("  \n , "), []);
});
test("an outline survives a link, loses what was studied, and a broken link gives nothing", () => {
  const o = A.clean("outlines", { id: "O-222222", code: "AGP218/BBC218", units: [{ name: "A & B", topics: ["x=1", "<b>y"] }], done: ["x=1", "gone"] });
  assert.deepEqual(plain(o.done), ["x=1"]);
  const back = A.readOutline(new URLSearchParams(A.outlineHash(o).split("?")[1]));
  assert.deepEqual(plain(back), { code: "AGP218/BBC218", units: [{ name: "A & B", topics: ["x=1", "<b>y"] }] });
  for (const q of ["", "c=BMB311&o=[", "c=BMB311&o=5", "c=<x>&o=[[\"a\",\"b\"]]"]) assert.equal(A.readOutline(new URLSearchParams(q)), null);
});
test("pace and cards respect the exam date", () => {
  const o = { units: [{ name: "u", topics: ["a", "b", "c", "d", "e", "f", "g", "h"] }], done: [] };
  assert.equal(A.pace(o, "2026-12-23", "2026-12-28").perDay, 2);
  assert.equal(A.pace(o, "2026-12-27", "2026-12-28").perDay, 8);
  assert.equal(A.pace(o, "2026-12-28", "2026-12-28").perDay, null);
  assert.deepEqual(plain(A.nextCard({ box: 3 }, true, "2026-12-23", "2026-12-28")), { box: 4, due: "2026-12-27" });
  assert.deepEqual(plain(A.nextCard({ box: 3 }, false, "2026-12-23", "2026-12-28")), { box: 0, due: "2026-12-23" });
  assert.deepEqual(plain(A.nextCard(null, true, "2026-12-31", null)), { box: 1, due: "2027-01-01" });
});
test("starter decks point at real exam courses and have unique, storable cards", () => {
  const codes = new Set(box.CAMPUS_EXAMS.rows.map((r) => r[0])), ids = new Set();
  for (const d of A.DECKS) { for (const c of d.codes) assert.ok(codes.has(c), c); for (const c of d.cards) { assert.ok(c.q && c.a && c.why && c.trap && !ids.has(c.id)); ids.add(c.id); assert.ok(A.clean("marks", { id: c.id, code: d.codes[0], box: 1, due: "2026-12-24" })); } }
  assert.ok(box.CAMPUS_EXAMS.rows.every((r) => A.okCode(r[0])));
});

test("published outlines are for courses in the exam list, survive cleaning whole, and every deck has one", () => {
  const codes = new Set(box.CAMPUS_EXAMS.rows.map((r) => r[0]));
  assert.equal(Object.keys(A.OUTLINES).length, 12);
  for (const [code, units] of Object.entries(A.OUTLINES)) { assert.ok(codes.has(code), code); assert.deepEqual(plain(A.clean("outlines", { id: "official-outline", code, units, done: [] }).units), plain(units)); }
  for (const d of A.DECKS) assert.ok(A.OUTLINES[d.codes[0]], d.codes[0]);
});

test("no dues: a hold keeps its reason, telling the office does not clear it, and a change takes the certificate back", () => {
  let d = A.clean("dues", { id: "D-222222", name: "A", prog: "phd", final: 5, steps: A.DUES.phd[1].map((office) => ({ office, state: "clear" })) });
  assert.equal(d.steps.length, 10); assert.equal(d.final, 5);
  d = A.clean("dues", A.duesSet(d, 8, "held", "2 books not returned"));
  assert.equal(d.final, 0); assert.equal(d.steps[8].why, "2 books not returned"); assert.equal(A.duesState(d).all, false);
  d = A.clean("dues", A.duesTold(d, 8)); assert.equal(d.steps[8].told, true); assert.equal(d.steps[8].state, "held");
  d = A.clean("dues", A.duesSet(d, 8, "clear")); assert.equal(d.steps[8].told, false); assert.equal(d.steps[8].why, ""); assert.ok(A.duesState(d).all);
  assert.equal(A.clean("dues", { id: "D-333333", prog: "x", steps: [] }).prog, "phd");
});

test("market: an offer survives its link without the photo, phone numbers are caught, a bad link gives nothing", () => {
  const o = A.clean("offers", { id: "M-222222", at: 7, kind: "product", title: "Drafter <b>", by: "Asha", price: "350", unit: "all", place: "Library", note: "a & b", photo: "data:image/jpeg;base64,AAAA" });
  assert.equal(o.photo.length > 0, true); const back = A.readOffer(new URLSearchParams(A.offerHash(o).split("?")[1]));
  assert.deepEqual(plain({ ...back, id: o.id }), plain({ ...o, photo: "" }));
  assert.equal(A.clean("offers", { ...plain(o), photo: "javascript:1" }).photo, "");
  assert.equal(A.priceText(o), "₹350"); assert.equal(A.priceText({ price: null }), "Price in chat"); assert.equal(A.priceText({ price: 0 }), "Free");
  for (const p of ["call 9876543210", "+91 98765 43210", "98765-43210"]) assert.ok(A.hasPhone(p), p);
  for (const p of ["₹350, 200 g, 2026", "B.Tech 2023-27", "1234567890123"]) assert.ok(!A.hasPhone(p), p);
  assert.equal(A.readOffer(new URLSearchParams("t=x")), null);
  assert.equal(A.findOffers(A.OFFER_EXAMPLES.map((e) => A.clean("offers", e)), "skill", "guitar").length, 1);
});

test("market and asks: an ask finds offers that fit, not unrelated, closed or own ones", () => {
  const o = (title, more = {}) => ({ title, note: "", kind: "service", open: true, mine: false, at: 1, ...more });
  const all = [o("3D printing from your file"), o("Guitar for beginners"), o("Printing notes", { open: false }), o("Printing cards", { mine: true })];
  assert.deepEqual(plain(A.fitOffers(all, "Where can I print at night?").map((x) => x.title)), ["3D printing from your file"]);
  assert.equal(A.fitOffers(all, "Need a blanket for a dog").length, 0);
});

test("who you are: each kind of person is asked the right things", () => {
  const w = (r, v) => A.readWho(r, v, 2026);
  assert.match(w("student", { college: "Technology", year: "3rd year" }).error, /degree/i);
  assert.match(w("student", { degree: "B.Tech", college: "Technology", year: "3rd year" }).error, /branch/i);
  assert.equal(w("alumni", { degree: "B.Tech", college: "Technology", to_year: "1998" }).profile.year, "Class of 1998");
  assert.match(w("alumni", { degree: "B.Tech", college: "Technology", to_year: "98" }).error, /between/);
  assert.match(w("retired", { college: "Technology", department: "Physics", from_year: "2001", to_year: "1980" }).error, /first year/);
  assert.equal(w("student", { degree: "B.Tech", department: "Biotechnology", year: "4th year" }).profile.college, "Basic Sciences and Humanities");
  assert.ok(A.deptGroups("B.Tech")[0][1].includes("Food Technology")); assert.equal(w("student", { degree: "B.Tech", department: "Food Technology", year: "1st year" }).profile.college, "Agriculture");
  assert.equal(w("student", { degree: "B.V.Sc. & A.H.", year: "1st year" }).profile.college, "Veterinary and Animal Sciences");
  assert.match(w("student", { degree: "Ph.D.", department: A.OTHER, department_other: "Seed Science", year: "1st year" }).error, /college/);
  assert.equal(w("student", { degree: "Ph.D.", department: A.OTHER, department_other: "Seed Science", college: "Agriculture", year: "1st year" }).profile.department, "Seed Science");
  assert.equal(w("teacher", { department: "Physics", seen_as: "private" }).profile.seen_as, "private");
  for (const d of A.DEGREES) for (const [, l] of A.deptGroups(d)) for (const x of l) assert.ok(A.UNI.includes(A.collegeFor(d, x)), d + x);
  assert.equal(w("staff", { department: "Library" }).profile.college, "University office");
  assert.ok(w("boss", {}).error);
  for (const r of Object.keys(A.ROLES)) assert.ok(A.ROLES[r][0].length <= 20, "fits the year column");
});
test("old Kumaon: every design has a border and a source", () => {
  assert.equal(A.OLD.length, 4);
  for (const o of A.OLD) { assert.ok(A.BAND[o.band]); assert.ok(o.src.length && o.src.every(([, u]) => u.startsWith("https://"))); }
  for (const k of ["groups", "market", "hostels", "exams", "anything"]) assert.ok(A.BAND[A.bandOf(k)], k);
});
test("colleges: every one has a dean, and every department can be found and opened", () => {
  for (const c of A.SCHOOLS) { assert.ok(A.OFFICERS[c.dean], c.title); assert.ok(A.UNI.includes(c.name)); assert.equal(new Set(c.depts.map((d) => A.nameSlug(d[0]))).size, c.depts.length); }
  assert.equal(A.find(A.collegeIndex(), "plant patho")[0].h, "#colleges/agriculture?d=plant-pathology");
});
test("surveys: bad ones are refused in words, answers are counted, odd answers do no harm", () => {
  const d = { title: "Exam week", qs: [{ t: "How was it?", k: "stars" }, { t: "Which?", k: "many", o: "A\nB\nB\n" }, { t: "Say more", k: "text" }], roles: ["student"], college: "" };
  const { survey: v } = A.cleanSurvey(d); assert.deepEqual(plain(v.questions[1].o), ["A", "B"]); assert.deepEqual(plain(v.audience), { roles: ["student"] });
  assert.match(A.cleanSurvey({ ...d, qs: [{ t: "One?", k: "one", o: "only" }] }).error, /two answers/); assert.ok(A.cleanSurvey({ ...d, title: "" }).error); assert.ok(A.cleanSurvey({ ...d, qs: [] }).error);
  const rows = [{ name: "X", answers: ["4", ["A", "A", "B"], "good"] }, { name: "Y", answers: ["2", ["Z"], ""] }, { name: "Z", answers: { a: 1 } }];
  assert.equal(A.tally(v.questions[0], 0, rows).avg, "3.0"); assert.deepEqual(plain(A.tally(v.questions[1], 1, rows).bars), [{ o: "A", n: 1 }, { o: "B", n: 1 }]); assert.equal(A.tally(v.questions[2], 2, rows).texts.length, 1);
  assert.equal(A.audienceText({}), "everybody"); assert.equal(A.audienceText({ roles: ["alumni"], college: "Technology" }), "alumni in Technology"); assert.equal(A.audienceText({ market: true }), "people who use Campus Market");
});
test("hostels: every one has a warden who can be called and a chief warden", () => {
  assert.equal(new Set(A.HOSTELS.map((h) => h.id)).size, 25);
  for (const h of A.HOSTELS) { assert.match(h.phone, /^\+91[6-9]\d{9}$/, h.name); assert.ok(A.OFFICERS[h.chief], h.name); assert.ok(!h.mail || /^(warden|pantbhawan)/.test(h.mail), h.name); }
  assert.equal(A.find(A.hostelIndex(), "tagor")[0].h, "#hostels/tagore");
  assert.equal(A.find(A.hostelIndex(), "warden tagore")[0].t, "Tagore Bhawan");
});
test("sky: the sun over Pantnagar rises, stands and sets when it should", () => {
  const at = (h, m) => A.sun(Date.UTC(2026, 11, 23, h - 5, m - 30));
  assert.ok(at(6, 50).alt < -1 && at(6, 50).up); assert.ok(at(7, 20).alt > 0); assert.ok(Math.abs(at(12, 12).alt - 37.5) < 1); assert.ok(at(17, 35).alt < 0 && !at(17, 35).up); assert.ok(at(23, 0).alt < -50);
  for (const alt of [-90, -14, -3, 0, 12, 85]) assert.ok(A.skyColours(alt).every((c) => /^#[0-9a-f]{6}$/.test(c)));
});

test("search: finds by any word, in Hindi too, best match first", () => {
  const first = (q) => (A.find(A.SCREENS, q)[0] || {}).h;
  assert.equal(first("exam"), "#exams"); assert.equal(first("फीस"), "#fees"); assert.equal(first("pay fee"), "#fees"); assert.equal(first("tuk"), "../tuktuk/#student"); assert.equal(first("wi-fi"), "#report"); assert.equal(first("log out"), "#me");
  assert.equal(A.find(A.SCREENS, "zebra").length, 0); assert.equal(A.find(A.SCREENS, "  ").length, 0);
});

test("phone: numbers become one form, easy PINs are refused, the number reads well again", () => {
  for (const v of ["9876543210", "+91 98765 43210", "09876543210", "919876543210", "98765-43210"]) assert.equal(A.phone(v), "919876543210");
  for (const v of ["12345", "5876543210", "98765432101", "a@b.co", ""]) assert.equal(A.phone(v), "");
  assert.equal(A.loginId("98765 43210"), "919876543210@phone.pantnagar.invalid"); assert.equal(A.loginId(" Asha@X.in "), "asha@x.in"); assert.equal(A.showId("919876543210@phone.pantnagar.invalid"), "+91 98765 43210"); assert.equal(A.showId("a@b.co"), "a@b.co");
  for (const bad of ["12345", "123456", "654321", "111111", "121212", "543210", "987654"]) assert.ok(A.weak(bad, "9876543210"), bad);
  assert.equal(A.weak("482913", "9876543210"), ""); assert.ok(A.weak("482913", "a@b.co")); assert.ok(A.weak("password1", "a@b.co")); assert.equal(A.weak("mango-tree-7", "a@b.co"), "");
});

test("exam calendar: right hours in India and an alarm the evening before", () => {
  const c = A.examCalendar([["TME322", "Machines, Kinematics", "2026-12-29", 1], ["X1", "Late", "2027-01-02", 2]], Date.UTC(2026, 11, 23));
  assert.ok(c.includes("DTSTART:20261229T033000Z") && c.includes("DTEND:20261229T063000Z") && c.includes("DTSTART:20270102T083000Z"));
  assert.ok(c.includes("TRIGGER;VALUE=DATE-TIME:20261228T140000Z") && c.includes("SUMMARY:Exam: Machines\\, Kinematics")); assert.equal(c.split("BEGIN:VEVENT").length, 3);
});

test("demo offers: every one has a photo with its licence, a team with a page, and what they need", () => {
  const kinds = new Set();
  for (const [id, d] of Object.entries(A.DEMO_SERVICES)) {
    kinds.add(d.kind); assert.ok(id.startsWith("demo-") && d.title && d.price && d.what && d.needs.length > 1, id);
    assert.ok(fs.existsSync(new URL(`../campus/app/demo-${d.pic}.webp`, import.meta.url)), d.pic);
    const [who, page, [, terms]] = A.DEMO_PHOTOS[d.pic]; assert.ok(who); assert.match(page, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/); assert.match(terms, /^https:\/\/creativecommons\.org\/licenses\/by/);
    for (const k of d.team) { const p = A.DEMO_PEOPLE[k]; assert.ok(p && p.line && p.skills.length && p.good.length && p.did.length && A.DEMO_PHOTOS[p.pic], k); }
  }
  assert.equal(kinds.size, 3);
});

test("installing: only Google Chrome counts as Chrome, and only screens travel in the link", () => {
  const w = (x) => `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) ${x}`;
  assert.ok(A.isChrome(w("Chrome/140.0.0.0 Mobile Safari/537.36")));
  for (const x of ["SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36", "Chrome/140.0.0.0 Mobile Safari/537.36 EdgA/140.0.0.0", "Chrome/140.0.0.0 Mobile Safari/537.36 OPR/90.0.0.0", "Version/4.0 Chrome/123 Mobile Safari/537.36 XiaoMi/MiuiBrowser/14.1", "Version/4.0 Chrome/112 Mobile Safari/537.36 VivoBrowser/12.1", "Version/4.0 Chrome/115 Mobile Safari/537.36 HeyTapBrowser/45.1", "Version/4.0 Chrome/100 UCBrowser/15.0 Mobile Safari/537.36", "Version/4.0 Chrome/140 Mobile Safari/537.36 Instagram 300"]) assert.ok(!A.isChrome(w(x)), x);
  assert.ok(!A.isChrome("Mozilla/5.0 (Android 14; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0"));
  assert.ok(A.goodScreen("join/alumni")); for (const x of ["", "javascript:1", "a?b", "<b>", "x".repeat(91)]) assert.ok(!A.goodScreen(x), x);
});

test("talk: only Pantnagar with a place and a year, only known links, and no place hidden in a video", () => {
  const r = (v, n = 0) => plain(A.readTalk(v, n, 2026));
  assert.deepEqual(r({ words: " Hello " }), { post: { words: "Hello", url: "", place: "", year: null } });
  for (const [v, n, w] of [[{ words: "" }, 0, /link/], [{ words: "call 98765 43210" }, 0, /phone/], [{ link: "https://evil.example/x" }, 0, /Instagram/], [{ words: "x" }, 1, /where/], [{ spot: "Library", taken: "1890" }, 1, /1960/], [{ spot: "Library", taken: "2027" }, 1, /2026/]]) assert.match(r(v, n).error, w);
  assert.equal(r({ spot: "__other", other: "Nagla", taken: "1998" }, 2).post.place, "Nagla");
  assert.equal(A.embed("https://www.instagram.com/reel/Cabc123_x/?igsh=1"), "https://www.instagram.com/reel/Cabc123_x/embed/"); assert.equal(A.embed("https://instagram.com/teertha/p/Cabc12345/"), "https://www.instagram.com/p/Cabc12345/embed/");
  assert.equal(A.embed("https://youtu.be/dQw4w9WgXcQ?t=3"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?playsinline=1"); assert.equal(A.embed("https://www.facebook.com/x/videos/1"), "");
  const b = new TextEncoder().encode("....xyz+29.0222+079.4908/ end"), n = b.length; assert.equal(A.blankPlace(b), 1); assert.equal(new TextDecoder().decode(b), "....xyz+00.0000+000.0000/ end"); assert.equal(b.length, n);
  assert.equal(A.ago(1000, 1000 + 3 * 36e5), "3 h"); assert.ok(A.WHATSNEW.items.length < 6);
});

test("videos, reels and clubs: every address is well formed and listed once", () => {
  const ids = [...A.WATCH, ...A.SHORTS].map((v) => v[0]); assert.equal(new Set(ids).size, ids.length); for (const id of ids) assert.match(id, /^[\w-]{11}$/);
  for (const v of A.WATCH) { assert.equal(v.length, 6); assert.match(v[3], /^20\d\d(-\d\d)?$/); assert.match(v[4], /^\d+(:\d\d| min)$/); }
  for (const [u, n, s] of A.CLUBS) { assert.match(u, /^[a-z0-9_.]{3,30}$/); assert.ok(n && s); }
  const now = new Date(2026, 11, 24); assert.equal(A.since("2026-05", now), "7 months ago"); assert.equal(A.since("2022", now), "4 years ago"); assert.equal(A.since("2026-12", now), "This month"); assert.equal(A.since("2025-11", now), "1 year ago");
});

test("wanted: what is typed becomes an offer, and prices read well", () => {
  assert.equal(A.wantTitle("i want a shoe prototype"), "shoe prototype"); assert.equal(A.wantTitle("need"), "need");
  assert.ok(A.readBid({ price: "", days: "3" }).error); assert.ok(A.readBid({ price: "-1", days: "3" }).error); assert.ok(A.readBid({ price: "10", days: "0" }).error); assert.ok(A.readBid({ price: "10", days: "2.5" }).error);
  const { bid } = A.readBid({ price: "800.5", days: "5", note: " In TPU " }); assert.equal(bid.price, 800.5); assert.equal(bid.days, 5); assert.equal(bid.note, "In TPU");
  assert.equal(A.bidText({ price: "1200", days: 1 }), "₹1,200, in 1 day"); assert.equal(A.bidText({ price: 0, days: 3 }), "Free, in 3 days");
  assert.equal(A.priceText({ kind: "want", price: 1500 }), "Up to ₹1,500"); assert.equal(A.priceText({ kind: "want", price: null }), "Name your price"); assert.equal(A.priceText({ kind: "product", price: null }), "Price in chat");
  assert.equal(A.find(A.SCREENS, "prototype")[0].h, "#wanted/new"); assert.equal(A.find(A.SCREENS, "bid")[0].h, "#wanted"); assert.equal(A.offersN(1), "1 offer");
});

test("no function of the shared data is defined twice", () => {
  const names = [...fs.readFileSync(path.join(root, "campus/app/cloud.js"), "utf8").matchAll(/\bC\.(\w+) = (?:async )?\(/g)].map((m) => m[1]);
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});

test("older iPhones can read every file: no look-behind in patterns", () => {
  const dir = path.join(root, "campus/app"); for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".js"))) assert.ok(!/\(\?<[=!]/.test(fs.readFileSync(path.join(dir, f), "utf8")), f);
  for (const t of ["call 9876543210", "+91 98765 43210", "919876543210", "0-98765-43210"]) assert.ok(A.hasPhone(t), t); for (const t of ["2026 2027", "code 129876543210", "₹1500"]) assert.ok(!A.hasPhone(t), t);
});

test("study guides: in the exam list, list up to date, every question has one right answer, the plan holds every topic once", () => {
  const gs = readGuides(root), codes = new Set(box.CAMPUS_EXAMS.rows.map((r) => r[0]));
  assert.equal(fs.readFileSync(path.join(root, "campus/app/guides.js"), "utf8"), indexOf(gs), "run node tools/guides.mjs");
  for (const g of gs) {
    assert.ok(codes.has(g.code), g.code); const names = g.units.flatMap((u) => u.topics.map((t) => t.t)); assert.equal(new Set(names).size, names.length, g.code + " repeats a topic name");
    const units = A.GUIDES[g.code].units; assert.deepEqual(plain(A.clean("outlines", { id: "official-outline", code: g.code, units, done: [] }).units), plain(units));
    for (const q of g.quiz) assert.equal(new Set(q.slice(1, 5)).size, 4, q[0]);
    assert.ok(g.cards.length >= 8 && g.quiz.length >= 10 && g.links.length >= 2, g.code);
    for (const from of ["2026-12-25", "2026-12-28", "2027-01-04"]) for (const to of ["2027-01-04", "2027-01-05"]) { const p = A.classPlan([{ code: g.code, exam: to, skip: [names[0]] }], from); assert.deepEqual(plain(p.flatMap((d) => d.topics.map((t) => t.t))), names.slice(1)); }
  }
  const t = A.pickTest(gs[0].quiz); assert.equal(t.length, 10); for (const c of t) assert.ok(c.options.includes(c.right) && c.options.length === 4);
});

test("the plan of several courses finishes each one before its exam, and today's list stays put", () => {
  const today = "2026-12-25", list = ["AECN307", "AECN368", "AFTN311", "AFTN312", "AFTN315"].map((code) => ({ code, exam: box.CAMPUS_EXAMS.rows.find((r) => r[0] === code)[2], skip: [] })), p = A.classPlan(list, today);
  for (const c of list) { const names = A.GUIDES[c.code].units.flatMap((u) => u.topics), got = p.flatMap((d) => d.topics.filter((t) => t.code === c.code).map((t) => { assert.ok(d.day < Math.max(1, A.daysTo(today, c.exam) - 1), c.code); return t.t; })); assert.deepEqual(plain(got), plain(names)); assert.ok(p[A.daysTo(today, c.exam)].exams.includes(c.code)); }
  const s = memory(), tr = A.tracker(s), one = tr.plan(list, today), first = one[0].topics[0]; tr.mark(today, 1);
  const two = tr.plan(list.map((c) => (c.code === first.code ? { ...c, skip: [first.t] } : c)), today);
  assert.deepEqual(plain(two[0].topics), plain(one[0].topics)); assert.equal(tr.log()[today], 1);
  assert.equal(two.flatMap((d) => d.topics).length, one.flatMap((d) => d.topics).length);
  assert.equal(new Set(two.flatMap((d) => d.topics).map((t) => t.code + t.t)).size, two.flatMap((d) => d.topics).length);
  assert.equal(tr.plan([], today).length, 0);
});

test("the surprise comes once a day, after a while, and never on a screen where something is written", () => {
  const b = { matchMedia: () => ({ matches: false }), addEventListener() {}, setInterval() {}, localStorage: {}, document: {}, location: { hash: "" } }; b.window = b; vm.createContext(b);
  vm.runInContext(fs.readFileSync(path.join(root, "campus/app/surprise.js"), "utf8"), b); const ok = b.CampusApp.surpriseOk, now = { used: 200, seen: null, today: "2026-12-26" };
  for (const h of ["#home", "#market", "#exams", "#hostels/tagore", ""]) assert.equal(ok(h, now), true, h);
  for (const h of ["#chats", "#talk/3", "#reels", "#wanted/new", "#market/new", "#me/profile", "#driver", "#help", "#learn/test", "#learn/read/x", "#person/3"]) assert.equal(ok(h, now), false, h);
  assert.equal(ok("#home", { ...now, used: 40 }), false); assert.equal(ok("#home", { ...now, seen: "2026-12-26" }), false); assert.equal(ok("#home", { ...now, seen: "2026-12-25" }), true); assert.equal(ok("#home", { ...now, today: "2027-01-09" }), false);
});
test("sun and moon stand where they really are over Pantnagar", () => {
  const A = box.CampusApp, at = (s) => Date.parse(s + "+05:30"), noon = A.sunAt(at("2026-12-25T12:12:00")), eve = A.sunAt(at("2026-06-21T18:00:00"));
  assert.ok(Math.abs(noon.alt - 37.6) < 0.7 && Math.abs(noon.az - 180) < 1.5, JSON.stringify(noon)); assert.ok(eve.az > 270 && eve.az < 300);
  for (const t of ["2026-12-25T09:00:00", "2026-03-20T16:40:00"]) assert.ok(Math.abs(A.sunAt(at(t)).alt - A.sun(at(t)).alt) < 0.05);
  const st = A.sunTimes(at("2026-12-25T15:00:00")); assert.ok(Math.abs(st.rise - at("2026-12-25T07:04:00")) < 24e4 && Math.abs(st.set - at("2026-12-25T17:21:00")) < 24e4);
  const full = A.moonAt(at("2026-12-24T07:00:00")), dark = A.moonAt(at("2026-08-12T23:00:00")); assert.ok(full.lit > 0.98, full.lit); assert.ok(dark.lit < 0.02, dark.lit);
  const m = A.shadow(90, 10), n = A.shadow(180, 45); assert.ok(m[0] < -5 && Math.abs(m[1]) < 0.01, "morning shadows fall west"); assert.ok(Math.abs(n[1] + 1) < 0.01, "at noon they fall north");
});
test("home: teachers, alumni and staff see their own first things, students the usual ones", () => {
  const app = fs.readFileSync(path.join(root, "campus/app/app.js"), "utf8"), dir = path.join(root, "campus/app"), all = fs.readdirSync(dir).filter((n) => n.endsWith(".js")).map((n) => fs.readFileSync(path.join(dir, n), "utf8")).join("\n");
  const screen = (h) => new RegExp(`\\bS\\.${h}\\b|S\\["${h}"\\]`).test(all), named = app.match(/const SEC = \{(.+?)\};/)[1];
  assert.deepEqual(Object.keys(A.HOMES).sort(), ["alumni", "retired", "staff", "teacher"]); for (const r of Object.keys(A.HOMES)) assert.ok(A.ROLES[r], r);
  for (const [role, h] of Object.entries(A.HOMES)) {
    assert.equal(h.apps.length, 8, role); assert.equal(new Set(h.apps.map((x) => x[0])).size, 8, role); assert.ok(h.rows.length >= 2 && h.rows.length <= 3, role);
    for (const [k, , , , as] of [...h.rows, ...h.apps]) { assert.ok(screen(k), `${role}: no screen #${k}`); assert.ok(new RegExp(`\\b${as || k.split("/")[0]}: \\[`).test(named), `${role}: no icon for ${k}`); }
  }
  assert.equal(A.homeRows({ role: "student" }).length, 0); assert.equal(A.homeRows(null).length, 0); assert.equal(A.homeRows({ role: "" }).length, 0);
  const first = (confirmed) => A.homeRows({ role: "teacher", confirmed }).map((r) => r[0]); assert.ok(first(true).includes("waiting")); assert.ok(!first(false).includes("waiting"));
});
test("the teachers' and staff group opens when enough people are in it, and the app says so until then", () => {
  for (const kind of ["teachers", "retired", "staff"]) { assert.ok(!A.keepGroup({ kind })); assert.ok(!A.keepGroup({ kind, people: A.ROOM_FROM - 1 })); assert.ok(A.keepGroup({ kind, people: A.ROOM_FROM })); assert.ok(A.keepGroup({ space_kind: kind, kind: "g", people: 40 })); }
  assert.ok(!A.keepGroup({ kind: "department", people: 500 })); assert.ok(!A.keepGroup({ kind: "college", people: 500 })); assert.ok(A.keepGroup({ kind: "class", people: 1 })); assert.ok(A.keepGroup({ kind: "batch" }));
  assert.match(A.roomLine("teacher", true), /^The teachers' group opens when 10 teachers are confirmed\.$/); assert.match(A.roomLine("teacher", false), /confirms you first/); assert.match(A.roomLine("staff", true), /^The staff group opens when 10 people/); assert.equal(A.roomLine("student", true), "");
});
test("the weather page shows the time in India, whatever the other files add", () => {
  const at = (s) => A.clock(Date.parse(s + "+05:30")), sun = A.sunTimes(Date.parse("2026-12-30T12:00+05:30"));
  assert.equal(at("2026-12-30T07:06"), "7:06 am"); assert.equal(at("2026-12-30T00:05"), "12:05 am"); assert.equal(at("2026-12-30T17:24"), "5:24 pm");
  assert.match(A.clock(sun.rise), /^7:\d\d am$/); assert.match(A.clock(sun.set), /^5:\d\d pm$/);
});
test("weather is read hour by hour and never made up", () => {
  const A = box.CampusApp, n = 48, time = Array.from({ length: n }, (_, i) => new Date(Date.parse("2026-12-25T00:00Z") + i * 36e5).toISOString().slice(0, 16)), fill = (f) => Array.from({ length: n }, (_, i) => f(i));
  const hourly = { time, temperature_2m: fill((i) => i), relative_humidity_2m: fill(() => 80), precipitation: fill(() => 0), weather_code: fill((i) => (i < 10 ? 45 : 61)), cloud_cover: fill(() => 50), visibility: fill((i) => (i === 3 ? null : 200)), wind_speed_10m: fill(() => 5), wind_direction_10m: fill(() => 350) };
  const made = "2026-12-24T20:00:00Z", w = A.readWeather({ generatedAt: made, points: [{ hourly }] }, 0), at = (s) => A.weatherAt(w, Date.parse(s + "+05:30"));
  assert.equal(at("2026-12-25T06:30:00").temp, 6.5); assert.equal(at("2026-12-25T06:30:00").name, "Fog"); assert.equal(at("2026-12-25T09:40:00").name, "Rain", "a code is taken whole, not averaged");
  assert.equal(at("2026-12-24T23:00:00"), null); assert.equal(at("2026-12-28T00:00:00"), null); assert.ok(Number.isNaN(at("2026-12-25T03:10:00").vis)); assert.equal(A.weatherAt(null, 0), null);
  assert.equal(A.readWeather({ points: [{ hourly: { time } }] }, 0), null); assert.equal(A.readWeather({}, 0), null); assert.ok(A.readWeather([{ hourly }], 5).made === 5);
  assert.equal(A.weatherAge(w, Date.parse(made) + 36e5), "60 min old"); assert.equal(A.weatherAge(w, Date.parse(made) + 5 * 36e5), "5 hours old"); assert.equal(A.compass(350), "N");
});

test("case studies say they are demos, seniors have no names, and each ends in something that can be opened", () => {
  for (const c of A.CASES) { assert.match(c.id, /^[a-z]+$/); const says = c.steps.flatMap((s) => s[1]); assert.equal(says.filter((x) => x[2] === "end").length, 1); assert.equal(says[says.length - 1][2], "end"); assert.ok(c.end.links.length && c.end.real);
    for (const [[name, line], words] of says) { assert.ok(words.length <= 500); if (/^Alumni/.test(line)) assert.equal(name, "A senior"); assert.ok(!/GBPUAT|Pant University|\u2014/.test(words + line)); } }
  assert.match(A.caseCard(), /Demo/); assert.ok(JSON.stringify(A.CASES).includes("10.21203/rs.3.rs-11004484/v1"));
});

test("the twinkle of the stars never reaches the posts, which share its short name", () => {
  const css = fs.readFileSync(path.join(root, "campus/app/style.css"), "utf8"); assert.ok(!/(^|[}\s,])\.tw\s*\{[^}]*animation/m.test(css.replace(/\.stars \.tw/g, ".star-tw")));
});

test("gym: hours follow India's clock, body fat matches the published equations, and every exercise is complete", () => {
  const g = A.GYMS.find((x) => x.id === "sanctury"), at = (s) => A.gymOpen(g, Date.parse(s + "+05:30"));
  assert.equal(at("2026-12-25T08:00").open, true); assert.equal(at("2026-12-25T12:00").open, false); assert.match(at("2026-12-25T12:00").say, /4 pm/); assert.equal(at("2026-12-25T20:59").open, true); assert.equal(at("2026-12-27T08:00").open, false); assert.match(at("2026-12-27T08:00").say, /tomorrow at 5 am/); assert.match(at("2026-12-26T22:00").say, /Monday/);
  assert.equal(A.GYMS[0].id, "stadium"); assert.equal(A.GYMS.filter((x) => x.who).length, 1);
  const c = (s) => A.gymOpen(A.GYMS[0], Date.parse(s + "+05:30")); assert.equal(c("2026-12-25T05:15").open, false); assert.match(c("2026-12-25T07:00").say, /until 8 am/); assert.match(c("2026-12-25T10:00").say, /Opens at 4 pm/); assert.match(c("2026-12-25T17:00").say, /Women until 6 pm/); assert.match(c("2026-12-25T18:00").say, /Men until 8:15 pm/); assert.equal(c("2026-12-25T20:15").open, false); assert.match(c("2026-12-27T07:00").say, /Sunday/); assert.match(c("2026-12-26T21:00").say, /Sunday/);
  const want = 86.010 * Math.log10((82 - 37) / 2.54) - 70.041 * Math.log10(172 / 2.54) + 36.76; assert.ok(Math.abs(A.bodyFat({ sex: "m", height: 172, neck: 37, waist: 82 }) - want) <= 1.2);
  const wf = 163.205 * Math.log10((72 + 96 - 32) / 2.54) - 97.684 * Math.log10(162 / 2.54) - 78.387; assert.ok(Math.abs(A.bodyFat({ sex: "w", height: 162, neck: 32, waist: 72, hip: 96 }) - wf) <= 1.2); assert.equal(A.bodyFat({ sex: "m", height: 170, neck: 80, waist: 70 }), null);
  for (const [k, m] of Object.entries(A.MOVES)) { assert.ok(m[2].every((x) => A.MUSCLES[x]), k); assert.equal(m[4].length, 3); assert.equal(m[6].length, m[7].length, k); assert.ok(m[6].length === 7 || m[6].length === 9, k); }
  for (const k of Object.keys(A.MUSCLES)) assert.ok(Object.values(A.MOVES).some((m) => m[2].includes(k)), k);
  for (const p of Object.values(A.PLANS)) assert.ok(p[2].every((x) => A.MOVES[x]));
  assert.ok(Math.abs(A.FOODS.reduce((n, f) => n + f[3], 0) - 1) < 1e-9); assert.equal(A.weekOf({ "2026-12-24": { done: ["squat"] } }, "2026-12-25").filter((x) => x[1]).length, 1);
});

test("groups: hostels, societies and other groups are sorted apart, links open groups, and messages in a row share a name", () => {
  const l = [{ kind: "hostel", name: "Tagore Bhawan", about: "", purpose: "" }, { kind: "hostel", name: "Gandhi Bhawan", about: "", purpose: "" }, { kind: "made", name: "The Robotics Club", about: "Robots", purpose: "society" }, { kind: "made", name: "GATE 2027", about: "", purpose: "study" }], s = A.sortGroups(l);
  assert.deepEqual(plain(s.hostels.map((g) => g.name)), ["Gandhi Bhawan", "Tagore Bhawan"]); assert.equal(s.societies.length, 1); assert.equal(s.others.length, 1); assert.equal(A.sortGroups(l, "robot").hostels.length, 0); assert.equal(A.sortGroups(l, "hostel").hostels.length, 2);
  const id = "0a1b2c3d-0000-4000-8000-000000000001"; assert.match(A.groupLinks(`Join https://x.in/app/#groups/${id}`), new RegExp(`href="#groups/${id}"`)); assert.equal(A.groupLinks("https://evil.example/#groups/abc"), "https://evil.example/#groups/abc");
  const r = A.runs([{ author: "a", created_at: "2026-12-26T10:00:00Z" }, { author: "a", created_at: "2026-12-26T10:01:00Z" }, { author: "b", created_at: "2026-12-26T10:02:00Z" }]); assert.deepEqual(plain(r.map((m) => [m.first, m.last])), [[true, false], [false, true], [true, true]]);
  const sql = fs.readFileSync(new URL("../supabase/migrations/20261226_hostels_societies_faces.sql", import.meta.url), "utf8"); for (const h of A.HOSTELS) assert.ok(sql.includes(`('${h.id}','${h.name}',${h.who === "Boys" ? "false" : "true"})`), h.id);
});

test("quiz: every question has its unit, mistakes stay until right twice, and a practice paper is complete and the same for everybody", () => {
  const gs = readGuides(root); for (const g of gs) { for (const q of g.quiz) assert.ok(g.units[q[6]], g.code + ": " + q[0]); assert.equal(new Set(g.quiz.map((q) => q[0])).size, g.quiz.length); }
  const g = gs.find((x) => x.code === "TME318"), m = A.quizMarks(memory()), q = g.quiz[3][0]; m.add("TME318", q, false);
  assert.deepEqual(plain(A.quizOpen(g.quiz, m.of("TME318")).map((x) => x[0])), [q]); m.add("TME318", q, true); assert.equal(A.quizOpen(g.quiz, m.of("TME318")).length, 1); m.add("TME318", q, true); assert.equal(A.quizOpen(g.quiz, m.of("TME318")).length, 0);
  m.add("TME318", q, false); const run = A.pickQuiz(g.quiz, m.of("TME318"), { n: 5 }); assert.ok(run.some((c) => c.q === q)); for (const c of run) assert.ok(c.options.length === 4 && c.options.includes(c.right));
  assert.ok(A.pickQuiz(g.quiz, {}, { n: 12, unit: 2 }).every((c) => c.unit === 2)); assert.equal(A.quizScore(g, m.of("TME318")).reduce((n, u) => n + u.all, 0), g.quiz.length);
  for (const x of gs) for (const n of [1, 2]) { const units = A.GUIDES[x.code].units, p = A.makePaper(x.code, units, x, [], n); assert.equal(p.parts.reduce((s, y) => s + y.need * y.each, 0), p.total); assert.deepEqual(plain(p.parts.map((y) => y.qs.length)), [10, 6, 4], x.code); assert.equal(new Set(p.parts.flatMap((y) => y.qs.map((z) => z.q))).size, 20); assert.deepEqual(plain(A.makePaper(x.code, units, x, [], n)), plain(p)); for (const l of p.parts[2].qs) assert.equal(x.units[l.at[0]].topics[l.at[1]].t, l.q); }
  const o = A.clean("outlines", { id: "official-outline", code: "TME416", units: A.OUTLINES.TME416, done: [] }), p = A.makePaper("TME416", o.units, null); assert.equal(p.parts.reduce((s, y) => s + y.need * y.each, 0), p.total);
});
test("old papers: marks, time and topics are read, and a paper of the running exams cannot be chosen", () => {
  const f = A.paperFacts("Maximum Marks: 50   Time: 3 hours\n1. Explain nipping of leaf springs. (5)\n2. Derive the Lewis equation for spur gears [10]\nSolve (2) of these first", ["Leaf springs and nipping", "Belt drives", "Spur gears"]);
  assert.equal(f.total, 50); assert.equal(f.hours, 3); assert.deepEqual(plain(f.marks), [5, 10]); assert.deepEqual(plain(f.asked), ["Leaf springs and nipping", "Spur gears"]);
  assert.equal(A.askedTopics(["leaf springs nipping", "nipping in leaf springs, spur gears"], ["Spur gears", "Leaf springs and nipping"])[0][1], 2);
  assert.equal(A.paperYears("end", new Date(2026, 11, 26))[0], 2025); assert.equal(A.paperYears("mid", new Date(2026, 11, 26))[0], 2026); assert.equal(A.paperYears("end", new Date(2027, 1, 1))[0], 2026); assert.equal(A.yearName(2025), "2025-26");
});

test("student ID: batches, numbers and hostel suggestions follow what the students told us, and women and men never get each other's hostel", () => {
  const now = new Date(2026, 11, 26); assert.deepEqual(plain(A.batches(now)), [2026, 2025, 2024, 2023, 2022]); assert.equal(A.joinedIn("4th year", false, now), 2023); assert.equal(A.joinedIn("2nd year", true, now), 2026); assert.equal(A.joinedIn("1st year", false, new Date(2027, 2, 1)), 2026); assert.equal(A.joinedIn("Later", false, now), null);
  assert.equal(A.studentNo("59857@gbpuat.ac.in"), "59857"); assert.equal(A.studentNo("abc"), "");
  const T = "Technology", B = "Basic Sciences and Humanities", g = (sex, college, degree, department, year, lat) => plain(A.hostelGuess({ college, degree, department, year }, sex, lat));
  assert.deepEqual([1, 2, 3, 4].map((n) => g("m", T, "B.Tech", "Civil Engineering", n + "th year")[0]), ["bipin-rawat", "patel", "silver-jubilee", "vishvesharya"]); assert.deepEqual([1, 2, 3, 4].map((n) => g("m", B, "B.Tech", "Biotechnology", n + "th year")[0]), ["nehru", "tagore", "shivalik", "tagore"]);
  assert.deepEqual(g("m", T, "B.Tech", "Civil Engineering", "2nd year", true), ["tagore"]); assert.deepEqual(g("m", "Agriculture", "B.Tech", "Food Technology", "4th year"), ["chitranjan-1"]); assert.deepEqual(g("m", "Agriculture", "B.Tech", "Food Technology", "2nd year"), ["chitranjan-2"]); assert.deepEqual(g("m", "Veterinary and Animal Sciences", "B.V.Sc. & A.H.", "", "5th year"), ["pant"]); assert.deepEqual(g("m", B, "Ph.D.", "", "Later"), ["shivalik", "shastri"]);
  assert.deepEqual(g("f", B, "M.Sc.", "", "1st year"), ["golden-jubilee"]); assert.deepEqual(g("f", B, "B.Tech", "Biotechnology", "1st year"), ["saraswati"]); assert.equal(g("f", T, "B.Tech", "Civil Engineering", "3rd year").length, 4); assert.deepEqual(g("f", "Agriculture", "MBA", "", "1st year"), ["ambedkar"]); assert.deepEqual(g("f", "Fisheries", "B.F.Sc.", "", "4th year"), ["kasturba"]);
  const who = Object.fromEntries(A.HOSTELS.map((h) => [h.id, h.who])); who["mandakini-3"] = "Girls";
  for (const sex of ["f", "m"]) for (const c of A.COLLEGES) for (const d of A.DEGREES) for (const dep of ["", "Biotechnology", "Food Technology"]) for (const y of A.STUDY_YEARS) for (const h of g(sex, c, d, dep, y)) assert.equal(who[h], sex === "f" ? "Girls" : "Boys", [sex, c, d, y, h].join());
});

test("team: powers are named in plain words, and none of them opens the ID card of a woman", () => {
  const sql = fs.readFileSync(new URL("../supabase/migrations/20261226_team.sql", import.meta.url), "utf8"), keys = Object.keys(A.POWERS); assert.deepEqual(plain(keys), ["posts", "people", "news", "ids_m"]);
  assert.ok(sql.includes("powers <@ array['posts', 'people', 'news', 'ids_m']")); assert.ok(sql.includes("t.owner and p <> 'ids_f'")); assert.equal(A.powerLine(keys), "All powers"); assert.equal(A.powerLine([]), "Can look, not change"); assert.equal(A.powerLine(["news"]), "Notices and surveys");
});

test("messages: ticks, last seen, links, looks and the new groups", () => {
  assert.deepEqual(["wait", "seen", "got", "sent", "fail"], [{ wait: 1 }, { seen: true, got: true }, { got: true }, {}, { fail: "x", wait: 1 }].map(A.tickOf));
  const now = Date.parse("2026-12-26T12:00:00"); assert.equal(A.hereText("now"), "Online"); assert.equal(A.hereText("", now), ""); assert.match(A.hereText("2026-12-26T09:14:00", now), /^Last seen 9:14/i); assert.match(A.hereText("2026-12-25T21:00:00", now), /yesterday/);
  const x = A.chatText("see https://a.in/x?a=1&#38;b=2, ok"); assert.match(x, /href="https:\/\/a\.in\/x\?a=1&#38;b=2"/); assert.match(x, />a\.in\/x\?a=1&amp;b=2<\/a>, ok/); assert.equal(A.chatText("javascript:alert(1)"), "javascript:alert(1)");
  assert.deepEqual(plain(A.lookOf({ "": { tone: "green" }, k: { wall: "dots", tone: "nope" } }, "k")), { wall: "dots", tone: "blue", shape: "round" });
  const g = A.sortGroups([{ key: "sport:volleyball", kind: "made", purpose: "sport", name: "Volleyball", about: "" }, { key: "team:cricket", kind: "made", purpose: "team", name: "T", about: "" }, { key: "hobby:guitar", kind: "made", purpose: "hobby", name: "Guitar", about: "" }, { key: "", kind: "made", purpose: "sport", name: "Night cricket", about: "" }]); assert.deepEqual([g.sports.length, g.teams.length, g.hobbies.length, g.others.length], [1, 1, 1, 1]);
});
test("safety: a pause before private things, and no photo button outside the market, papers, card and own picture", () => {
  const r = A.risky; assert.equal(r("my OTP is 482913"), "secret"); assert.equal(r("password: hunter22"), "secret"); assert.equal(r("482913 is your otp"), "secret"); assert.equal(r("1234 5678 9012"), "id"); assert.equal(r("ABCDE1234F"), "id"); assert.equal(r("4111-1111-1111-1111"), "id");
  assert.equal(r("call 98765 43210", true), "phone"); assert.equal(r("call 98765 43210"), ""); assert.equal(r("+91 98765 43210"), ""); assert.equal(r("bring a pin and 2 chairs"), ""); assert.equal(r("meet at 5:30 near block 4", true), ""); assert.equal(r("exam is on 2026"), "");
  const read = (f) => fs.readFileSync(new URL("../campus/app/" + f, import.meta.url), "utf8"); assert.equal(/type="file"/.test(read("talk.js")), false); assert.equal((read("chat.js").match(/type="file"/g) || []).length, 1); // the wallpaper, which never leaves the phone
  for (const [f, k] of [["cloudui.js", "sell"], ["quiz.js", "paper"], ["app.js", "paper"], ["people.js", "me"]]) assert.ok(read(f).includes("A.WARN." + k), f);
});
test("shops: opening hours are read as people write them, and never guessed", () => {
  const r = (t) => { const h = A.readHours(t); return h && plain(h); }, one = (a, b, closed = []) => ({ ranges: [[a * 60, b * 60]], closed });
  for (const t of ["8 am to 9 pm", "8am-9pm", "8 AM – 9 PM", "Open 8:00 am to 9.00 pm", "8 a.m. to 9 p.m.", "8 am till 9 pm daily", "08:00 - 21:00", "8 am to 9 pm, all days"]) assert.deepEqual(r(t), one(8, 21), t);
  assert.deepEqual(r("8 am to 9 pm, closed on Tuesday"), one(8, 21, [2])); assert.deepEqual(r("Tuesday closed, 8 am to 9 pm"), one(8, 21, [2])); assert.deepEqual(r("8 am to 9 pm (closed Sun and Tues)"), one(8, 21, [0, 2])); assert.deepEqual(r("Mon to Sat, 10 am to 6 pm"), one(10, 18, [0])); assert.deepEqual(r("Mon-Fri 10 am to 6 pm"), one(10, 18, [0, 6]));
  assert.deepEqual(r("8 am to 1 pm and 4 pm to 9 pm").ranges, [[480, 780], [960, 1260]]); assert.deepEqual(r("10 am to 1 am").ranges, [[600, 1500]]); assert.deepEqual(r("6 am to 12 noon").ranges, [[360, 720]]); assert.deepEqual(r("5 pm to midnight").ranges, [[1020, 1440]]); assert.deepEqual(r("24 hours").ranges, [[0, 1440]]);
  for (const t of ["", null, "10 to 8", "10 to 8 pm", "morning to night", "8 am to 9 pm, Sunday 10 am to 2 pm", "8 am to 9 pm, lunch 2 to 3", "8 am to 9 pm in summer", "13 am to 9 pm", "8:75 am to 9 pm", "closed on Tuesday", "8 am", "closed on Sunny days, 8 am to 9 pm", "call first"]) assert.equal(r(t), null, String(t));
  const say = (t, at) => { const o = A.shopOpen(t, Date.parse(at + ":00+05:30")); return o && [o.open, o.say]; }, H = "8 am to 9 pm, closed on Tuesday";   // 4 January 2027 is a Monday
  assert.deepEqual(plain(say(H, "2027-01-04T08:00")), [true, "Open until 9 pm"]); assert.deepEqual(plain(say(H, "2027-01-04T20:30")), [true, "Closes soon, at 9 pm"]); assert.deepEqual(plain(say(H, "2027-01-04T07:59")), [false, "Closed. Opens at 8 am"]);
  assert.deepEqual(plain(say(H, "2027-01-04T21:00")), [false, "Closed. Opens on Wednesday at 8 am"]); assert.deepEqual(plain(say(H, "2027-01-05T12:00")), [false, "Closed. Opens tomorrow at 8 am"]); assert.deepEqual(plain(say(H, "2027-01-06T21:30")), [false, "Closed. Opens tomorrow at 8 am"]);
  assert.deepEqual(plain(say("10 am to 1 am, closed on Tuesday", "2027-01-05T00:30")), [true, "Closes soon, at 1 am"]); assert.deepEqual(plain(say("10 am to 1 am, closed on Tuesday", "2027-01-06T00:10")), [false, "Closed. Opens at 10 am"]); assert.deepEqual(plain(say("8 am to 1 pm, 4 pm to 9 pm", "2027-01-04T14:00")), [false, "Closed. Opens at 4 pm"]); assert.deepEqual(plain(say("24 hours", "2027-01-04T03:00")), [true, "Open day and night"]); assert.equal(say("10 to 8", "2027-01-04T12:00"), null);
  assert.deepEqual(plain(A.openFirst([{ id: 1, hours: "6 pm to 9 pm" }, { id: 2, hours: "" }, { id: 3, hours: "8 am to 9 pm" }, { id: 4, hours: "9 am to 5 pm" }], Date.parse("2027-01-04T12:00:00+05:30")).map((s) => s.id)), [3, 4, 2, 1]);
});
test("shops: a menu as people write it, the list, what a shop is told", () => {
  const m = plain(A.readMenu("Snacks:\nSamosa 10\nTea - Rs. 10/-\nMaggi 30/50\n\nCopies:\nClassmate 200 pages 45\nA4 paper 70 gsm\n• Chart paper\nPen....₹5\nSamosa 10"));
  assert.deepEqual(m.map((x) => [x.g, x.n, x.p]), [["Snacks", "Samosa", 10], ["Snacks", "Tea", 10], ["Snacks", "Maggi, half", 30], ["Snacks", "Maggi, full", 50], ["Copies", "Classmate 200 pages", 45], ["Copies", "A4 paper 70 gsm", null], ["Copies", "Chart paper", null], ["Copies", "Pen", 5], ["Copies", "Samosa", 10]]);
  assert.deepEqual(plain(A.readMenu(A.writeMenu(m))), m);
  const f = { id: 1, kind: "food", name: "T", menu: plain(A.readMenu("Momo:\nVeg Momo 30/50\nChicken Momo 40/80\nSteam Momo 40\nPaneer:\nKadhai Paneer 120/220\nPaneer Roll 60/90")) }, mm = A.menuOf(f); assert.deepEqual(plain(mm.map((g) => [g.k, g.items.map((d) => [d.n, d.sign, d.sizes.length])])), [["momo", [["Veg Momo", "v", 2], ["Steam Momo", "", 1], ["Chicken Momo", "n", 2]]], ["roll", [["Paneer Roll", "v", 2]]], ["paneer", [["Kadhai Paneer", "v", 2]]]]); assert.equal(A.sameDish("Kadhai Paneer"), A.sameDish("Paneer Kadai"));
  const r = A.listSum(m, { Tea: 2, "Chart paper": 1 }); assert.equal(r.sum, 20); assert.equal(r.n, 3); assert.equal(r.open, true);
  const s = { name: "Test", place: "", kind: "food", note: "", menu: m }; assert.equal(A.findShops([s], "", "maggi half")[0].hits.length, 1); assert.equal(A.findShops([s], "print", "").length, 0); const o = A.orderText({ id: "4f7a1b2c-0000", name: "Test", ...r }, "Sam"); assert.match(o, /^Order PC-4F7A1 for Test\n2 x Tea = ₹20\n1 x Chart paper\nTotal: about ₹20 and more\nName: Sam/);
  const w = A.shopWords(s, { calls: 4, orders: 1, callers: 3, seen: 9, listed: 0, buys: 0, spent: 0 }, [], "a", "b"); assert.doesNotMatch(w, /₹|bought/); assert.match(w, /4 calls/);
});

test("use of the app: shares, a usual day, and the words to copy", () => {
  assert.equal(A.pct(1, 3), "33%"); assert.equal(A.pct(0, 0), "–");
  const d = { at: "2026-12-28T10:00:00Z", dau: 10, wau: 80, mau: 100, people: 200, installed: 50, days: [{ n: 30 }, { n: 50 }, { n: 10 }], keep: [{ n: 1, base: 10, back: 4, done: true }, { n: 7, base: 0, back: 0, done: false }], churn: [{ n: 7, ready: false }] };
  assert.equal(A.stick(d), "40%", "today is not over"); const t = A.usageText(d, () => "28 Dec"); assert.match(t, /Back on day 1: 40%/); assert.doesNotMatch(t, /day 7|Stopped/);
});

test("the market poster has an end and names only real shops", () => {
  assert.ok(Date.parse(A.MARKET_AD.until) > Date.parse("2026-12-27")); assert.equal(A.shortShop("Gupta Restaurant and Fast Food"), "Gupta");
assert.equal(A.shortShop("Cloud 9 Café by Naksh Mart"), "Cloud 9 Café");
  const m = (id, ...n) => ({ id, menu: n.map(([n, p]) => ({ n, p })) }), l = [m(1, ["Veg Momo", 40], ["Veg Noodle", 30], ["Egg Noodle", null]), m(2, ["Fried Momo", 50]), m(3, ["Pen", 10])], f = A.stallFoods(l);
  assert.equal(JSON.stringify(f), '{"1":"noodles","2":"momo"}'); assert.equal(A.starLine(l[0], f[1]), "Noodles from " + A.money(30)); assert.equal(A.starLine(l[2], f[3]), "");
  const art = A.marketTiles(l.concat(m(4), m(5)).map((s) => ({ id: s.id, name: "S" + s.id, food: f[s.id], line: A.starLine(s, f[s.id]) }))); assert.equal(art.match(/class="mad-shop /g).length, 5, "every shop, not four"); assert.ok(!/undefined|NaN/.test(art));
});

test("asking to install: at most once a day, a week's rest after Not now, and never after three", () => {
  const D = 864e5, t = 1e12; assert.equal(A.mayAsk(null, "reply", t), true);
  let l = A.asked({}, "reply", t, "shown"); assert.equal(A.mayAsk(l, "group", t + D / 2), false, "once a day"); assert.equal(A.mayAsk(l, "reply", t + D + 1), true);
  l = A.asked(l, "reply", t, "no"); assert.equal(A.mayAsk(l, "reply", t + 3 * D), false); assert.equal(A.mayAsk(l, "order", t + 3 * D), true); assert.equal(A.mayAsk(l, "reply", t + 7 * D + 1), true);
  l = A.asked(A.asked(l, "order", t, "no"), "group", t, "no"); assert.equal(A.mayAsk(l, "reply", t + 99 * D), false, "three times no is no");
  for (const [k, m] of Object.entries(A.MOMENTS)) for (const f of Object.values(m)) for (const n of ["", "Asha"]) assert.doesNotMatch(f(n).join(" "), /undefined|ready|guide/, k);
  assert.equal(A.MOMENTS.reply.app("Asha")[0], "Know when Asha replies"); assert.equal(A.MOMENTS.reply.app("")[0], "Know when they reply");
});

// A pretend server: `files` holds what is in each box, `broken` names a box that answers with an error, `stuck` one that keeps its files.
const pretend = async ({ files, broken = "", stuck = "" }) => {
  const uid = "00000000-0000-4000-8000-000000000001", did = [], keep = memory();
  keep.setItem("pantnagar-app:v1:session", JSON.stringify({ access: "t", refresh: "r", until: Date.now() + 9e6, uid, email: "" }));
  const answer = (v, status = 200) => ({ ok: status < 400, status, json: async () => v, text: async () => JSON.stringify(v) });
  const fetch = async (url, o = {}) => {
    if (url.endsWith("config.json")) return answer({ supabaseUrl: "https://example.supabase.co", supabaseAnonKey: "k" });
    const list = /object\/list\/(\w+)$/.exec(url), drop = /object\/(\w+)$/.exec(url), body = o.body ? JSON.parse(o.body) : {};
    if (list) { if (list[1] === broken) return answer({ message: "try later" }, 500); if (!files[list[1]]) return answer({ message: "Bucket not found" }, 400); assert.equal(body.prefix, uid); return answer(files[list[1]].slice(0, body.limit).map((name) => ({ name }))); }
    if (drop && o.method === "DELETE") { for (const p of body.prefixes) assert.ok(p.startsWith(uid + "/")); if (drop[1] !== stuck) files[drop[1]] = files[drop[1]].filter((n) => !body.prefixes.includes(`${uid}/${n}`)); return answer([]); }
    did.push(url.split("/").pop()); return answer(null);
  };
  const w = { location: { protocol: "https:", href: "https://example.org/app/" }, localStorage: { ...keep, removeItem: (k) => keep.m.delete(k) }, fetch, Blob, URL, URLSearchParams, crypto: globalThis.crypto, navigator: {}, console, setTimeout, clearTimeout };
  w.window = w; vm.createContext(w); for (const f of ["logic.js", "cloud.js"]) vm.runInContext(fs.readFileSync(path.join(root, "campus/app", f), "utf8"), w);
  return { C: w.CampusApp.cloud, did, files, box: w };
};
test("deleting an account takes every file with it first, also more than a thousand", async () => {
  const p = await pretend({ files: { cards: ["c.jpg"], offers: ["face-1.jpg"], study: ["s.pdf"], talk: Array.from({ length: 1203 }, (_, i) => i + ".jpg"), chat: ["old.jpg"] } });
  await p.C.deleteMe(); assert.deepEqual(Object.values(p.files).flat(), []); assert.equal(p.did.at(-1), "delete_me"); assert.equal(p.C.session, null);
  const older = await pretend({ files: { offers: ["a.jpg"] } }); await older.C.deleteMe(); assert.equal(older.did.at(-1), "delete_me", "a database without the newer boxes");
});
test("an account stays when one of its files could not be deleted", async () => {
  for (const o of [{ broken: "cards" }, { broken: "talk" }, { stuck: "study" }]) {
    const p = await pretend({ files: { cards: ["c.jpg"], offers: [], study: ["s.pdf"], talk: ["t.jpg"], chat: [] }, ...o });
    await assert.rejects(p.C.deleteMe()); assert.ok(!p.did.includes("delete_me")); assert.ok(p.C.session, "still logged in, to try again");
  }
});
test("every box of files in the database is emptied when an account is deleted", () => {
  const dir = path.join(root, "supabase/migrations"), made = fs.readdirSync(dir).flatMap((f) => [...fs.readFileSync(path.join(dir, f), "utf8").matchAll(/insert into storage\.buckets [^;]*?values \('(\w+)'/g)].map((m) => m[1]));
  const said = /C\.BOXES = (\[[^\]]*\])/.exec(fs.readFileSync(path.join(root, "campus/app/cloud.js"), "utf8"))[1]; assert.deepEqual(JSON.parse(said).sort(), made.sort());
});

// The same pretend phone, with a server that knows agreements. `said`: the version agreed to so far; `old`: a database without them.
const asked = async ({ said = null, old = false, profile = {} } = {}) => {
  const p = await pretend({ files: {} }), w = p.C, sent = []; p.box.CampusApp.TERMS = A.TERMS; p.box.CampusApp.weak = () => "";
  p.box.fetch = async (url, o = {}) => {
    const answer = (v, status = 200) => ({ ok: status < 400, status, json: async () => v, text: async () => JSON.stringify(v) }), body = typeof o.body === "string" ? JSON.parse(o.body) : {};
    if (url.endsWith("config.json")) return answer({ supabaseUrl: "https://example.supabase.co", supabaseAnonKey: "k" });
    if (/signup|token/.test(url)) return answer({ access_token: "t", refresh_token: "r", user: { id: "00000000-0000-4000-8000-000000000001", email: "" } });
    if (/profiles/.test(url)) return answer([{ id: "x", ready: true, ...profile }]);
    if (/rpc\/(my_)?agree/.test(url)) { if (old) return answer({ code: "PGRST202", message: "no such function" }, 404); if (/my_/.test(url)) return answer(said); sent.push(body); return answer(null); }
    return answer(null);
  };
  return { C: w, sent };
};
test("the terms: no yes without a tick, and the version is the date on the pages", () => {
  assert.ok(A.badAgree({})); assert.ok(A.badAgree({ terms: "" })); assert.equal(A.badAgree({ terms: "yes" }), "");
  const day = (f) => { const [, d, m, y] = /Last changed (\d+) (\w+) (\d{4})/.exec(fs.readFileSync(path.join(root, "campus/legal", f), "utf8")); return `${y}-${String(1 + "JanFebMarAprMayJunJulAugSepOctNovDec".indexOf(m.slice(0, 3)) / 3).padStart(2, "0")}-${d.padStart(2, "0")}`; };
  assert.equal(A.TERMS, [day("terms.html"), day("privacy.html")].sort()[1], "change A.TERMS together with the pages");
});
test("the terms: people are asked once for each version, and nobody is locked out by an older database", async () => {
  for (const [o, must] of [[{ said: null }, true], [{ said: "2026-01-01" }, true], [{ said: A.TERMS }, false], [{ said: "2099-01-01" }, false], [{ old: true }, false]]) { const { C } = await asked(o); await C.enter("a@example.org", "x"); assert.equal(C.mustAgree, must, JSON.stringify(o)); }
  const { C, sent } = await asked(); await C.enter("a@example.org", "x"); await C.agree(); assert.equal(C.mustAgree, false); assert.deepEqual(plain(sent), [{ version: A.TERMS, adult: false }], "nobody says an age for them");
  const n = await asked(); n.C.forget(); n.C.sayYes(true); await n.C.join({ name: "Asha Rani", email: "a@example.org", password: "x", who: {} }); assert.equal(n.C.mustAgree, false); assert.deepEqual(plain(n.sent), [{ version: A.TERMS, adult: true }], "kept while registering");
});

test("the barcode on a student card gives the number and the way up", () => {
  const bars = [..."2112322313113121311141312212313121132331112"].map(Number), dark = []; bars.forEach((n, i) => { for (let k = 0; k < n * 3; k++) dark.push(i % 2 === 0); });
  const L = dark.length + 120, W = 300, draw = (dir) => { const [w, h] = dir % 2 ? [W, L] : [L, W], px = new Uint8Array(w * h).fill(200); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const along = dir === 0 ? x : dir === 2 ? L - 1 - x : dir === 3 ? y : L - 1 - y, across = dir % 2 ? x : y; if (across > 90 && across < 200 && dark[along - 60]) px[y * w + x] = 40; } return A.findBarcode(px, w, h); };
  for (const dir of [0, 1, 2, 3]) { const r = draw(dir); assert.equal(r && r.text, "41234", "direction " + dir); assert.equal(r.dir, dir); }
  let seed = 7; const noise = new Uint8Array(400 * 300).map(() => (seed = (seed * 1103515245 + 12345) % 2147483648) % 256); assert.equal(A.findBarcode(noise, 400, 300), null);
});
// When the samples of the university's card come, A.CARD in ids.js and these tests change together. The cards here are made up.
const CARD = "Example University of Agriculture & Technology, Pantnagar\nName: AMIT KUMAR VERNA\nFather's Name: MOHAN VERMA\nProgramme: B. Tech. (Civil Engg.)\nBlood Group: O+\nYear of Admission: 2025\nSignature";
test("the card: the barcode holds 4 to 7 digits and nothing else, and the number tells nothing yet", () => {
  for (const [t, n] of [["41234", "41234"], ["4123", "4123"], ["4123456", "4123456"], ["412", ""], ["41234567", ""], ["9781234567897", ""], ["AB41234", ""], ["41234 ", ""], ["", ""]]) assert.equal(A.CARD.fromBarcode(t), n, JSON.stringify(t));
  assert.deepEqual(plain(A.CARD.tells("41234")), {});
});
test("the card: its layout is known by the printed words, also when some are covered or read with a wrong letter; other cards and pages are not", () => {
  const ok = (t) => A.CARD.read([t]).ok; assert.equal(ok(CARD), true);
  assert.equal(ok("G.B. Pant Universlty of Agriculture\nProgramme B.Tech\nFather's\nYear of Admisslon"), true);
  for (const t of ["", "Pantnagar University of Agriculture and Technology Library Card Name AMIT VERMA Valid until 2027", "City Library Member AMIT VERMA Address Telephone Signature", "Driving Licence Father MOHAN Blood Group O+ Permanent Address Signature", "Notes on irrigation, a page about agriculture and technology at the university"]) assert.equal(ok(t), false, t);
});
test("the card: name, course and year are filled in only when they are sure", () => {
  const r = (t, me) => plain(A.CARD.read([].concat(t), me)), me = { name: "Amit Verma", department: "Civil Engineering", joined: 2025 };
  assert.deepEqual([r(CARD, me).name, r(CARD, me).degree, r(CARD, me).branch, r(CARD, me).joined], [true, "B.Tech", "Civil Engineering", 2025]);
  assert.equal(r(CARD, { name: "Asha Verma" }).name, false, "the family name alone is not the person"); assert.equal(r(CARD, { name: "Verma Amit" }).name, true); assert.equal(r(CARD, {}).name, false);
  assert.equal(r(CARD, { joined: 2023 }).joined, null, "read once, and not the year we expect"); assert.equal(r([CARD, CARD], { joined: 2023 }).joined, 2025); assert.equal(r([CARD, CARD.replace("2025", "2023")], {}).joined, null);
  assert.equal(r(CARD.replace("2025", "2085"), me).joined, null); assert.equal(r(CARD.replace(/Programme.*/, "Programme"), me).degree, ""); assert.equal(r(CARD, { department: "Computer Engineering" }).branch, "");
  for (const [t, d] of [["B.V.Sc. & A.H.", "B.V.Sc. & A.H."], ["M.V.Sc.", "M.V.Sc."], ["B.Sc.(Hons.) Agriculture", "B.Sc. Agriculture"], ["B.F.Sc.", "B.F.Sc."], ["M.Sc. Physics", "M.Sc."], ["Ph.D. Agronomy", "Ph.D."], ["MBA", "MBA"], ["Certificate", ""]]) assert.equal(r("Programme : " + t).degree, d, t);
  for (const [, d] of A.CARD.courses) assert.ok(A.DEGREES.includes(d), d);
});
test("the card: a blank, a blurred and a sharp picture are told apart", () => {
  const W = 900, H = 600, pic = (f) => { const p = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) p[y * W + x] = f(x, y); return p; }, card = (x, y) => (x > 100 && x < 800 && y > 80 && y < 520 ? (y % 40 < 14 && x % 11 < 5 && x < 600 ? 40 : 235) : 90), soft = (p, r) => { let q = p; for (const [dx, dy] of [[1, 0], [0, 1]]) { const o = new Uint8Array(q.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let t = 0; for (let k = -r; k <= r; k++) t += q[Math.max(0, Math.min(H - 1, y + k * dy)) * W + Math.max(0, Math.min(W - 1, x + k * dx))]; o[y * W + x] = t / (2 * r + 1); } q = o; } return q; };
  assert.equal(A.photoFault(pic((x) => 150 + x / 30), W, H), "blank"); assert.equal(A.photoFault(pic(card), W, H), ""); assert.equal(A.photoFault(soft(pic(card), 9), W, H), "blur");
  assert.deepEqual(Object.keys(plain(A.CARD_NO)).sort(), ["blank", "blur", "nobar", "number", "other", "unclear"]);
});
test("student IDs to decide: what is unusual comes first, then who waited longest", () => {
  const at = (h) => `2026-12-28T${h}:00:00Z`, line = "B.Tech, Civil Engineering, 2nd year", says = { name: true, course: "B.Tech, Civil Engineering", year: 2025 };
  const l = [{ num: "1", line, card_says: says, created_at: at("09") }, { num: "2", line, card_says: { ...says, name: false }, created_at: at("11") }, { num: "3", line, card_says: { ...says, name: false }, twin: true, created_at: at("12") }, { num: "4", line, card_says: says, created_at: at("08") }, { num: "5", line, card_says: { ...says, course: "M.Sc." }, created_at: at("10") }];
  assert.deepEqual(plain(A.idOrder(l)).map((x) => x.num), ["3", "5", "2", "4", "1"]); assert.deepEqual(plain(A.idOdd(l[0])), []); assert.equal(A.idOdd({ line, card_says: {} }).length, 1); assert.deepEqual(plain(A.idOdd({ line, card_read: true })), [], "read by an older app");
  const typed = { line, card_says: { name: false, course: A.TYPED } }; assert.match(A.idOdd(typed)[0], /See the card yourself/); assert.equal(A.idOdd({ ...typed, twin: true }).length, 2);
  for (const [, why] of A.ID_NO) assert.ok(why.length <= 120);
});
test("the student ID screen: no number is typed, and the phone never says yes", () => {
  const t = fs.readFileSync(path.join(root, "campus/app/ids.js"), "utf8"); assert.doesNotMatch(t, /name="num"|idSave/); assert.match(t, /seen: false/); assert.doesNotMatch(t, /seen: true/);
});

test("an email address counts as proven only when Google has shown it, in the newest version of every database function", () => {
  const dir = path.join(root, "supabase/migrations"), last = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) for (const m of fs.readFileSync(path.join(dir, f), "utf8").matchAll(/create (?:or replace )?function ([\w.]+)\s*\([\s\S]*?as (\$\w*\$)([\s\S]*?)\2/gi)) last[m[1]] = m[3];
  const trusting = Object.entries(last).filter(([, body]) => /email_confirmed_at/.test(body)); assert.ok(trusting.length >= 3);
  for (const [name, body] of trusting) assert.match(body, /'google'/, name);
});

test("share: ready messages and posters are in the app, and tuk-tuk texts only when booking is open", () => {
  const w = { URL }; w.window = w; vm.createContext(w); vm.runInContext(fs.readFileSync(path.join(root, "campus/app/spread.js"), "utf8"), w); const P = w.CampusApp;
  for (const lang of ["hi", "en"]) for (const m of P.messages(lang)) { const [link] = m.text.split("\n").slice(-1); assert.ok(link.startsWith(P.SHARE_URL), m.key + " ends with the app's address"); assert.doesNotMatch(m.text, /tuk-tuk maango|start code|ड्यूटी/i, m.key); }
  assert.deepEqual([P.messages("hi").length, P.posters().length, P.messages("hi", true).length, P.posters(true).length], [P.MESSAGES.length, 2, P.MESSAGES.length + 2, 3]);
  assert.match(P.messages("hi")[2].text, /#join\/student$/); assert.match(P.messages("en", true)[1].text, /[ऀ-ॿ]/, "drivers get the Hindi text in both languages");
});
