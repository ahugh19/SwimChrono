import { VideoMetaDataType, TriggerFormProps, SwimmerVideoFrameType, VisIntervalType, SwimmerStatsType, SwimmerVideoDataType, VideoFrameDataType } from "../types"
import { COMPARE_EQUAL, COMPARE_GREATER, COMPARE_GREATER_AND_EQUAL, COMPARE_SMALLER, COMPARE_SMALLER_AND_EQUAL, TRIGGER_COMP_START_END, TRIGGER_COMP_START_DURATION, SUBJECT_raceProgress, SUBJECT_distanceRemaining, SUBJECT_lapProgress, SUBJECT_distanceToNextTurn } from "./values"

// Pure trigger evaluation: no React, no DOM, so it can also run in node
// (scripts/recomputeExampleIntervals.mjs bundles this file).

export const EQUAL_TOLERANCE = 0.1

export function compare(a: any, operator: string, b: any): boolean {
  if (operator === COMPARE_EQUAL || operator === "=") {
    if (typeof a === "string") {
      return a === b
    } else {
      return Math.abs(a - b) <= EQUAL_TOLERANCE;
    }
  } else if (operator === COMPARE_GREATER_AND_EQUAL || operator === ">=") {
    return a >= b;
  } else if (operator === COMPARE_SMALLER_AND_EQUAL || operator === "<=") {
    return a <= b;
  } else if (operator === COMPARE_GREATER || operator === ">") {
    return a > b;
  } else if (operator === COMPARE_SMALLER || operator === "<") {
    return a < b;
  } else {
    throw new Error(`Unsupported operator: ${operator}`);
  }
};

// Like compare, but "equal to" on a number also holds when the value crossed
// the target between the previous frame and this one, so a jump in the data
// cannot skip a threshold.
export function reaches(prev: any, cur: any, operator: string, target: any): boolean {
  if (cur === undefined || cur === null) return false
  if (compare(cur, operator, target)) return true
  if ((operator === COMPARE_EQUAL || operator === "=") && typeof cur === "number" && typeof prev === "number" && typeof target === "number") {
    return (prev - target) * (cur - target) < 0
  }
  return false
}

// Value of a trigger subject for one swimmer. Derived subjects are computed
// from the race metadata so that a trigger transfers between distances.
export function getTriggerSubjectValue(stats: VideoFrameDataType | SwimmerStatsType | undefined, subject: string, meta: VideoMetaDataType): number | string | undefined {
  if (!stats) return undefined
  const distance = meta.distance > 0 ? meta.distance : undefined
  const swum = Number((stats as any).distanceSwam)
  switch (subject) {
    case SUBJECT_raceProgress:
      return distance && Number.isFinite(swum) ? (swum / distance) * 100 : undefined
    case SUBJECT_distanceRemaining:
      return distance && Number.isFinite(swum) ? distance - swum : undefined
    case SUBJECT_lapProgress: {
      const lap = meta.poolLapLength > 0 ? meta.poolLapLength : distance
      if (!lap || !Number.isFinite(swum)) return undefined
      // At the finish the last lap counts as complete instead of wrapping to 0.
      if (distance && swum >= distance) return lap
      return swum - Math.floor(swum / lap) * lap
    }
    case SUBJECT_distanceToNextTurn: {
      // Turns happen at every whole lap before the finish. On the last lap
      // there is no next turn, so the subject has no value and no
      // comparison on it holds (a one-lap race never matches).
      const lap = meta.poolLapLength > 0 ? meta.poolLapLength : undefined
      if (!lap || !distance || !Number.isFinite(swum)) return undefined
      const nextWall = (Math.floor(swum / lap) + 1) * lap
      const atWall = swum - Math.floor(swum / lap) * lap === 0 && swum > 0
      const turnAt = atWall ? swum : nextWall
      if (turnAt >= distance) return undefined
      return turnAt - swum
    }
    default:
      return (stats as any)[subject]
  }
}

export function getLeaderKeyInOneFrame(frame: SwimmerVideoFrameType) {
  let maxDistanceSwam = -1;
  let keyOfMaxDistance = null;
  // Walk each key/value pair.
  for (const [key, value] of Object.entries(frame)) {
    if (value.distanceSwam > maxDistanceSwam) {
      maxDistanceSwam = value.distanceSwam;
      keyOfMaxDistance = key as unknown as number;
    }
  }

  return keyOfMaxDistance;
}

export function getMyKeyInOneFrame(frame: SwimmerVideoFrameType) {
  return 3;
}

export function getMaxFrame(frames: SwimmerVideoDataType) {
  // Pull every key, parse as number, return the maximum.
  const maxKey: number = Math.max(...Object.keys(frames).map(key => parseInt(key, 10)));
  return maxKey
}

// On overlap, keep only the higher-priority interval.
export function clearIntervals(intervals: VisIntervalType[]) {
  // The input array is already ordered by layer priority, so we don't sort here.
  let result: VisIntervalType[] = [];

  // Iterate each layer.
  intervals.forEach((current) => {
    let isAdded = false;

    // Walk the result list and check whether the current layer overlaps any existing entry.
    for (let i = 0; i < result.length; i++) {
      let { startFrame, endFrame } = result[i];
      result[i].triggerConfig = current.triggerConfig
      // The current layer overlaps an existing interval.
      if (!(current.endFrame < startFrame || current.startFrame > endFrame)) {
        // The existing entry already has higher priority; nothing to update.
        // Bail out of the inner loop.
        isAdded = true;
        break;
      }
    }

    // No overlap with any existing interval — append to the result list.
    if (!isAdded) {
      result.push(current);
    }
  });

  // Return the resolved list.
  return result;
}

// Compute the union (merge contiguous / nearby intervals).
function mergeIntervals(intervals: VisIntervalType[], videoMetaData: VideoMetaDataType) {
  if (intervals.length === 0) return [];

  // Sort by start time.
  intervals.sort((a, b) => a.startFrame - b.startFrame);

  let result = [intervals[0]];

  for (let i = 1; i < intervals.length; i++) {
    const prev = result[result.length - 1];
    const current = intervals[i];

    // If the current interval starts before (or right after) the previous one ends, merge them.
    if (current.startFrame <= prev.endFrame || (current.startFrame - prev.endFrame) <= 50) {
      prev.endFrame = Math.max(prev.endFrame, current.endFrame); // expand to the later end
      prev.relativeEndMoment = Math.max(prev.relativeEndMoment, current.relativeEndMoment)
      prev.duration = (prev.endFrame / videoMetaData.framerate) - (prev.startFrame / videoMetaData.framerate)
      prev.isMerged = true
      prev.mergedTriggers = prev.mergedTriggers.length > 0 ? [...prev.mergedTriggers, current.triggerConfig] : [prev.triggerConfig, current.triggerConfig]
    } else {
      result.push(current);
    }
  }

  return result;
}

// Map the user-selected subject onto its raw data field.
export function getSwimmerValue(swimmer: SwimmerStatsType, triggerSubject: string) {
  let value = swimmer[triggerSubject]
  return value
}

export function calIntervalByTrigger(videoMetaData: VideoMetaDataType, frames: SwimmerVideoDataType, triggerFormValues: TriggerFormProps | null) {
  if (!triggerFormValues) return []
  if (!triggerFormValues.triggerCompList) return []
  // sort by priority
  triggerFormValues.triggerCompList.sort((a, b) => (a.priority as number) - (b.priority as number))
  const intervals: VisIntervalType[] = []
  const maxFrame = getMaxFrame(frames)
  const push = (triggerConfig: VisIntervalType["triggerConfig"], startFrame: number, endFrame: number) => {
    intervals.push({
      triggerConfig,
      startFrame,
      endFrame,
      relativeStartMoment: startFrame / videoMetaData.framerate,
      relativeEndMoment: endFrame / videoMetaData.framerate,
      duration: (endFrame - startFrame) / videoMetaData.framerate,
      isMerged: false,
      mergedTriggers: [],
    })
  }
  triggerFormValues.triggerCompList.forEach((triggerConfig) => {
    let startFrame: number | undefined = undefined;
    let endFrame: number | undefined = undefined;
    let inActiveSegment = false; // whether we're currently inside a matched segment
    let prevStartValue: any = undefined
    let prevEndValue: any = undefined
    const minIntervalFrames = Math.round(videoMetaData.framerate * 0.2); // require at least 0.2 s of frames

    for (const [frameId, frame] of Object.entries(frames)) {
      if (!frame) continue;

      const leader = frame[getLeaderKeyInOneFrame(frame) as number]
      const startValue = getTriggerSubjectValue(leader, triggerConfig.subjectStart, videoMetaData)
      const endValue = getTriggerSubjectValue(leader, triggerConfig.subjectEnd, videoMetaData)
      const frameNumber = parseInt(frameId, 10);
      const startMatches = reaches(prevStartValue, startValue, triggerConfig.compareStart, triggerConfig.valueStart)
      const endMatches = reaches(prevEndValue, endValue, triggerConfig.compareEnd, triggerConfig.valueEnd)
      prevStartValue = startValue
      prevEndValue = endValue

      // Step 1: find the first frame that matches the start condition.
      if (!inActiveSegment && startMatches) {
        startFrame = frameNumber;
        inActiveSegment = true; // entered an active segment
        continue;
      }

      // Step 2: while inside the active segment, keep extending endFrame as long as the end condition holds.
      if (startFrame !== undefined && inActiveSegment) {
        if (triggerConfig.triggerType === TRIGGER_COMP_START_END) {
          if (endMatches) {
            endFrame = frameNumber; // keep advancing so endFrame stays at the latest matching frame
          } else if (endFrame !== undefined) {
            // First frame that fails the end condition: the previous one was the real endFrame.
            if (endFrame >= startFrame + minIntervalFrames) push(triggerConfig, startFrame, endFrame)

            // Reset and wait for the next start.
            startFrame = undefined;
            endFrame = undefined;
            inActiveSegment = false;
          }
        } else if (triggerConfig.triggerType === TRIGGER_COMP_START_DURATION) {
          endFrame = startFrame + videoMetaData.framerate * (triggerConfig.valueEnd as number);
          endFrame = Math.min(endFrame, maxFrame); // clamp to the last frame

          if (frameNumber >= endFrame) {
            if (endFrame >= startFrame + minIntervalFrames) push(triggerConfig, startFrame, endFrame)

            startFrame = undefined;
            endFrame = undefined;
            inActiveSegment = false;
          }
        }
      }
    }
    // A start+end segment whose end condition still holds at the last frame
    // runs to the end of the data instead of being dropped.
    if (triggerConfig.triggerType === TRIGGER_COMP_START_END && startFrame !== undefined && endFrame !== undefined && endFrame >= startFrame + minIntervalFrames) {
      push(triggerConfig, startFrame, endFrame)
    }
  })

  return mergeIntervals(intervals, videoMetaData)
}
