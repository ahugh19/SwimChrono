# Adding a New Video

Each race in *SwimChrono* is made of three assets (plus one optional):

| Asset | Location | Role |
|---|---|---|
| Video file (`.mp4`) | `public/video/` | The from-above race footage shown in the player |
| Per-frame data (`.csv`) | `public/csv/` | One row per swimmer per frame; drives every visualization |
| Metadata entry | `src/utils/values.tsx` → `videoMetaDataList` | Registers the race in the Header dropdown and links video + CSV |
| Example configuration (`.json`, optional) | `public/configuration/` + `exampleList` | Pre-authored layer setups loadable from the Header |

The first entry of `videoMetaDataList` is the default race loaded on start.

## 1. Drop the video in `public/video/`

Use a compressed mp4 (the shipped `zip-*.mp4` files are compressed versions), and make sure the `moov` atom is at the start of the file so the browser can start playing before the whole file is downloaded:

```bash
ffmpeg -i my-race.mp4 -c copy -movflags +faststart public/video/my-race.mp4
```
If you plan to commit it, keep it **under GitHub's 100 MB per-file limit**.

## 2. Add the per-frame CSV in `public/csv/`

One row per swimmer per frame. `frameId` is the video frame index
(`video time in seconds × framerate`), and `swimmerId` is the lane index
starting at 0. Use a shipped file such as
`public/csv/paris24-men-back-final-100m.csv` as a column reference.

> **One-lap races.** The shipped 50 m file had to be repaired: the pipeline
> assumed the first lap goes right to left and produced distance columns
> as if the race had two laps. `node scripts/repairSingleLapCsv.mjs
> public/csv/<file>.csv --distance 50 --write` rebuilds `distanceSwam`,
> `distanceRemaining`, `averageSpeed`, `estimatedCompletionTime`,
> `currentLeader` and `distanceToLeader` from the tracked position
> (`x_middle`) and mirrors the record pace lines (`x_world`, `x_olympic`,
> `x_personal`, `x_national`) to run with the swimmers; run it without
> `--write` first to see what it would change.
> Check `distanceSwam` of a new CSV before shipping it: it must grow from 0
> to the race distance and never exceed it.

The authoritative column/event specification is the `formats.csv.swimflow`
format in the [sportsdata](https://github.com/centralelyon/sportsdata)
repository. You can validate your CSV with:

```bash
python3 -m sportsdata.validators.cli \
  --format formats.csv.swimflow \
  public/csv/my-race.csv
```

> **Where do these CSVs come from?** The shipped per-frame CSVs are not
> written by hand. They are generated from the raw annotation CSVs (the
> sportsdata/aquanote cycles format, one file per lane) by our data
> processing pipeline: it aligns the annotation columns (`strokeCount`,
> `strokeDistance`), inserts the frames between strokes, adds swimmer
> metadata and records, computes speed / acceleration / elapsed time /
> predictions (winner, distance to leader, next passing), and merges
> everything into the final per-frame wide table. The processing scripts
> will be released in a future version.

## 3. Register the race in `videoMetaDataList`

Open `src/utils/values.tsx`, find `videoMetaDataList`, and append a copy of
this template:

```ts
{
  "name": "my-race",                    // unique id, shown in the Header dropdown
  "lanes": 8,                           // number of lanes in the pool
  "raceStartTime": 13.94,               // seconds into the video when the race starts
  "dataCSV": "my-race.csv",             // file name inside public/csv/
  "framerate": 50,                      // fps of the video (frameId in the CSV uses it too)
  "distance": 50,                       // race distance in meters
  "poolLapLength": 50,                  // pool length in meters
  "gender": "women",                    // "men" | "women" | "mixed"
  "year": 2024,
  "type": "individual",                 // race type, e.g. "individual"
  "style": "freestyle",                 // stroke, e.g. "freestyle" | "backstroke" | ...
  "level": "Olympic",                   // free-text competition level
  "videoName": "my-race",
  "video": "video/my-race.mp4",         // path relative to public/
  "note": "my-race",
  "swimmersInfo": [                     // one entry per lane, swimmerId = lane index
    { "name": "SWIMMER One", "nationality": "USA", "swimmerId": 0 },
    { "name": "SWIMMER Two", "nationality": "FRA", "swimmerId": 1 }
    // ...
  ]
}
```

## 4. (Optional) Ship an example configuration

Author layers in the tool, export the configuration from the Header
(**Export** button), place the JSON in `public/configuration/`, and add an
entry to `exampleList` in `src/utils/values.tsx`:

```ts
{
  videoName: "my-race",                 // must match the metadata "name"
  exampleName: "My Example",
  configuration: "my-example.json"      // file name inside public/configuration/
}
```

## 5. See it in the tool

```bash
yarn run dev
```

Open the tool's main page and pick the new race in the Header dropdown
(the `/visualization` route is the cross-race statistics view, not the
authoring interface).
If the video plays but visualizations stay empty, check that `dataCSV`
points to the right file and that `framerate` / `raceStartTime` match the
video.

## Roadmap: a dynamic video index

Right now the video list is hard-coded in `videoMetaDataList`. A more
scalable setup — which we have been working on in related projects — would
be:

1. a folder that contains all the videos (e.g. `public/videos/`),
2. an index that lists those videos with metadata (race type, …),
3. individual per-video metadata files as JSON,

so that adding/removing videos only requires regenerating the index, with
no code change. This needs some adaptation and a small (e.g. Python)
backend, so it is out of scope for this replicability version.

Related resources:

* [aquanote](https://github.com/centralelyon/aquanote) — a tool to annotate
  swimming videos with cycles and generate the from-above video (like the
  ones used in *SwimFlow* / *SwimChrono*). It stores the JSON metadata and
  the cycles CSV separately from the video, includes sample videos with
  various race formats, and mirrors an online collection of 1000+ recorded
  videos. [Online demo](https://centralelyon.github.io/aquanote/?competition=2025_courses_demo&course=2025_courses_demo_freestyle_femmes_50_finale&source=static&apiUrl=https%3A%2F%2Frandou.liris.cnrs.fr%2Fvizapi%2Faquanote&data=2025_courses_demo_freestyle_femmes_50_finale.csv).
* [sportsdata](https://github.com/centralelyon/sportsdata) — strict
  JSON/CSV format specifications (columns and event values) shared across
  these tools; it includes the *SwimFlow*/*SwimChrono* CSV format and a
  validator CLI. The same format family is planned for other sports
  (climbing, boxing, table tennis).
