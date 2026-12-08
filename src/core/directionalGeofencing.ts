import { haversineMeters } from './kalmanGps';

export type CameraTypeCode = 1 | 2 | 3;

export interface AiCameraRecord {
  camera_id: string;
  latitude: number;
  longitude: number;
  bearing_angle: number; // 0..360 lens pointing direction
  camera_type: CameraTypeCode; // 1: Vượt đèn/sai làn; 2: Bắn tốc độ; 3: Cấm dừng đỗ
  speed_limit_moto: number;
  speed_limit_car: number;
  road_name: string;
  is_verified: 0 | 1;
}

export type CameraAlertTier = 'APPROACH_300M' | 'TRACKING_200M' | 'NEAR_100M';

export interface CameraAlertMatch {
  camera: AiCameraRecord;
  distanceMeters: number;
  bearingDeltaDeg: number;
  alertTier: CameraAlertTier;
  ttsMessage: string | null;
  shouldBeep: boolean;
  shouldBlinkIcon: boolean;
}

export interface VehiclePose {
  lat: number;
  lng: number;
  headingDeg: number;
}

function posMod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

export function angularDifferenceDeg(a: number, b: number): number {
  return Math.abs(posMod(a - b + 180, 360) - 180);
}

export function computeInitialBearingDeg(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLambda = toRad(lng2 - lng1);

  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return posMod(toDeg(Math.atan2(y, x)), 360);
}

/**
 * Section 5.2: 4-Step Directional Geofencing for AI Penalty Cameras (1Hz loop)
 *  Step 1: Bounding Box Spatial Filter (±0.005 deg ~ 550m)
 *  Step 2: Exact Haversine distance d <= 400m
 *  Step 3: Bearing Match: Delta = abs(((H_user - (B_cam + 180) + 180) mod 360) - 180) <= 30°
 *          + forward-cone check so alert clears once vehicle passes the camera coordinate
 *  Step 4: Two-tier alert activation (250..320m TTS voice, <=100m short beep + blinking icon)
 */
export function evaluateDirectionalCameras(
  pose: VehiclePose,
  cameras: AiCameraRecord[]
): CameraAlertMatch[] {
  const matches: CameraAlertMatch[] = [];

  for (const cam of cameras) {
    // Step 1: Bounding Box pre-filter (±0.005°)
    if (
      Math.abs(cam.latitude - pose.lat) > 0.005 ||
      Math.abs(cam.longitude - pose.lng) > 0.005
    ) {
      continue;
    }

    // Step 2: Haversine distance filter (<= 400m)
    const d = haversineMeters(pose.lat, pose.lng, cam.latitude, cam.longitude);
    if (d > 400) {
      continue;
    }

    // Step 3: Camera lens bearing matching (±30°)
    const idealVehicleHeading = posMod(cam.bearing_angle + 180, 360);
    const delta = angularDifferenceDeg(pose.headingDeg, idealVehicleHeading);
    if (delta > 30) {
      continue;
    }

    // Ensure vehicle has not already passed past the camera coordinate
    if (d > 8) {
      const bearingToCamera = computeInitialBearingDeg(
        pose.lat,
        pose.lng,
        cam.latitude,
        cam.longitude
      );
      if (angularDifferenceDeg(pose.headingDeg, bearingToCamera) > 85) {
        continue;
      }
    }

    // Step 4: Two-tier Alert Activation
    let alertTier: CameraAlertTier = 'TRACKING_200M';
    let ttsMessage: string | null = null;
    let shouldBeep = false;
    let shouldBlinkIcon = false;

    if (d >= 250 && d <= 320) {
      alertTier = 'APPROACH_300M';
      ttsMessage =
        'Phía trước 300 mét có camera giám sát giao thông, chú ý tốc độ và làn đường';
      shouldBlinkIcon = true;
    } else if (d <= 100) {
      alertTier = 'NEAR_100M';
      shouldBeep = true;
      shouldBlinkIcon = true;
    }

    matches.push({
      camera: cam,
      distanceMeters: Math.round(d),
      bearingDeltaDeg: Math.round(delta * 10) / 10,
      alertTier,
      ttsMessage,
      shouldBeep,
      shouldBlinkIcon,
    });
  }

  return matches.sort((a, b) => a.distanceMeters - b.distanceMeters);
}
