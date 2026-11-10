import { VisBboxType, UrlType, VideoType, VisType, EventType, CameraShotType, VideoMetaDataType, GlobalSettingType } from "../types"
import _ from "lodash";
import { COMPARE_EQUAL, COMPARE_GREATER, COMPARE_GREATER_AND_EQUAL, COMPARE_SMALLER, COMPARE_SMALLER_AND_EQUAL, subjectListUnitMeter, subjectListUnitSecond, subjectListUnitMeterPerSquareSecond, subjectListUnitMeterPerSecond, subjectListUnitPercent, videoMetaDataList, DEFAULTSwimFlow2GLOBAL_blur, DEFAULTSwimFlow2GLOBAL_minDuration } from "./values";
import { useEffect, useRef } from 'react';
import { message } from "./feedback"
import { flagBE, flagGB, flagCA, flagCH, flagESP, flagFR, flagIT, flagNL, flagRSA, flagUS, flagGRE, flagCHN, flagJPN } from "./flag";

export function formatTimeNumber(v: number) {
  return `${v > 10 ? v.toString() : "0" + v.toString()}`
}

// Compact clock text for the timeline: "m:ss" or "m:ss.ff" (no hours).
export function formatClock(seconds: number | undefined, decimals = 0) {
  const t = Math.max(0, seconds ?? 0)
  const m = Math.floor(t / 60)
  const s = t - m * 60
  const sText = decimals > 0
    ? s.toFixed(decimals).padStart(3 + decimals, "0")
    : String(Math.floor(s)).padStart(2, "0")
  return `${m}:${sText}`
}

export function formatTime(time: number | undefined) {
  if (time === undefined) {
    return formatTime(0)
  } else {
    const hour = Math.floor(time / 3600)
    const minute = Math.floor((time - hour * 3600) / 60)
    const second = Math.floor(time - hour * 3600 - minute * 60)
    const mSecond = time - hour * 3600 - minute * 60 - second
    return `${formatTimeNumber(hour)}:${formatTimeNumber(minute)}:${formatTimeNumber(second)}.${mSecond.toFixed(3).toString().split(".")[1]}`
    // return `${formatTimeNumber(hour)}:${formatTimeNumber(minute)}:${formatTimeNumber(second)}`  
  }
}

export const testVisItem: VisType = {
  // videoKey-startMoment-x1-y1
  key: "videoKey-startMoment-x1-y1",
  // Vis Start Moment
  startMoment: 0,
  // Vis End Moment
  endMoment: 1,
  // Visualization
  visType: ["number", "flag icon", "text"],
  // Data of Vis
  data: ["lane number", "nation flag", "nation abbreviation", "last name"],
  // Example
  visBbox: {
    x1: 1, y1: 1, x2: 2, y2: 2
  },
  // Morph of Vis
  morph: "Corresponding to the camera perspective",
  // Entering Animation of Vis
  enteringAnimation: "hard cut",
  // Updating Animation of Vis
  updatingAnimation: ["none"],
  // Leaving Animation of Vis
  leavingAnimation: "hard cut",
  // Movement of Vis
  movement: "static",
  // Duration of Vis Display (in second)
  duration: 7,
  // Placement of Vis
  placement: "player",
  // Placement of Vis Relative to
  placementRelativeTo: "front",
  // Camera Shot
  cameraShot: ["others"],
  // Key Events
  keyEvent: "Race Start",
  // Temporal Relation (visualization shows [relation] event)
  temporalRelation: ["before"],
  // Narrative Connection
  narrativeConnection: "none",
  // Narration
  narrationNote: "none",
  // Notes
  note: "none",
  // Issues to solve
  issues: "none",
  highlight: "false",
  // video key
  videoKey: "https://www.youtube.com/watch?v=9sHPbtj5Tj8-0"
}

export const testVis: VisType[] = [
  testVisItem
]

export const testVideoItem: VideoType = {
  key: "https://www.youtube.com/watch?v=9sHPbtj5Tj8-0",
  type: "individual",
  year: 2020,
  style: "freestyle",
  startMoment: 0,
  endMoment: 1,
  visList: testVis,
  gender: "men",
  distance: "1500m",
  level: "final",
  url: "https://www.youtube.com/watch?v=9sHPbtj5Tj8"
}

export function initVideoData(): VideoType[] {
  return []
}

export function initVisData(): VisType[] {
  return []
}

export function initUrlList(): UrlType[] {
  // Default fallback video shipped with the repository so the label tools
  // load with a playable video even when the existing-data fetch fails.
  return [
    {
      key: "video/zip-paris24-women-free-50-final.mp4",
      urlVideoName: "paris24-women-free-final-50m (local)",
      sportsType: "swimming",
      raceLevel: "Olympic",
      year: 2024,
    }
  ]
}

export function initEventList(): EventType[] {
  return []
}

export function initCameraShotList(): CameraShotType[] {
  return []
}

export function initPos(): VisBboxType {
  return {
    x1: -1, y1: -1,
    x2: -1, y2: -1
  }
}

// export function findVideoByKey(videoKey: string, videoList: VideoType[]) {
//   videoList.filter
// }

export function initVisTriggerData() {
  return {
    video: testVideoItem,
    visList: testVis
  }
}

export function initVideoMetaData() {
  return videoMetaDataList[0]
}

export function initGlobalSetting() {
  const defaultGlobalSetting: GlobalSettingType = {
    blur: DEFAULTSwimFlow2GLOBAL_blur,
    minDuration: DEFAULTSwimFlow2GLOBAL_minDuration
  }
  return defaultGlobalSetting
}

export function arrangeGanttItems(listInput: VisType[]): VisType[][] {
  listInput.sort((a, b) => a.startMoment - b.startMoment)
  const rows: VisType[][] = [];
  for (const item of listInput) {
    let placed = false;
    // First try to find a row that already holds items with the same data and no time conflict.
    for (const row of rows) {
      if (row.some(rowItem => _.isEqual(rowItem.data, item.data)) &&
        row.every(rowItem => rowItem.endMoment <= item.startMoment)) {
        row.push(item);
        placed = true;
        break;
      }
    }
    // Otherwise, fall back to any non-conflicting row.
    if (!placed) {
      for (const row of rows) {
        if (row.every(rowItem => rowItem.endMoment <= item.startMoment)) {
          row.push(item);
          placed = true;
          break;
        }
      }
    }
    // Still nothing fits — create a new row.
    if (!placed) {
      rows.push([item]);
    }
  }
  return rows;
}

export function getSymbol(compareStr: string) {
  let res = "="
  switch (compareStr) {
    case COMPARE_EQUAL:
      res = "==="
      break;
    case COMPARE_GREATER:
      res = ">"
      break;
    case COMPARE_GREATER_AND_EQUAL:
      res = ">"
      break;
    case COMPARE_SMALLER:
      res = "<"
      break;
    case COMPARE_SMALLER_AND_EQUAL:
      res = "<="
      break;
    default:
      break
  }
  return res
}

// Trigger evaluation lives in ./trigger; re-exported so existing imports keep working.
export { compare, reaches, getTriggerSubjectValue, getLeaderKeyInOneFrame, getMyKeyInOneFrame, getMaxFrame, clearIntervals, getSwimmerValue, calIntervalByTrigger } from "./trigger"

export function useDeepEffect(callback: any, dependencies: any) {
  const currentDependenciesRef = useRef();

  if (!_.isEqual(currentDependenciesRef.current, dependencies)) {
    console.log('Dependencies changed');
    currentDependenciesRef.current = dependencies;
  }

  useEffect(callback, [currentDependenciesRef.current]);
}

// Unit shown next to a trigger value, derived from the selected subject.
export function getNumberUnit(subjectName: string | undefined) {
  if (!subjectName) return ""
  if (subjectListUnitPercent.indexOf(subjectName) !== -1) return "%"
  if (subjectListUnitMeter.indexOf(subjectName) !== -1) return "m"
  if (subjectListUnitMeterPerSecond.indexOf(subjectName) !== -1) return "m/s"
  if (subjectListUnitMeterPerSquareSecond.indexOf(subjectName) !== -1) return "m/s²"
  if (subjectListUnitSecond.indexOf(subjectName) !== -1) return "s"
  return ""
}

// Sensible spinner step per unit (metres and seconds in tenths, speeds in hundredths).
export function getNumberStep(subjectName: string | undefined) {
  const unit = getNumberUnit(subjectName)
  if (unit === "%") return 1
  if (unit === "m" || unit === "s") return 0.1
  if (unit === "m/s" || unit === "m/s²") return 0.01
  return 1
}

export function generateUUID() {
  let dt = new Date().getTime();
  const uuid = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (dt + Math.random() * 16) % 16 | 0;
    dt = Math.floor(dt / 16);
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
  return uuid;
}

const countryFlags = {
  "France": "FR",
  "FR": "FR",
  "Belgium": "BE",
  "BE": "BE",
  "Netherlands": "NL",
  "netherlands": "NL"
};

export function getFlagEmoji(countryName: string) {
  if (!Object.keys(countryFlags).includes(countryName)) return
  //@ts-ignore
  const countryCode = countryFlags[countryName];
  if (!countryCode) {
    message.error("error in finding country emoji: empty")
  }
  const firstLetter = countryCode.charCodeAt(0) - 65 + 0x1F1E6;
  const secondLetter = countryCode.charCodeAt(1) - 65 + 0x1F1E6;
  return String.fromCodePoint(firstLetter, secondLetter);
}

export function downloadJson(filename: string, text: string) {
  const element = document.createElement('a');
  element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(text));
  element.setAttribute('download', filename);

  element.style.display = 'none';
  document.body.appendChild(element);

  element.click();

  document.body.removeChild(element);
}

export async function readFile(file: File) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = function (e) {
      resolve(e.target?.result)
      message.success(`JSON File ${file.name} reading succeeded`)
    };
    reader.onerror = function (e) {
      // Rejecting the promise if there's an error
      reject(new Error(`JSON File ${file.name} reading failed`))
      message.error(`JSON File ${file.name} reading failed`)
    };
    reader.readAsText(file)
  });
}


export function hexToRgb(hex: string) {
  // Convert hex to rgb.
  let r = 0, g = 0, b = 0;
  // 3-digit hex
  if (hex.length === 4) {
    r = parseInt(hex[1] + hex[1], 16);
    g = parseInt(hex[2] + hex[2], 16);
    b = parseInt(hex[3] + hex[3], 16);
  }
  // 6-digit hex
  else if (hex.length === 7) {
    r = parseInt(hex[1] + hex[2], 16);
    g = parseInt(hex[3] + hex[4], 16);
    b = parseInt(hex[5] + hex[6], 16);
  }
  return { r, g, b };
}

export function lerp(start: number, end: number, t: number) {
  // Linear interpolation.
  return start + (end - start) * t;
}

export function getGradientColor(percentage: number, colorA: string, colorB: string) {
  const t = percentage / 100;
  // Parse color A and color B.
  const { r: rA, g: gA, b: bA } = hexToRgb(colorA);
  const { r: rB, g: gB, b: bB } = hexToRgb(colorB);

  // Compute the interpolated color.
  const r = Math.round(lerp(rA, rB, t));
  const g = Math.round(lerp(gA, gB, t));
  const b = Math.round(lerp(bA, bB, t));

  return `rgb(${r}, ${g}, ${b})`;
}

// netherlands, NL, nl.svg
// france, FR, fr.svg
// canada, CA, ca.svg
// switzerland, CH, ch.svg
// BE, be.svg

export function getFlagSVG(nation: string | null) {

  if (!nation) return ""

  let flag = ''

  switch (nation) {
    case "netherlands":
      flag = flagNL
      break
    case "NL":
      flag = flagNL
      break
    case "france":
      flag = flagFR
      break
    case "FR":
      flag = flagFR
      break
    case "canada":
      flag = flagCA
      break
    case "CA":
      flag = flagCA
      break
    case "switzerland":
      flag = flagCH
      break
    case "CH":
      flag = flagCH
      break
    case "BE":
      flag = flagBE
      break
    case "CHN":
      flag = flagCHN
      break
    case "ITA":
      flag = flagIT
      break
    case "RSA":
      flag = flagRSA
      break
    case "GRE":
      flag = flagGRE
      break
    case "ESP":
      flag = flagESP
      break
    case "GBR":
      flag = flagGB
      break
    case "USA":
      flag = flagUS
      break
    case "FRA":
      flag = flagFR
      break
    case "JPN":
      flag = flagJPN
      break
    case "CAN":
      flag = flagCA
      break
    default:
      flag = flagFR
      break
  }
  return flag
}

export function getNationAbbr(nation: string | null) {
  if (!nation) return
  if (nation.length === 3) return nation.toUpperCase()
  let abbr = ''

  switch (nation) {
    case "netherlands":
      abbr = "NLD"
      break
    case "NL":
      abbr = "NLD"
      break
    case "france":
      abbr = "FRA"
      break
    case "FR":
      abbr = "FRA"
      break
    case "canada":
      abbr = "CAN"
      break
    case "CA":
      abbr = "CAN"
      break
    case "switzerland":
      abbr = "CHE"
      break
    case "CH":
      abbr = "CHE"
      break
    case "BE":
      abbr = "BEL"
      break
    default:
      abbr = "FRA"
      break
  }
  return abbr
}

export function scaleConstantValue(constantValue: number, s: number) {
  return constantValue * s / 100
}