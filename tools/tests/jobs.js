// Council jobs (chunk P): each member can do one job a year; a job uses an Extra hand and counts as the order it runs.
//   jsc tools/tests/jobs.js -- "$PWD"
const ROOT = arguments[0] || ".";
["rules-data", "sim", "data", "people", "play", "actions"].forEach((f) => load(ROOT + "/src/" + f + ".js"));
const R = DolRules, S = DolSim, P = DolPlay;
let problems = 0;
function check(ok, msg) { if (!ok) { problems++; print("  BUG: " + msg); } }
const BOX = {};
P.configure({ store: { store: (k, v) => { BOX[k] = JSON.stringify(v); }, load: (k, f) => (k in BOX ? JSON.parse(BOX[k]) : f), remove: (k) => { delete BOX[k]; } } });

// Every person who can sit on the Council has a job, and every job runs on rules that exist.
["virginia"].forEach((col) => DolPeople.list(col).filter((p) => !p.crown && p.from <= 1775).forEach((p) => check(R.JOBS.some((j) => j.person === p.id), p.name + " has no job")));
R.JOBS.forEach((j) => {
  check(DolPeople.get(j.person), "unknown person in job " + j.id);
  check(j.kind !== "act" || R.ACTS.some((a) => a.id === j.act), "unknown act in job " + j.id);
  check(DolActions.jobName(j.id) !== j.id, "job " + j.id + " has no words");
});

// The engine: one job a year each, shared once-a-year limits, Extra hands, and only your own colony's jobs.
const g = S.newGame(7, { humans: ["virginia"] });
const me = S.ids.indexOf("virginia");
check(!S.validateOrders(g, "virginia", { list: [{ type: "job", job: "drill" }] }).ok, "with no Extra hand there is nobody free for a job");
g.c[me].sl = 2;
const v = (list, id) => S.validateOrders(g, id || "virginia", { list: list });
const job = (j) => ({ type: "job", job: j });
check(v([job("drill"), job("draft-petition")]).ok, "two members, two jobs");
check(!v([job("drill"), job("scout")]).ok, "one member, one job a year");
check(!v([job("drill"), { type: "muster" }]).ok, "a drill is this year's muster");
check(!v([job("draft-petition"), { type: "petition" }]).ok, "a drafted petition is this year's petition");
check(!v([job("drill"), job("draft-petition"), job("write")]).ok, "each job uses an Extra hand");
check(!v([job("drill")], "massachusetts").ok && !v([job("nonsense")]).ok, "jobs of others are refused");
check(!v([job("rally")]).ok, "no rally without a boycott");
check(!v([job("mason-resolves")]).ok, "resolves need their year");
check(v([job("drill")]).cost * 2 - v([{ type: "muster" }]).cost < 0.05, "a drill costs half a muster");

// Each job does what it says, against the same year without it.
function year(state, list) { const o = {}; S.ids.forEach((id) => { o[id] = id === "virginia" ? { list: list } : S.computerOrders(state, id); }); return S.resolveYear(state, o).state; }
const after = (list) => year(g, list).c[me];
const none = after([]);
check(after([job("scout")]).fp > none.fp, "scout raises Frontier Peace");
const drill = after([job("drill")]), muster = after([{ type: "muster" }]);
check(drill.def === muster.def && drill.coin > muster.coin, "drill: same Defense, less Coin");
check(after([job("draft-petition")]).sus <= after([{ type: "petition" }]).sus, "a drafted petition calms no less");
check(after([job("cargo")]).coin > none.coin, "a cargo earns Coin");
check(after([job("write")]).gw > none.gw, "letters raise Goodwill");
check(after([job("raise-aid")]).svc > after([{ type: "aid", to: "common", amount: 10 }]).svc, "raised aid earns more Service");

// The join: only Council members have jobs, the card lists them, and an old save keeps working.
P.start("virginia", 5);
{ P.save(); const rec = JSON.parse(BOX[Object.keys(BOX)[0]]), st = S.restore(rec.snap); st.c[me].sl = 1; rec.snap = S.snapshot(st); BOX[Object.keys(BOX)[0]] = JSON.stringify(rec); P.load(); }
check(!P.addOrder(job("write")).ok, "Lee is not on the Council yet");
const list = DolActions.list({ level: "person", person: "george-washington" });
check(list.length === 2 && list.every((e) => e.kind === "job" && e.gets.length && e.worse.length && e.goodFor.length), "Washington's card offers two jobs");
["peyton-randolph", "george-mason"].forEach((p) => check(DolActions.list({ level: "person", person: p }).length >= 1, p + " has nothing to do"));
const r = P.addOrder(list[0].order);
check(r.ok && P.draft().list[0].person === "george-washington", "the job goes in the draft with his name: " + r.errors);
P.save();
check(P.load() && P.draft().list.length === 1, "a drafted job survives save and load");
check(P.done().ok, "a year with a job resolves");
print(problems ? problems + " problem(s)" : "  ok: Council jobs");
