// Recompute the stored intervals of the shipped example configurations with
// the same trigger evaluation the tool uses, and report how each example
// transfers to the other swimming videos.
//
//   node scripts/recomputeExampleIntervals.mjs            # report only
//   node scripts/recomputeExampleIntervals.mjs --write    # also rewrite public/configuration/*.json
//
// The trigger code (src/utils/trigger.ts) and the race metadata
// (src/utils/values.tsx) are bundled on the fly with esbuild, so there is a
// single implementation to keep in sync.
import { build } from "esbuild"
import { readFileSync, writeFileSync } from "node:fs"
import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import Papa from "papaparse"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const write = process.argv.includes("--write")

async function bundle(entry) {
  const result = await build({
    entryPoints: [resolve(root, entry)],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
    logLevel: "silent",
    jsx: "automatic",
  })
  const code = result.outputFiles[0].text
  return import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`)
}

const trigger = await bundle("src/utils/trigger.ts")
const values = await bundle("src/utils/values.tsx")

// CSV rows -> { [frameId]: { [swimmerId]: row } }, as the store builds it.
function loadFrames(csvFile) {
  const text = readFileSync(resolve(root, "public/csv", csvFile), "utf8")
  const rows = Papa.parse(text, { header: true, dynamicTyping: true, skipEmptyLines: true, transformHeader: (h) => h.trim() }).data
  const frames = {}
  let min = Infinity, max = -1
  for (const r of rows) {
    if (typeof r.frameId !== "number") continue
    min = Math.min(min, r.frameId); max = Math.max(max, r.frameId)
  }
  for (let i = 0; i < min; i++) frames[i] = null
  for (let i = min; i <= max; i++) frames[i] = {}
  for (const r of rows) if (typeof r.frameId === "number") frames[r.frameId][r.swimmerId] = r
  return frames
}

const videos = values.videoMetaDataList.filter((v) => !/climb/i.test(v.style))
const framesByVideo = new Map()
for (const v of videos) framesByVideo.set(v.name, loadFrames(v.dataCSV))

function fmt(sec) {
  const s = Math.max(0, sec)
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`
}

for (const example of values.exampleList) {
  const file = resolve(root, "public/configuration", example.configuration)
  const raw = readFileSync(file, "utf8")
  const layers = JSON.parse(raw)
  const designed = values.videoMetaDataList.find((v) => v.name.toLowerCase() === example.videoName.toLowerCase())
  if (!designed) continue
  const isClimb = /climb/i.test(designed.style)
  const targets = isClimb ? [designed] : videos
  console.log(`\n== ${example.exampleName} (designed for ${designed.name})`)
  for (const layer of layers) {
    if (!layer.triggerCompList || layer.triggerCompList.length === 0) continue
    const line = [layer.name.trim().padEnd(22)]
    for (const v of targets) {
      const frames = framesByVideo.get(v.name) ?? loadFrames(v.dataCSV)
      const triggers = JSON.parse(JSON.stringify(layer.triggerCompList))
      const intervals = trigger.calIntervalByTrigger(v, frames, { triggerCompList: triggers })
      if (v.name === designed.name && write && !layer.intervalEdited) layer.intervalList = intervals
      const label = intervals.length === 0
        ? "no match"
        : intervals.map((i) => `${fmt(i.relativeStartMoment - v.raceStartTime)}-${fmt(i.relativeEndMoment - v.raceStartTime)}`).join(" ")
      line.push(`${v.distance}m: ${label}`.padEnd(34))
    }
    console.log(line.join(" | "))
  }
  if (write) {
    const pretty = raw.includes("\n")
    writeFileSync(file, pretty ? JSON.stringify(layers, null, 2) + "\n" : JSON.stringify(layers))
    console.log(`wrote ${example.configuration}`)
  }
}
