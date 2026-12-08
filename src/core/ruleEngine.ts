import { VN_TRAFFIC_CLASS_MAP } from './vnTrafficClasses';

export type VehicleProfileType = 'motorcycle' | 'car' | 'truck';

export interface VehicleProfileSpec {
  type: VehicleProfileType;
  labelVi: string;
  subtitleVi: string;
  forbidsExpresswayAndTunnels: boolean;
}

export const VEHICLE_PROFILES: Record<VehicleProfileType, VehicleProfileSpec> = {
  motorcycle: {
    type: 'motorcycle',
    labelVi: 'Xe máy / Mô tô',
    subtitleVi: 'Né Vành đai 3 trên cao & hầm cấm P.104 • Tối đa 50–60 km/h nội đô',
    forbidsExpresswayAndTunnels: true,
  },
  car: {
    type: 'car',
    labelVi: 'Ô tô con',
    subtitleVi: 'Cho phép cao tốc & hầm chui • Giám sát làn R.412b & tốc độ',
    forbidsExpresswayAndTunnels: false,
  },
  truck: {
    type: 'truck',
    labelVi: 'Xe tải',
    subtitleVi: 'Giới hạn 60–70 km/h ngoài đô thị • Giám sát khung giờ cấm tải',
    forbidsExpresswayAndTunnels: false,
  },
};

export interface RoadContext {
  isUrban: boolean;
  isDivided: boolean;
  mapSpeedLimitKmh?: number;
}

/**
 * Section 3.5: Hardcoded Speed Table under Thông tư 31/2019/TT-BGTVT (Điều 6 & Điều 7)
 */
export function getCircular31SpeedLimit(
  vehicle: VehicleProfileType,
  road: { isUrban: boolean; isDivided: boolean }
): number {
  if (road.isUrban) {
    // Điều 6: Khu vực đông dân cư (Đường đôi: 60 km/h; Đường 2 chiều không dải phân cách: 50 km/h)
    return road.isDivided ? 60 : 50;
  }
  // Điều 7: Ngoài khu vực đông dân cư
  if (vehicle === 'car') {
    return road.isDivided ? 90 : 80;
  }
  // Xe mô tô & Xe tải (>3.5T) ngoài khu đông dân cư
  return road.isDivided ? 70 : 60;
}

export type DataPrioritySource = 'LIVE_AI' | 'CAMERA_DB' | 'STATIC_MAP';

export interface ActiveLiveSignObservation {
  classCode: string;
  distanceSinceSeenM: number; // Valid up to 500m per Section 3.4 Level 1
}

export interface RuleEngineInput {
  vehicle: VehicleProfileType;
  currentSpeedKmh: number;
  roadContext: RoadContext;
  nearestCameraSpeedLimitKmh?: number;
  activeLiveSigns: ActiveLiveSignObservation[];
  plannedNextTurn?: 'straight' | 'left' | 'right';
}

export interface RuleEngineDecision {
  effectiveSpeedLimitKmh: number;
  speedLimitSource: DataPrioritySource;
  isOverspeed: boolean;
  overspeedDeltaKmh: number;
  laneAdvisoryVi: string | null;
  redLightWarningVi: string | null;
  redLightRightTurnBlocked: boolean;
  rightTurnOnRedAllowedWithYield: boolean;
  triggersAutoReroute: boolean;
  rerouteReasonVi: string | null;
}

/**
 * Section 3.4 & 3.5: Rule Engine combining 3 Data Priority Levels:
 *  Level 1 (Highest): Live AI Vision (valid within 500m)
 *  Level 2: Community / AI Camera DB speed limit & turn rules
 *  Level 3: Static Map Road Data / Circular 31/2019 default (Sensor Fusion fallback per Risk 3)
 */
export function evaluateDrivingRules(input: RuleEngineInput): RuleEngineDecision {
  const validLiveSigns = input.activeLiveSigns.filter((s) => s.distanceSinceSeenM <= 500);

  // Dynamic urban/non-urban override from R.420 / R.421 signs
  let isUrban = input.roadContext.isUrban;
  if (validLiveSigns.some((s) => s.classCode === 'R.420_khu_dong_dan_cu')) {
    isUrban = true;
  } else if (validLiveSigns.some((s) => s.classCode === 'R.421_het_khu_dong_dan_cu')) {
    isUrban = false;
  }

  // Level 3: Static Map / Circular 31/2019 baseline
  let effectiveSpeedLimitKmh =
    input.roadContext.mapSpeedLimitKmh ??
    getCircular31SpeedLimit(input.vehicle, {
      isUrban,
      isDivided: input.roadContext.isDivided,
    });
  let speedLimitSource: DataPrioritySource = 'STATIC_MAP';

  // Level 2: AI Camera DB override
  if (
    typeof input.nearestCameraSpeedLimitKmh === 'number' &&
    input.nearestCameraSpeedLimitKmh > 0
  ) {
    effectiveSpeedLimitKmh = input.nearestCameraSpeedLimitKmh;
    speedLimitSource = 'CAMERA_DB';
  }

  // Level 1 (Highest): Live AI Vision speed sign within 500m
  for (const obs of validLiveSigns) {
    const meta = VN_TRAFFIC_CLASS_MAP[obs.classCode];
    if (meta?.category === 'speed_limit' && typeof meta.speedLimitKmh === 'number') {
      effectiveSpeedLimitKmh = meta.speedLimitKmh;
      speedLimitSource = 'LIVE_AI';
      break;
    }
  }

  const overspeedDeltaKmh = Math.max(
    0,
    Math.round((input.currentSpeedKmh - effectiveSpeedLimitKmh) * 10) / 10
  );
  const isOverspeed = input.currentSpeedKmh > effectiveSpeedLimitKmh;

  // R.412 Dedicated Lane compliance check
  let laneAdvisoryVi: string | null = null;
  if (
    input.vehicle === 'motorcycle' &&
    validLiveSigns.some((s) => s.classCode === 'R.412_lan_oto')
  ) {
    laneAdvisoryVi = 'Chú ý biển R.412: Làn bên trái dành riêng cho ô tô, xe máy đi làn phải';
  } else if (
    input.vehicle === 'motorcycle' &&
    validLiveSigns.some((s) => s.classCode === 'R.412_lan_xe_may')
  ) {
    laneAdvisoryVi = 'Biển R.412: Giữ đúng làn đường dành cho xe máy';
  } else if (validLiveSigns.some((s) => s.classCode === 'R.412_lan_xe_buyt')) {
    laneAdvisoryVi = 'Cảnh báo làn BRT R.412e: Tuyệt đối không lấn làn xe buýt nhanh';
  }

  // Red Light + S.509 Right-Turn-On-Red Auxiliary Sign evaluation
  const hasRedLight = validLiveSigns.some(
    (s) => s.classCode === 'TL_RED' && s.distanceSinceSeenM <= 120
  );
  const hasRightTurnAux = validLiveSigns.some(
    (s) => s.classCode === 'S.509_duoc_re_phai_den_do' && s.distanceSinceSeenM <= 120
  );

  let redLightRightTurnBlocked = false;
  let rightTurnOnRedAllowedWithYield = false;
  let redLightWarningVi: string | null = null;

  if (hasRedLight) {
    if (input.plannedNextTurn === 'right') {
      if (hasRightTurnAux) {
        rightTurnOnRedAllowedWithYield = true;
        redLightWarningVi = 'Đèn đỏ có biển phụ S.509: Được phép rẽ phải, chú ý nhường người đi bộ';
      } else {
        redLightRightTurnBlocked = true;
        redLightWarningVi = 'Phía trước đèn đỏ — KHÔNG có biển phụ, cấm rẽ phải!';
      }
    } else {
      redLightWarningVi = 'Phía trước đèn đỏ, giảm tốc độ dừng trước vạch sơn';
    }
  }

  // Live Prohibition Sign vs Planned Maneuver -> Auto Re-route trigger
  let triggersAutoReroute = false;
  let rerouteReasonVi: string | null = null;

  if (
    input.plannedNextTurn === 'left' &&
    validLiveSigns.some((s) => s.classCode === 'P.123a_cam_re_trai')
  ) {
    triggersAutoReroute = true;
    rerouteReasonVi = 'Phát hiện biển P.123a Cấm rẽ trái mới tại hiện trường — Tự động định tuyến lại';
  } else if (
    input.plannedNextTurn === 'right' &&
    validLiveSigns.some((s) => s.classCode === 'P.123b_cam_re_phai')
  ) {
    triggersAutoReroute = true;
    rerouteReasonVi = 'Phát hiện biển P.123b Cấm rẽ phải mới tại hiện trường — Tự động định tuyến lại';
  } else if (
    input.vehicle === 'motorcycle' &&
    validLiveSigns.some((s) => s.classCode === 'P.104_cam_xe_may')
  ) {
    triggersAutoReroute = true;
    rerouteReasonVi = 'Phát hiện biển P.104 Cấm xe máy phía trước — Tự động né tuyến cấm';
  } else if (validLiveSigns.some((s) => s.classCode === 'P.102_cam_di_nguoc_chieu')) {
    triggersAutoReroute = true;
    rerouteReasonVi = 'Cảnh báo biển P.102 Đường cấm đi ngược chiều — Định tuyến lại ngay';
  }

  return {
    effectiveSpeedLimitKmh,
    speedLimitSource,
    isOverspeed,
    overspeedDeltaKmh,
    laneAdvisoryVi,
    redLightWarningVi,
    redLightRightTurnBlocked,
    rightTurnOnRedAllowedWithYield,
    triggersAutoReroute,
    rerouteReasonVi,
  };
}

/**
 * Section 7 Risk 4: 15-Second Alert Cooldown Timer per alert category
 */
export class AlertCooldownManager {
  private readonly cooldownMs: number;
  private lastTriggeredAt = new Map<string, number>();

  constructor(cooldownMs = 15_000) {
    this.cooldownMs = cooldownMs;
  }

  shouldTrigger(alertKey: string, nowMs: number): boolean {
    const prev = this.lastTriggeredAt.get(alertKey);
    if (prev !== undefined && nowMs - prev < this.cooldownMs) {
      return false;
    }
    this.lastTriggeredAt.set(alertKey, nowMs);
    return true;
  }

  reset(): void {
    this.lastTriggeredAt.clear();
  }
}
