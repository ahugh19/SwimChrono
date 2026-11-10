// Repair the per-frame CSV of a single-lap race whose distance columns were
// produced as if the race had two laps.
//
//   node scripts/repairSingleLapCsv.mjs public/csv/paris24-women-free-final-50m.csv --distance 50 [--write]
//
// Symptom (paris24-women-free-final-50m.csv as shipped): the swimmers go
// from left to right (direction "return"), but the pipeline assumed a race
// starts with an "advance" lap. It inserted a fake lap at the start (the
// distance climbs 45 m in 0.3 s at 120 m/s), then counted the real lap on
// top of it (distanceSwam 53 -> 92 m), and inserted another fake sprint
// before the finish row (up to 139 m at 272 m/s). distanceRemaining went
// negative, averageSpeed, estimatedCompletionTime, currentLeader and
// distanceToLeader followed.
//
// Repair, per swimmer: the real segment is the run of "return" frames
// between the two fake sprints. There distanceSwam = x_middle (the pool
// coordinate grows from 0 at the start wall to <distance> at the finish).
// The fake frames are re-interpolated between the start wall and the first
// real position, and between the last real position and the finish wall;
// their speed and acceleration are copied from the adjacent real frame.
// Then, for every row: distanceRemaining, averageSpeed and
// estimatedCompletionTime are recomputed from the repaired distance, and
// currentLeader / distanceToLeader are recomputed per frame. The record
// pace positions (x_world, x_olympic, x_personal, x_national) were laid
// out right to left like that fake first lap, so they are mirrored to run
// with the swimmers; a pace that has finished stays at the finish wall
// (<distance>). All other columns are kept verbatim.
import { readFileSync, writeFileSync } from "node:fs"

const args = process.argv.slice(2)
const file = args.find((a) => !a.startsWith("--"))
const distance = Number(args[args.indexOf("--distance") + 1] || 50)
const write = args.includes("--write")
if (!file) { console.error("usage: node scripts/repairSingleLapCsv.mjs <csv> --distance <m> [--write]"); process.exit(1) }

const text = readFileSync(file, "utf8")
const lines = text.split(/\r?\n/).filter((l) => l.length > 0)
if (lines.some((l) => l.includes('"'))) throw new Error("quoted fields are not handled by this script")
const header = lines[0].split(",")
const col = Object.fromEntries(header.map((h, i) => [h, i]))
for (const c of ["frameId", "swimmerId", "x_middle", "distanceSwam", "distanceRemaining", "speed", "acceleration", "averageSpeed", "elapsed", "estimatedCompletionTime", "currentLeader", "distanceToLeader", "direction", "event"]) {
  if (!(c in col)) throw new Error(`missing column ${c}`)
}
const rows = lines.slice(1).map((l) => l.split(","))
if (rows.some((r) => r.length !== header.length)) throw new Error("ragged rows")

const num = (r, c) => Number(r[col[c]])
const set = (r, c, v) => { r[col[c]] = String(v) }
const changed = { rows: 0, cells: 0 }
function put(r, c, v) {
  const s = String(v)
  if (r[col[c]] !== s) { changed.cells += 1; r[col[c]] = s }
}

// ---- per swimmer: rebuild x_middle / distanceSwam / speed / acceleration
const bySwimmer = new Map()
for (const r of rows) {
  const id = r[col.swimmerId]
  if (!bySwimmer.has(id)) bySwimmer.set(id, [])
  bySwimmer.get(id).push(r)
}
const report = []
for (const [id, rs] of bySwimmer) {
  rs.sort((a, b) => num(a, "frameId") - num(b, "frameId"))
  const isFinish = (r) => r[col.event] === "finish"
  const real = rs.map((r, i) => r[col.direction] === "return" && !isFinish(r) ? i : -1).filter((i) => i >= 0)
  if (real.length === 0) throw new Error(`swimmer ${id}: no real segment found`)
  const firstReal = real[0], lastReal = real[real.length - 1]
  const finishIdx = rs.findIndex(isFinish)
  const firstMoving = rs.findIndex((r) => r[col.event] !== "reaction" && num(r, "x_middle") !== 50)
  const preStart = firstMoving < 0 ? 0 : firstMoving
  const x0 = num(rs[firstReal], "x_middle")
  const x1 = num(rs[lastReal], "x_middle")
  const f0 = num(rs[preStart === 0 ? 0 : preStart - 1], "frameId")
  const fFirst = num(rs[firstReal], "frameId")
  const fLast = num(rs[lastReal], "frameId")
  const fFinish = finishIdx >= 0 ? num(rs[finishIdx], "frameId") : fLast
  // derivative artifacts next to the fake sprints, fixed before the fake
  // frames copy their neighbors' values
  for (let i = firstReal; i <= lastReal; i++) {
    if (Math.abs(num(rs[i], "acceleration")) > 30) put(rs[i], "acceleration", rs[i - 1][col.acceleration])
  }
  rs.forEach((r, i) => {
    let x
    if (i < preStart) x = 0                                 // on the block, start wall
    else if (i < firstReal) x = x0 * ((num(r, "frameId") - f0) / Math.max(1, fFirst - f0)) // fake start sprint -> dive
    else if (i <= lastReal) x = Math.min(distance, Math.max(0, num(r, "x_middle")))      // real segment
    else if (finishIdx >= 0 && i >= finishIdx) x = distance // finish wall
    else x = x1 + (distance - x1) * ((num(r, "frameId") - fLast) / Math.max(1, fFinish - fLast)) // fake end sprint
    const d = Math.min(distance, Math.max(0, x))
    put(r, "x_middle", d)
    put(r, "distanceSwam", d)
    put(r, "distanceRemaining", distance - d)
    const ref = i < firstReal ? rs[firstReal] : i > lastReal ? rs[lastReal] : null
    if (ref) {
      put(r, "speed", ref[col.speed])
      put(r, "acceleration", ref[col.acceleration])
    }
  })
  for (const r of rs) {
    const el = num(r, "elapsed"), d = num(r, "distanceSwam"), sp = num(r, "speed")
    put(r, "averageSpeed", el > 0 ? round(d / el, 2) : 0)
    put(r, "estimatedCompletionTime", round(el + (sp > 0 ? (distance - d) / sp : 0), 6))
  }
  report.push(`swimmer ${id}: real segment frames ${fFirst}-${fLast} (x ${x0.toFixed(2)} -> ${x1.toFixed(2)} m), fake start frames ${num(rs[preStart], "frameId")}-${num(rs[firstReal - 1], "frameId")}, fake end frames ${num(rs[lastReal + 1], "frameId")}-${num(rs[finishIdx - 1], "frameId")}, finish ${fFinish}`)
}

// ---- per frame: leader and gap to the leader
const byFrame = new Map()
for (const r of rows) {
  const f = r[col.frameId]
  if (!byFrame.has(f)) byFrame.set(f, [])
  byFrame.get(f).push(r)
}
for (const rs of byFrame.values()) {
  let leader = rs[0]
  for (const r of rs) if (num(r, "distanceSwam") > num(leader, "distanceSwam")) leader = r
  const lead = num(leader, "distanceSwam")
  for (const r of rs) {
    if (r[col.event] === "finish") { put(r, "currentLeader", ""); put(r, "distanceToLeader", ""); continue }
    put(r, "currentLeader", `${Number(leader[col.swimmerId])}.0`)
    put(r, "distanceToLeader", round(lead - num(r, "distanceSwam"), 6))
  }
}

// ---- record pace lines: same direction as the swimmers
const paceCols = ["x_world", "x_olympic", "x_personal", "x_national"].filter((c) => c in col)
for (const r of rows) {
  for (const c of paceCols) {
    const v = num(r, c)
    if (!Number.isFinite(v)) continue
    const mirrored = v === distance ? distance : Math.min(distance, Math.max(0, distance - v))
    put(r, c, mirrored)
  }
}

function round(v, n) { return Number(v.toFixed(n)) }

// ---- sanity: distance in range and non-decreasing per swimmer
for (const [id, rs] of bySwimmer) {
  let prev = -Infinity
  for (const r of rs) {
    const d = num(r, "distanceSwam")
    if (d < 0 || d > distance) throw new Error(`swimmer ${id} frame ${r[col.frameId]}: distance ${d} out of range`)
    if (d < prev - 0.05) throw new Error(`swimmer ${id} frame ${r[col.frameId]}: distance decreases ${prev} -> ${d}`)
    prev = d
  }
}

console.log(report.join("\n"))
console.log(`cells changed: ${changed.cells} of ${rows.length * header.length} (${rows.length} rows)`)
if (write) {
  writeFileSync(file, [header.join(","), ...rows.map((r) => r.join(","))].join("\n") + "\n")
  console.log(`wrote ${file}`)
} else {
  console.log("dry run; pass --write to save")
}
