import { computeInitialBearingDeg } from './directionalGeofencing';
import { haversineMeters } from './kalmanGps';
import type { ComputedRoute, HanoiRoadEdge } from './routingEngine';
import type { RawSignDetection } from './temporalFilter';

export interface RouteFieldSignEvent {
  progressStart: number;
  progressEnd: number;
  classCode: string;
  confidence: number;
  // Normalized screen position (0..1) inside top-right 65% ROI as vehicle approaches
  anchorX: number;
  anchorY: number;
}

export interface SampledJourneyFrame {
  progress: number;
  lat: number;
  lng: number;
  headingDeg: number;
  currentEdge: HanoiRoadEdge;
  distanceToNextTurnM: number;
  remainingDistanceM: number;
  simulatedDetections: RawSignDetection[];
}

const HANOI_FIELD_SIGN_TIMELINE: RouteFieldSignEvent[] = [
  {
    progressStart: 0.04,
    progressEnd: 0.20,
    classCode: 'R.420_khu_dong_dan_cu',
    confidence: 0.91,
    anchorX: 0.82,
    anchorY: 0.28,
  },
  {
    progressStart: 0.14,
    progressEnd: 0.34,
    classCode: 'R.412_lan_xe_may',
    confidence: 0.94,
    anchorX: 0.62,
    anchorY: 0.18,
  },
  {
    progressStart: 0.16,
    progressEnd: 0.34,
    classCode: 'R.412_lan_oto',
    confidence: 0.92,
    anchorX: 0.36,
    anchorY: 0.18,
  },
  {
    progressStart: 0.36,
    progressEnd: 0.54,
    classCode: 'P.127_50_toc_do_50',
    confidence: 0.95,
    anchorX: 0.84,
    anchorY: 0.32,
  },
  {
    progressStart: 0.54,
    progressEnd: 0.68,
    classCode: 'TL_GREEN',
    confidence: 0.89,
    anchorX: 0.52,
    anchorY: 0.15,
  },
  {
    progressStart: 0.66,
    progressEnd: 0.77,
    classCode: 'P.104_cam_xe_may',
    confidence: 0.88,
    anchorX: 0.30,
    anchorY: 0.22,
  },
  {
    progressStart: 0.72,
    progressEnd: 0.94,
    classCode: 'P.127_50_toc_do_50',
    confidence: 0.93,
    anchorX: 0.85,
    anchorY: 0.34,
  },
];

export function sampleRouteAtProgress(
  route: ComputedRoute,
  rawProgress: number,
  frameWidth = 1280,
  frameHeight = 720,
  injectedSignCodes: string[] = []
): SampledJourneyFrame {
  const progress = Math.max(0, Math.min(1, rawProgress));
  const edges = route.edges;
  const fallbackEdge = edges[0];

  if (!fallbackEdge || route.totalDistanceMeters <= 0) {
    return {
      progress,
      lat: route.origin.lat,
      lng: route.origin.lng,
      headingDeg: 180,
      currentEdge: fallbackEdge,
      distanceToNextTurnM: 0,
      remainingDistanceM: 0,
      simulatedDetections: [],
    };
  }

  const targetDist = progress * route.totalDistanceMeters;
  let accDist = 0;
  let activeEdge = edges[edges.length - 1];
  let localFraction = 1;

  for (const edge of edges) {
    if (targetDist <= accDist + edge.distanceMeters) {
      activeEdge = edge;
      localFraction =
        edge.distanceMeters > 0 ? (targetDist - accDist) / edge.distanceMeters : 0;
      break;
    }
    accDist += edge.distanceMeters;
  }

  // Interpolate across activeEdge.waypoints
  const pts = activeEdge.waypoints;
  let segLengths: number[] = [];
  let polyLen = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = haversineMeters(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    segLengths.push(d);
    polyLen += d;
  }

  let lat = pts[0][0];
  let lng = pts[0][1];
  let headingDeg = 180;

  if (polyLen > 0) {
    const targetSub = localFraction * polyLen;
    let subAcc = 0;
    for (let i = 0; i < segLengths.length; i++) {
      const len = segLengths[i];
      if (targetSub <= subAcc + len || i === segLengths.length - 1) {
        const t = len > 0 ? Math.max(0, Math.min(1, (targetSub - subAcc) / len)) : 0;
        lat = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t;
        lng = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t;
        headingDeg = computeInitialBearingDeg(
          pts[i][0],
          pts[i][1],
          pts[i + 1][0],
          pts[i + 1][1]
        );
        break;
      }
      subAcc += len;
    }
  }

  const distanceToNextTurnM = Math.max(
    0,
    Math.round(activeEdge.distanceMeters * (1 - localFraction))
  );
  const remainingDistanceM = Math.max(
    0,
    Math.round(route.totalDistanceMeters - targetDist)
  );

  // Build simulated bounding boxes approaching smoothly inside the 65% ROI
  const simulatedDetections: RawSignDetection[] = [];
  for (const ev of HANOI_FIELD_SIGN_TIMELINE) {
    if (progress >= ev.progressStart && progress <= ev.progressEnd) {
      // Skip green light if user injected TL_RED override
      if (ev.classCode === 'TL_GREEN' && injectedSignCodes.includes('TL_RED')) {
        continue;
      }
      const span = Math.max(0.01, ev.progressEnd - ev.progressStart);
      const approach = (progress - ev.progressStart) / span; // 0 -> 1 gets larger
      const sizePx = Math.round(44 + approach * 42);
      const x = Math.round(ev.anchorX * frameWidth - sizePx / 2);
      const y = Math.round((ev.anchorY - approach * 0.05) * frameHeight - sizePx / 2);

      simulatedDetections.push({
        classCode: ev.classCode,
        confidence: ev.confidence,
        bbox: { x, y, width: sizePx, height: sizePx },
      });
    }
  }

  injectedSignCodes.forEach((code, idx) => {
    const sizePx = 68;
    const x = Math.round((0.76 + (idx % 2) * 0.1) * frameWidth);
    const y = Math.round((0.20 + Math.floor(idx / 2) * 0.14) * frameHeight);
    simulatedDetections.push({
      classCode: code,
      confidence: 0.96,
      bbox: { x, y, width: sizePx, height: sizePx },
    });
  });

  return {
    progress,
    lat,
    lng,
    headingDeg: Math.round(headingDeg),
    currentEdge: activeEdge,
    distanceToNextTurnM,
    remainingDistanceM,
    simulatedDetections,
  };
}
