#!/usr/bin/env node
/**
 * Deterministic generator for seed/riya-ki-shaadi.json ("Riya ki Shaadi").
 * Backend spec sections that drive this file: 2.2 (entities), 4.4 (seed contents),
 * 6.1 (warmth/noise/distanceToExit formulas and thresholds), 7.4 (Sangeet: 96 guests,
 * 10 tables of 10, 20 notified guests), 8.1/8.4 (the one open clash).
 *
 * Run: node seed/generate-seed.mjs   (writes seed/riya-ki-shaadi.json)
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import constants from "../packages/contract/constants.json" with { type: "json" };

const here = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- utilities
let rngState = 0x4b4b5eed;
function rng() {
  rngState |= 0;
  rngState = (rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
const round1 = (n) => Math.round(n * 10) / 10;

const B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
let ulidCounter = 0;
function ulid(prefix) {
  ulidCounter += 1;
  let n = ulidCounter;
  let s = "";
  while (s.length < 20) {
    s = B32[n % 32] + s;
    n = Math.floor(n / 32);
  }
  while (s.length < 26) s = `0${s}`;
  return `${prefix}_01JF8Z${s}`;
}

const T0 = "2026-12-20T07:30:00Z";
let clock = Date.parse(T0);
const iso = () => new Date((clock += 1000)).toISOString();

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Section 6.1 score computation; the same math lives in packages/contract/mocks/scores.ts */
function computeScores(hall, tables, features) {
  const base = hall.indoor ? constants.warmth.baseIndoor : constants.warmth.baseOutdoor;
  const exits = features.filter((f) => constants.exitFeatures.includes(f.type));
  for (const t of tables) {
    let warmth = base;
    let noise = constants.noiseBase;
    for (const f of features) {
      const cfg = constants.features[f.type];
      if (!cfg) continue;
      const d = Math.max(dist(t, f), 0.01);
      const decay = Math.exp(-d / cfg.reachM);
      const strength = f.radiusM ? cfg.strength * (f.radiusM / cfg.reachM) : cfg.strength;
      if (cfg.group === "warm") warmth += strength * decay;
      if (cfg.group === "cold") warmth -= strength * decay;
      if (cfg.group === "loud") noise += strength * decay;
    }
    t.warmth = Math.max(0, Math.min(100, Math.round(warmth)));
    t.noise = Math.max(0, Math.min(100, Math.round(noise)));
    t.distanceToExit = exits.length ? round1(Math.min(...exits.map((f) => dist(t, f)))) : null;
  }
  return tables;
}

const avatarFor = (ageGroup, gender) => ({
  elder: gender === "m" ? "dada" : "dadi",
  adult: gender === "m" ? "papa" : "mummy",
  young: gender === "m" ? "ladka" : "ladki",
  child: gender === "m" ? "munna" : "munni",
}[ageGroup]);

// ---------------------------------------------------------------- identifiers
const WID = "wed_01JF8ZRIYAKISHAADI01";
const famId = {};
const tblId = {};
const ftrId = {};
const EV = {
  haldi: "evt_01JF90HALDI000000000",
  sangeet: "evt_01JF9ASANGEET00000000",
  shaadi: "evt_01JF9BSHAADI0000000000",
};

// ---------------------------------------------------------------- families (12)
const familySpecs = [
  // [side, name, keepTogether, head guest name, size]
  ["ladkiwale", "Sharma parivaar, Lucknow", "must", "Anil Sharma", 10],
  ["ladkiwale", "Verma parivaar, Kanpur", "must", "Rajesh Verma", 8],
  ["ladkiwale", "Gupta parivaar, Kanpur", "prefer", "Suresh Gupta", 7],
  ["ladkiwale", "Iyer parivaar, Chennai", "prefer", "Ram Iyer", 6],
  ["ladkiwale", "Chawla parivaar, Delhi", "prefer", "Vikram Chawla", 6],
  ["ladkiwale", "Khanna parivaar, Delhi", "no", "Sanjay Khanna", 5],
  ["ladkewale", "Malhotra parivaar, Jaipur", "must", "Yash Malhotra", 10],
  ["ladkewale", "Bhatnagar parivaar, Jaipur", "prefer", "Naresh Bhatnagar", 7],
  ["ladkewale", "Sethi parivaar, Ludhiana", "prefer", "Harish Sethi", 7],
  ["ladkewale", "Kapoor parivaar, Amritsar", "prefer", "Girish Kapoor", 7],
  ["ladkewale", "Arora parivaar, Jalandhar", "prefer", "Deepak Arora", 7],
  ["ladkewale", "Mehta parivaar, Ahmedabad", "no", "Nirav Mehta", 4],
];
const families = [];
familySpecs.forEach(([side, name, keepTogether, headName, size], i) => {
  famId[name] = `fam_01JF92${B32[i]}${name.split(" ")[0].toUpperCase().padEnd(12, "0").slice(0, 12)}`;
  families.push({
    id: famId[name], name, side, headGuestId: null, keepTogether,
    headGuestName: headName, targetSize: size,
    version: 1, createdAt: iso(), updatedAt: iso(),
  });
});

// ---------------------------------------------------------------- name pools
const femaleNames = ["Sunita","Kakoli","Lakshmi","Meera","Poonam","Nirmala","Anita","Beena","Devki","Esha","Gauri","Hema","Indu","Jaya","Kavya","Leela","Madhu","Nisha","Payal","Ritu","Sarla","Tanvi","Usha","Vandana","Anjali","Bhavna","Deepa","Farida","Geeta","Ila"];
const maleNames = ["Anil","Rajesh","Suresh","Ramesh","Ram","Vikram","Sanjay","Yash","Naresh","Harish","Girish","Deepak","Nirav","Alok","Arun","Dinesh","Gopal","Kiran","Manoj","Naveen","Prakash","Ravi","Shekhar","Tarun","Umesh","Vivek","Yogesh","Ajay","Bharat","Chandan"];
const youngFemale = ["Riya","Pinky","Priya","Neha","Shreya","Tanisha","Alisha","Nikita","Ritika","Sneha"];
const youngMale = ["Kabir","Bunty","Aryan","Rohan","Kunal","Aman","Varun","Sahil","Nikhil","Imran"];
const childFemale = ["Anshu","Gudiya","Pari","Munni","Babli"];
const childMale = ["Chintu","Pappu","Golu","Bablu","Munna"];

// ---------------------------------------------------------------- guests (96)
const guests = [];
function addGuest(g) {
  const needs = {
    wheelchair: !!(g.needs && g.needs.wheelchair),
    warmSeat: g.ageGroup === "elder" || !!(g.needs && g.needs.warmSeat),
    quietSeat: g.ageGroup === "elder" || !!(g.needs && g.needs.quietSeat),
    nearExit: !!(g.needs && g.needs.nearExit),
  };
  guests.push({
    id: g.id, name: g.name, aliases: g.aliases ?? [], relation: g.relation ?? null,
    side: g.side, familyId: g.familyId ?? null, avatar: g.avatar,
    ageGroup: g.ageGroup, gender: g.gender, needs,
    diet: g.diet ?? (needs.wheelchair || g.ageGroup === "elder" ? "veg" : "nonveg"),
    phone: g.phone ?? null, notes: g.notes ?? null,
    version: 1, createdAt: iso(), updatedAt: iso(),
  });
}

// canonical guests referenced by rules, gossip mocks and clash options
const ids = {
  riya: "gst_01JF91RIYASHARMA00000",
  kabir: "gst_01JF91KABIRMALHOTRA00",
  nani: "gst_01JF91KAMLADEVI000000",
  sharmaUncle: "gst_01JF91RAKESHSHARMA000",
  sureshGupta: "gst_01JF91SURESHGUPTA0000",
  rameshGupta: "gst_01JF91RAMESHGUPTA0000",
  tauji: "gst_01JF91OMPRAKASHMALH00",
  pinky: "gst_01JF91PRIYANKAPINKY000",
  bunty: "gst_01JF91ABHISHEKBUNTY00",
  sudha: "gst_01JF91SUDHASHARMA0000",
  dadiMalhotra: "gst_01JF91SUSHILAMALHOTRA0",
  chachi: "gst_01JF91MEENAMALHOTRA000",
  chitra: "gst_01JF91CHITRAIYER00000",
  meera: "gst_01JF91MEERACHAWLA00000",
  panditji: "gst_01JF91PANDITSHASTRI000",
};

addGuest({ id: ids.riya, name: "Riya Sharma", aliases: ["Riya", "dulhan"], relation: "bride", side: "ladkiwale", familyId: famId["Sharma parivaar, Lucknow"], avatar: "ladki", ageGroup: "young", gender: "f" });
addGuest({ id: ids.kabir, name: "Kabir Malhotra", aliases: ["Kabir", "dulha"], relation: "groom", side: "ladkewale", familyId: famId["Malhotra parivaar, Jaipur"], avatar: "ladka", ageGroup: "young", gender: "m" });
addGuest({ id: ids.nani, name: "Kamla Devi", aliases: ["Nani", "Nani ji"], relation: "bride's maternal grandmother", side: "ladkiwale", familyId: famId["Verma parivaar, Kanpur"], avatar: "dadi", ageGroup: "elder", gender: "f" });
addGuest({ id: ids.sharmaUncle, name: "Rakesh Sharma", aliases: ["Sharma uncle", "Rakesh chacha"], relation: "bride's paternal uncle", side: "ladkiwale", familyId: famId["Sharma parivaar, Lucknow"], avatar: "papa", ageGroup: "adult", gender: "m" });
addGuest({ id: ids.sureshGupta, name: "Suresh Gupta", aliases: ["Suresh ji", "Gupta ji"], relation: "bride's neighbour and family friend", side: "ladkiwale", familyId: famId["Gupta parivaar, Kanpur"], avatar: "papa", ageGroup: "adult", gender: "m" });
addGuest({ id: ids.rameshGupta, name: "Ramesh Gupta", aliases: ["Ramesh ji", "Gupta ji"], relation: "Suresh Gupta's elder brother", side: "ladkiwale", familyId: famId["Gupta parivaar, Kanpur"], avatar: "papa", ageGroup: "adult", gender: "m" });
addGuest({ id: ids.tauji, name: "Om Prakash Malhotra", aliases: ["Tauji", "Tau"], relation: "groom's paternal uncle", side: "ladkewale", familyId: famId["Malhotra parivaar, Jaipur"], avatar: "dada", ageGroup: "elder", gender: "m" });
addGuest({ id: ids.pinky, name: "Priyanka Sharma", aliases: ["Pinky", "Pinky didi"], relation: "bride's cousin", side: "ladkiwale", familyId: famId["Sharma parivaar, Lucknow"], avatar: "ladki", ageGroup: "young", gender: "f" });
addGuest({ id: ids.bunty, name: "Abhishek Malhotra", aliases: ["Bunty", "Bunty bhaiya"], relation: "groom's cousin", side: "ladkewale", familyId: famId["Malhotra parivaar, Jaipur"], avatar: "ladka", ageGroup: "young", gender: "m" });
addGuest({ id: ids.sudha, name: "Sudha Sharma", aliases: ["Sudha bua"], relation: "bride's paternal aunt", side: "ladkiwale", familyId: famId["Sharma parivaar, Lucknow"], avatar: "dadi", ageGroup: "elder", gender: "f", needs: { wheelchair: true } });
addGuest({ id: ids.dadiMalhotra, name: "Sushila Malhotra", aliases: ["Dadi", "Dadi ji"], relation: "groom's paternal grandmother", side: "ladkewale", familyId: famId["Malhotra parivaar, Jaipur"], avatar: "dadi", ageGroup: "elder", gender: "f" });
addGuest({ id: ids.chachi, name: "Meena Malhotra", aliases: ["Chachi"], relation: "groom's aunt", side: "ladkewale", familyId: famId["Malhotra parivaar, Jaipur"], avatar: "mummy", ageGroup: "adult", gender: "f" });
addGuest({ id: ids.chitra, name: "Chitra Iyer", aliases: ["Chitra akka"], relation: "bride's college friend", side: "ladkiwale", familyId: famId["Iyer parivaar, Chennai"], avatar: "ladki", ageGroup: "young", gender: "f" });
addGuest({ id: ids.meera, name: "Meera Chawla", aliases: ["Meera"], relation: "bride's school friend", side: "ladkiwale", familyId: famId["Chawla parivaar, Delhi"], avatar: "ladki", ageGroup: "young", gender: "f" });
addGuest({ id: ids.panditji, name: "Pandit Shastri", aliases: ["Panditji"], relation: "officiating priest", side: "both", familyId: null, avatar: "dada", ageGroup: "elder", gender: "m", needs: { nearExit: true } });

// fill every family to its target size; the canonical guests above already count
const elderTitles = [["Nana", "maternal grandfather"], ["Bua", "paternal aunt"], ["Mama", "maternal uncle"], ["Chacha", "paternal uncle"], ["Maasi", "maternal aunt"], ["Bade Papa", "eldest paternal uncle"]];
for (const fam of families) {
  const surname = fam.name.split(" ")[0];
  while (guests.filter((g) => g.familyId === fam.id).length < fam.targetSize) {
    const have = guests.filter((g) => g.familyId === fam.id).length;
    const made = have + 1;
    const kind = made <= 2 ? "elder" : made <= fam.targetSize - 2 ? "adult" : made === fam.targetSize - 1 ? "young" : "child";
    const gender = rng() < 0.5 ? "f" : "m";
    let first;
    if (kind === "elder") first = gender === "f" ? pick(femaleNames) : pick(maleNames);
    else if (kind === "adult") first = gender === "f" ? pick(femaleNames) : pick(maleNames);
    else if (kind === "young") first = gender === "f" ? pick(youngFemale) : pick(youngMale);
    else first = gender === "f" ? pick(childFemale) : pick(childMale);
    const fullName = `${first} ${surname}`;
    if (guests.some((g) => g.name === fullName)) continue;
    const alias = kind === "elder" ? `${pick(elderTitles)[0]} (${fam.side})` : first;
    addGuest({
      id: ulid("gst"), name: fullName, aliases: [alias],
      relation: kind === "elder" ? `${fam.side === "ladkiwale" ? "bride" : "groom"}'s ${pick(elderTitles)[1]}` : null,
      side: fam.side, familyId: fam.id, avatar: avatarFor(kind, gender), ageGroup: kind, gender,
    });
  }
}
// resolve family heads
for (const fam of families) {
  fam.headGuestId = guests.find((g) => g.familyId === fam.id && g.name === fam.headGuestName)?.id
    ?? guests.find((g) => g.familyId === fam.id)?.id ?? null;
  delete fam.headGuestName;
  delete fam.targetSize;
}

// solo guests so the total is exactly 96
while (guests.length < 96) {
  const gender = rng() < 0.5 ? "f" : "m";
  const ageGroup = pick(["adult", "young", "elder"]);
  const name = `${gender === "f" ? pick(femaleNames) : pick(maleNames)} ${pick(["Joshi", "Trivedi", "Saxena", "Dua"])}`;
  if (guests.some((g) => g.name === name)) continue;
  addGuest({ id: ulid("gst"), name, aliases: [], relation: pick(["photographer friend", "orchestra lead", "mehandi artist", "caterer's manager"]), side: "both", familyId: null, avatar: avatarFor(ageGroup, gender), ageGroup, gender });
}

// ---------------------------------------------------------------- events (3)
const events = [
  { id: EV.haldi, type: "haldi", label: "Haldi", labelHi: "हल्दी", date: "2027-02-12", startTime: "10:00", order: 0, currentPlanId: null },
  { id: EV.sangeet, type: "sangeet", label: "Sangeet", labelHi: "संगीत", date: "2027-02-13", startTime: "19:00", order: 1, currentPlanId: null },
  { id: EV.shaadi, type: "shaadi", label: "Shaadi", labelHi: "शादी", date: "2027-02-14", startTime: "18:30", order: 2, currentPlanId: null },
];
for (const e of events) { e.stats = { invited: 0, attending: 0, seated: 0, openClashes: 0 }; e.version = 1; e.createdAt = iso(); e.updatedAt = iso(); }

// ---------------------------------------------------------------- layouts
function layoutFor(tablesSpec, featuresSpec, hall) {
  const tables = tablesSpec.map((t) => {
    tblId[t.label] = t.id ?? ulid("tbl");
    return {
      id: tblId[t.label], label: t.label, shape: t.shape ?? "round", capacity: t.capacity,
      x: t.x, y: t.y, rotation: 0, accessible: !!t.accessible, reservedFor: t.reservedFor ?? null,
      warmth: 0, noise: 0, distanceToExit: null,
    };
  });
  const features = featuresSpec.map((f) => {
    ftrId[`${f.type}:${f.n}`] = f.id ?? ulid("ftr");
    return { id: ftrId[`${f.type}:${f.n}`], type: f.type, x: f.x, y: f.y, radiusM: f.radiusM ?? null, label: f.label ?? null };
  });
  computeScores(hall, tables, features);
  return { hall, tables, features, computedAt: iso(), version: 1 };
}

// Sangeet: 10 tables of 10 (section 7.4). One heater sits beside Gulab, making Gulab
// the only table with warmth >= 70, which drives the seed's open feature_capacity clash.
const sangeetHall = { widthM: 30, heightM: 20, shape: "rect", indoor: true };
const sangeetLayout = layoutFor(
  [
    { label: "Gulab", capacity: 10, x: 4, y: 7, accessible: true },
    { label: "Chameli", capacity: 10, x: 9, y: 7 },
    { label: "Mogra", capacity: 10, x: 14, y: 7 },
    { label: "Rajnigandha", capacity: 10, x: 19, y: 7 },
    { label: "Kachnar", capacity: 10, x: 24, y: 7 },
    { label: "Kamal", capacity: 10, x: 4, y: 14, accessible: true },
    { label: "Surajmukhi", capacity: 10, x: 9, y: 14 },
    { label: "Juhi", capacity: 10, x: 14, y: 14 },
    { label: "Bela", capacity: 10, x: 19, y: 14 },
    { label: "Nargis", capacity: 10, x: 24, y: 14 },
  ],
  [
    { type: "heater", n: 1, x: 2.5, y: 6.5, label: "Angithi 1" },
    { type: "door", n: 1, x: 15, y: 20, label: "Main door" },
    { type: "ramp", n: 1, x: 13, y: 20, label: "Wheelchair ramp" },
    { type: "stage", n: 1, x: 15, y: 1, label: "Sangeet stage" },
    { type: "dj_speaker", n: 1, x: 20, y: 1, label: "DJ speaker left" },
    { type: "dj_speaker", n: 2, x: 10, y: 1, label: "DJ speaker right" },
    { type: "buffet", n: 1, x: 28, y: 10, label: "Buffet counter" },
    { type: "ac_vent", n: 1, x: 28, y: 18, label: "AC vent" },
    { type: "washroom", n: 1, x: 0, y: 19, label: "Washrooms" },
  ], sangeetHall);

// Haldi: outdoor lawn, 6 tables of 8, one bonfire
const haldiLayout = layoutFor(
  [
    { label: "Table 1", capacity: 8, x: 4, y: 6 }, { label: "Table 2", capacity: 8, x: 10, y: 6 },
    { label: "Table 3", capacity: 8, x: 16, y: 6 }, { label: "Table 4", capacity: 8, x: 4, y: 12 },
    { label: "Table 5", capacity: 8, x: 10, y: 12 }, { label: "Table 6", capacity: 8, x: 16, y: 12 },
  ],
  [
    { type: "bonfire", n: 1, x: 10, y: 9, label: "Haldi bonfire" },
    { type: "open_side", n: 1, x: 0, y: 8, label: "Open lawn side" },
    { type: "door", n: 2, x: 12, y: 16, label: "Lawn gate" },
    { type: "buffet", n: 2, x: 22, y: 8, label: "Chai counter" },
  ], { widthM: 24, heightM: 16, shape: "rect", indoor: false });

// Shaadi: banquet, 12 tables of 10, mandap
const shaadiTableSpecs = [];
for (let i = 0; i < 12; i += 1) {
  shaadiTableSpecs.push({ label: `Table ${i + 1}`, capacity: 10, x: 6 + (i % 6) * 6, y: i < 6 ? 9 : 16, accessible: i === 0 || i === 6 });
}
const shaadiLayout = layoutFor(shaadiTableSpecs, [
  { type: "mandap", n: 1, x: 20, y: 2, label: "Pheras mandap" },
  { type: "door", n: 3, x: 20, y: 25, label: "Banquet door" },
  { type: "ramp", n: 2, x: 22, y: 25, label: "Ramp" },
  { type: "stage", n: 2, x: 20, y: 6, label: "Phere stage" },
  { type: "ac_vent", n: 2, x: 0, y: 12, label: "AC vent A" },
  { type: "buffet", n: 3, x: 38, y: 12, label: "Dinner buffet" },
], { widthM: 40, heightM: 25, shape: "rect", indoor: true });

// ---------------------------------------------------------------- RSVPs
const rsvps = { [EV.haldi]: {}, [EV.sangeet]: {}, [EV.shaadi]: {} };
for (const g of guests) {
  for (const [evtKey, evId] of Object.entries(EV)) {
    const isCore = [ids.riya, ids.kabir, ids.nani, ids.sudha, ids.tauji, ids.dadiMalhotra].includes(g.id);
    const p = evtKey === "haldi" ? 0.55 : evtKey === "sangeet" ? 0.8 : 0.9;
    const r = rng();
    let status;
    if (isCore || r < p) status = "yes";
    else if (r < p + 0.05) status = "maybe";
    else if (r < p + 0.13) status = "no";
    else status = "pending";
    rsvps[evId][g.id] = status;
  }
}
for (const id of Object.values(ids)) rsvps[EV.sangeet][id] = "yes";

// the 14 warm-seat elders for the open feature_capacity clash all attend the Sangeet
const elderPool = [ids.nani, ...guests.filter((g) => g.ageGroup === "elder" && g.id !== ids.nani).map((g) => g.id)];
const warmGuestIds = [...new Set(elderPool)].slice(0, 14);
for (const id of warmGuestIds) rsvps[EV.sangeet][id] = "yes";

// ---------------------------------------------------------------- rules (18)
function rule(n, r) {
  return {
    id: `con_01JF95RULE${String(n).padStart(2, "0")}000000`,
    type: r.type, strength: r.strength ?? "soft", weight: r.weight ?? (r.strength === "hard" ? 100 : 50),
    subjects: r.subjects, target: r.target ?? null,
    scope: r.scope ?? { allEvents: true },
    source: r.source ?? { kind: "manual" },
    status: r.status ?? "active",
    reasonText: r.reasonText ?? "", reasonTextEn: r.reasonTextEn ?? "",
    createdAt: iso(), updatedAt: iso(), version: 1,
    ...(r.confidence !== undefined ? { confidence: r.confidence } : {}),
    ...(r.blockedBy ? { blockedBy: r.blockedBy } : {}),
  };
}
const S = (id) => ({ kind: "guest", id });
const F = (name) => ({ kind: "family", id: famId[name] });
const rules = [];
const adultOf = (familyName) => guests.find((g) => g.familyId === famId[familyName] && g.ageGroup === "adult").id;

rules.push(rule(1, { type: "apart", strength: "hard", subjects: [S(ids.sharmaUncle), S(ids.sureshGupta)], reasonText: "2019 se baat band hai", reasonTextEn: "They have not spoken since 2019", source: { kind: "gossip", gossipId: "gsp_01JF96SEEDGOSSIP000", quotes: ["Sharma uncle ko Gupta ji se door rakhna, dono ki 2019 se baat band hai"] } }));
rules.push(rule(2, { type: "near_feature", strength: "hard", subjects: [S(ids.nani)], target: { featureType: "heater" }, reasonText: "Nani ke ghutne kharab hain, heater ke paas", reasonTextEn: "Nani's knees are bad; keep her near the heater", source: { kind: "gossip", gossipId: "gsp_01JF96SEEDGOSSIP000", quotes: ["Nani ko heater ke paas bithana, unke ghutne kharab hain"] } }));
rules.push(rule(3, { type: "away_from_feature", strength: "hard", subjects: [S(ids.tauji)], target: { featureType: "dj_speaker" }, reasonText: "Tauji ko shor se sar dukhta hai", reasonTextEn: "Loud noise gives Tauji a headache", scope: { eventIds: [EV.sangeet] } }));
rules.push(rule(4, { type: "together", strength: "soft", weight: 60, subjects: [S(ids.pinky), S(ids.bunty)], reasonText: "Pinky aur Bunty ko saath bitha do", reasonTextEn: "Seat Pinky and Bunty together if possible", status: "proposed", confidence: 0.88, source: { kind: "gossip", gossipId: "gsp_01JF96SEEDGOSSIP000", quotes: ["Ho sake to Pinky aur Bunty ko saath bitha dena"] } }));
rules.push(rule(5, { type: "kids_with_family", strength: "hard", subjects: [F("Sharma parivaar, Lucknow"), F("Malhotra parivaar, Jaipur")], reasonText: "Bachche apni mummy ke saath hi baithenge", reasonTextEn: "Children sit with their own family" }));
rules.push(rule(6, { type: "accessible_seat", strength: "hard", subjects: [S(ids.sudha)], reasonText: "Sudha bua wheelchair par hain", reasonTextEn: "Sudha bua uses a wheelchair; she needs an accessible table" }));
rules.push(rule(7, { type: "fixed_table", strength: "soft", weight: 50, subjects: [S(ids.dadiMalhotra)], target: { tableId: tblId["Gulab"] }, reasonText: "Dadi sirf Gulab table par baithengi", reasonTextEn: "Dadi insists on the Gulab table", scope: { eventIds: [EV.sangeet] } }));
rules.push(rule(8, { type: "not_table", strength: "soft", weight: 30, subjects: [F("Iyer parivaar, Chennai")], target: { tableId: tblId["Surajmukhi"] }, reasonText: "Iyer parivaar ko DJ se door bithao", reasonTextEn: "Keep the Iyer family away from the DJ-side table", scope: { eventIds: [EV.sangeet] } }));
rules.push(rule(9, { type: "same_side_mix", strength: "soft", weight: 40, subjects: [F("Sharma parivaar, Lucknow"), F("Malhotra parivaar, Jaipur")], reasonText: "Do tables par dono side ke log mila kar bithao", reasonTextEn: "Keep two icebreaker tables mixed across both sides", scope: { eventIds: [EV.sangeet] } }));
rules.push(rule(10, { type: "apart", strength: "soft", weight: 70, subjects: [S(adultOf("Arora parivaar, Jalandhar")), S(adultOf("Sethi parivaar, Ludhiana"))], reasonText: "Arora aur Sethi uncle ki ladai ho jaati hai, door bithao", reasonTextEn: "The Arora and Sethi uncles argue; keep them apart" }));
rules.push(rule(11, { type: "together", strength: "soft", weight: 85, subjects: [F("Gupta parivaar, Kanpur")], reasonText: "Gupta parivaar ek saath baithe", reasonTextEn: "Keep the Gupta family together" }));
// rules 12-14: hard warm-seat rules covering all 14 elders at the Sangeet -> feature_capacity clash
rules.push(rule(12, { type: "near_feature", strength: "hard", subjects: warmGuestIds.slice(0, 5).map(S), target: { featureType: "heater" }, reasonText: "Bade buzurg heater ke paas baithenge", reasonTextEn: "The elders need seats near the heater", scope: { eventIds: [EV.sangeet] } }));
rules.push(rule(13, { type: "near_feature", strength: "hard", subjects: warmGuestIds.slice(5, 10).map(S), target: { featureType: "heater" }, reasonText: "Thand mein garmi zaroori hai", reasonTextEn: "They cannot sit in the cold corner", scope: { eventIds: [EV.sangeet] } }));
rules.push(rule(14, { type: "near_feature", strength: "hard", subjects: warmGuestIds.slice(10, 14).map(S), target: { featureType: "heater" }, reasonText: "Ghutne kharab hain, garam jagah do", reasonTextEn: "Warm seats for the remaining elders", scope: { eventIds: [EV.sangeet] } }));
rules.push(rule(15, { type: "away_from_feature", strength: "soft", weight: 60, subjects: [S(ids.chitra), S(ids.meera)], target: { featureType: "dj_speaker" }, reasonText: "Chitra aur Meera DJ se door rahen", reasonTextEn: "Chitra and Meera prefer to sit away from the DJ", scope: { eventIds: [EV.sangeet] } }));
rules.push(rule(16, { type: "together", strength: "soft", weight: 40, subjects: [F("Kapoor parivaar, Amritsar")], reasonText: "Kapoor cousins ek table par", reasonTextEn: "Seat the Kapoor cousins at one table" }));
rules.push(rule(17, { type: "not_table", strength: "soft", weight: 30, subjects: [S(ids.chachi)], target: { tableId: tblId["Mogra"] }, reasonText: "Chachi Mogra table pasand nahi karti", reasonTextEn: "Chachi does not like the Mogra table", scope: { eventIds: [EV.sangeet] } }));
rules.push(rule(18, { type: "together", strength: "soft", weight: 70, subjects: [F("Bhatnagar parivaar, Jaipur")], reasonText: "Bhatnagar parivaar saath mein", reasonTextEn: "Keep the Bhatnagar family together", status: "disabled" }));

// ---------------------------------------------------------------- Sangeet plan v1 (section 7.4)
const sangeetAttending = guests.filter((g) => rsvps[EV.sangeet][g.id] === "yes");
const tablesOrder = ["Gulab", "Kamal", "Chameli", "Surajmukhi", "Mogra", "Juhi", "Rajnigandha", "Bela", "Kachnar", "Nargis"].map((l) => tblId[l]);
const assignments = {};
const unseated = [];
const fill = Object.fromEntries(tablesOrder.map((t) => [t, 0]));
// Gulab takes 10 warm/elderly guests first (the plan predates the extra warm rules)
const gulabFirst = [...new Set([ids.nani, ids.sudha, ids.dadiMalhotra, ids.panditji, ids.tauji, ...warmGuestIds])];
let gi = 0;
for (const gid of gulabFirst) {
  if (assignments[gid] || !sangeetAttending.some((g) => g.id === gid) || fill[tblId["Gulab"]] >= 10) continue;
  assignments[gid] = { tableId: tblId["Gulab"], seat: gi++, locked: gid === ids.nani, notified: false, notifiedAt: null };
  fill[tblId["Gulab"]] += 1;
}
let ti = 1;
for (const g of sangeetAttending) {
  if (assignments[g.id]) continue;
  while (ti < tablesOrder.length && fill[tablesOrder[ti]] >= 10) ti += 1;
  if (ti >= tablesOrder.length) { unseated.push(g.id); continue; }
  assignments[g.id] = { tableId: tablesOrder[ti], seat: fill[tablesOrder[ti]], locked: false, notified: false, notifiedAt: null };
  fill[tablesOrder[ti]] += 1;
}
// 20 guests notified (section 7.4), starting with Gulab's occupants
const notifiedGuests = [...new Set([...Object.keys(assignments).filter((id) => assignments[id].tableId === tblId["Gulab"]), ...sangeetAttending.map((g) => g.id)])].slice(0, 20);
for (const gid of notifiedGuests) { assignments[gid].notified = true; assignments[gid].notifiedAt = "2026-12-20T09:00:00Z"; }
assignments[ids.sudha].locked = true;

const PLAN_ID = "pln_01JF98SANGEETV1000000";
const warmTables = sangeetLayout.tables.filter((t) => t.warmth >= constants.scoreThresholds.warmWarmth);
const sangeetPlan = {
  id: PLAN_ID, eventId: EV.sangeet, versionNo: 1, basedOnPlanId: null,
  assignments, unseated,
  score: {
    total: 87, softSatisfied: 41, softTotal: 47,
    warmthMet: Math.min(warmGuestIds.length, warmTables.reduce((a, t) => a + t.capacity, 0)),
    warmthNeeded: warmGuestIds.length,
  },
  violations: [{ ruleId: rules[3].id, guestIds: [ids.pinky, ids.bunty], penalty: 600 }],
  diff: null, origin: "solver",
  tablesView: sangeetLayout.tables.map((t) => ({
    tableId: t.id,
    guestIds: Object.entries(assignments).filter(([, a]) => a.tableId === t.id).map(([gid]) => gid),
    fill: Object.values(assignments).filter((a) => a.tableId === t.id).length,
    capacity: t.capacity, warmth: t.warmth,
    flags: [
      t.warmth >= constants.scoreThresholds.warmWarmth ? "warm" : null,
      t.noise <= constants.scoreThresholds.quietNoise ? "quiet" : null,
      t.accessible ? "accessible" : null,
    ].filter(Boolean),
  })),
  version: 1, createdAt: "2026-12-20T08:00:00Z", updatedAt: "2026-12-20T08:00:00Z",
};
events.find((e) => e.id === EV.sangeet).currentPlanId = PLAN_ID;

// ---------------------------------------------------------------- the one open clash
const clashId = "clh_01JF99WARMSEATCLASH000";
const openClash = {
  id: clashId, eventId: EV.sangeet, status: "open", kind: "feature_capacity",
  headline: "Heater ke paas sirf 10 kursiyan hain, par 14 logon ko garam jagah chahiye!",
  headlineEn: "Only 10 seats near the heater, but 14 guests need warmth!",
  explanation: "14 guests need a warm seat. Only Table Gulab (10 seats) has warmth above 70.",
  explanationEn: "14 guests need a warm seat. Only Table Gulab (10 seats) has warmth above 70.",
  ruleIds: [rules[11].id, rules[12].id, rules[13].id],
  guestIds: warmGuestIds,
  options: [
    { id: "opt_add_heater", label: "Ek aur heater lagao", labelEn: "Add one more heater", effect: "Adds a heater next to Table Chameli (layout change)", effectEn: "Adds a heater next to Table Chameli (layout change)", cost: "low", recommended: true },
    { id: "opt_soften", label: "4 logon ki garam-jagah wali maang optional kar do", labelEn: "Soften the warm-seat rules of 4 guests", effect: "Turns 4 youngest warm-seat rules soft", effectEn: "Turns 4 youngest warm-seat rules soft", cost: "medium" },
    { id: "opt_bigger_table", label: "Gulab table ko 14 kursiyon wala bana do", labelEn: "Make Gulab a 14-seat table", effect: "Changes Gulab to a 14-seat long table", effectEn: "Changes Gulab to a 14-seat long table", cost: "low" },
  ],
  resolvedOptionId: null, detectedBy: "precheck",
  createdAt: "2026-12-20T08:05:00Z", updatedAt: "2026-12-20T08:05:00Z", version: 1,
};

// ---------------------------------------------------------------- stats
const attendingOf = (eid) => guests.filter((g) => rsvps[eid][g.id] === "yes").length;
for (const e of events) {
  e.stats = {
    invited: guests.length,
    attending: attendingOf(e.id),
    seated: e.currentPlanId ? Object.keys(sangeetPlan.assignments).length : 0,
    openClashes: openClash.eventId === e.id ? 1 : 0,
  };
}
const wedding = {
  id: WID, blank: "Riya", title: "Riya ki Shaadi", date: "2027-02-14", city: "Jaipur",
  sides: { ladkewale: { label: "Malhotra parivaar" }, ladkiwale: { label: "Sharma parivaar" } },
  coverAvatar: "ladki", ownerId: "seed-demo-user",
  stats: {
    guests: guests.length, events: events.length, openClashes: 1,
    seatedPct: Math.round((Object.keys(sangeetPlan.assignments).length / Math.max(attendingOf(EV.sangeet), 1)) * 100),
  },
  version: 1, createdAt: T0, updatedAt: iso(),
};

const seed = {
  seedMeta: { name: "riya-ki-shaadi", generatedBy: "seed/generate-seed.mjs", specSection: "docs/01-requirements-backend-spec.md section 4.4", generatedAt: iso() },
  wedding, events, families, guests, rules,
  rsvps,
  layouts: { [EV.haldi]: haldiLayout, [EV.sangeet]: sangeetLayout, [EV.shaadi]: shaadiLayout },
  plans: { [EV.sangeet]: [sangeetPlan] },
  currentPlans: { [EV.sangeet]: sangeetPlan },
  openClashes: [openClash],
};

// ---------------------------------------------------------------- assertions (section 4.4)
const assert = (cond, msg) => { if (!cond) throw new Error(`seed assertion failed: ${msg}`); };
assert(guests.length === 96, `96 guests (got ${guests.length})`);
assert(families.length === 12, `12 families (got ${families.length})`);
assert(events.length === 3, `3 events (got ${events.length})`);
assert(rules.length === 18, `18 rules (got ${rules.length})`);
assert(seed.openClashes.length === 1 && openClash.status === "open", "1 open clash");
assert(sangeetLayout.tables.length === 10 && sangeetLayout.tables.every((t) => t.capacity === 10), "Sangeet has 10 tables of 10");
assert(Object.values(assignments).filter((a) => a.notified).length === 20, "20 notified guests in the Sangeet plan");
assert(warmGuestIds.length === 14, "14 warm-seat guests");
assert(warmTables.length === 1 && warmTables[0].id === tblId["Gulab"], `exactly one warm table, Gulab (got ${warmTables.map((t) => t.label).join(",")})`);
assert(warmTables[0].capacity === 10, "the warm table has 10 seats");
assert(new Set(guests.map((g) => g.avatar)).size === 8, "all 8 avatar keys used");
assert(unseated.length === 0, "no unseated guests in the seeded plan");

const out = `${here}/riya-ki-shaadi.json`;
writeFileSync(out, `${JSON.stringify(seed, null, 2)}\n`);
console.log(`wrote ${out}: ${guests.length} guests, ${families.length} families, ${events.length} events, ${rules.length} rules, ${seed.openClashes.length} open clash, warm tables: ${warmTables.map((t) => t.label).join(",")}`);
