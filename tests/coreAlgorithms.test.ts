import { describe, expect, it } from 'vitest';
import { KalmanSpeedTracker } from '../src/core/kalmanGps';
import { SingleBufferFrameGate, evaluateThermalPolicy } from '../src/core/frameQueue';
import { TemporalSignFilter, isInsideQcvn41Roi } from '../src/core/temporalFilter';
import { evaluateDirectionalCameras, type AiCameraRecord } from '../src/core/directionalGeofencing';
import {
  evaluateDrivingRules,
  AlertCooldownManager,
  getCircular31SpeedLimit,
} from '../src/core/ruleEngine';
import { computeHanoiRoute } from '../src/core/routingEngine';

describe('1. Kalman 1D GPS Filter & Low-Speed Drift Lock (FR-04, Section 3.3, NFR-05)', () => {
  it('forces speed to 0 km/h when stopped at red light with <3m drift over 2s', () => {
    const tracker = new KalmanSpeedTracker();
    // Stopped at Xuân Thủy - Phạm Hùng intersection with slight GPS jitter (< 2m)
    tracker.update({
      lat: 21.0368,
      lng: 105.7805,
      rawSpeedKmh: 0.5,
      timestampMs: 1000,
    });
    tracker.update({
      lat: 21.036805,
      lng: 105.780505,
      rawSpeedKmh: 4.8, // typical GPS drift spike
      timestampMs: 2000,
    });
    const stationary = tracker.update({
      lat: 21.036809,
      lng: 105.780508,
      rawSpeedKmh: 6.1, // drift spike < 3m displacement in 2s
      timestampMs: 3000,
    });

    expect(stationary.displaySpeedKmh).toBe(0);
    expect(stationary.isDriftLocked).toBe(true);
    expect(stationary.isInputLocked).toBe(false);
  });

  it('smooths moving speed and locks keyboard input above 5 km/h', () => {
    const tracker = new KalmanSpeedTracker();
    tracker.update({ lat: 21.0368, lng: 105.7805, rawSpeedKmh: 38, timestampMs: 1000 });
    const moving = tracker.update({ lat: 21.0358, lng: 105.7805, rawSpeedKmh: 42, timestampMs: 2000 });

    expect(moving.displaySpeedKmh).toBeGreaterThan(35);
    expect(moving.displaySpeedKmh).toBeLessThan(45);
    expect(moving.isDriftLocked).toBe(false);
    expect(moving.isInputLocked).toBe(true);
  });
});

describe('2. Single-Buffer Drop-Oldest Frame Policy & Thermal Management (3.1, NFR-04)', () => {
  it('drops incoming frames immediately while AI worker is busy processing frame N', () => {
    const gate = new SingleBufferFrameGate();
    expect(gate.tryAcquire(1)).toBe(true);
    // Worker busy on frame 1 -> frames 2 and 3 must be dropped immediately
    expect(gate.tryAcquire(2)).toBe(false);
    expect(gate.tryAcquire(3)).toBe(false);
    expect(gate.getStats().droppedFrames).toBe(2);

    gate.release();
    expect(gate.tryAcquire(4)).toBe(true);
    expect(gate.getStats().processedFrames).toBe(2);
  });

  it('throttles camera from 30 FPS (720p) down to 15 FPS (640x480) above 43°C', () => {
    const normal = evaluateThermalPolicy(39.5);
    expect(normal.targetFps).toBe(30);
    expect(normal.width).toBe(1280);
    expect(normal.recommendHud).toBe(false);

    const overheated = evaluateThermalPolicy(43.5);
    expect(overheated.targetFps).toBe(15);
    expect(overheated.width).toBe(640);
    expect(overheated.height).toBe(480);
    expect(overheated.recommendHud).toBe(true);
  });
});

describe('3. QCVN 41:2019 65% ROI & 3-Frame Temporal Debouncing (Section 3.2)', () => {
  it('accepts boxes in top-right 65% ROI and rejects bottom-left hood/wheel region', () => {
    // Top gantry sign -> inside ROI
    expect(isInsideQcvn41Roi({ x: 300, y: 120, width: 64, height: 64 }, 1280, 720)).toBe(true);
    // Right roadside sign -> inside ROI
    expect(isInsideQcvn41Roi({ x: 1020, y: 460, width: 60, height: 60 }, 1280, 720)).toBe(true);
    // Bottom-left handlebar / front fender area -> outside ROI
    expect(isInsideQcvn41Roi({ x: 180, y: 560, width: 80, height: 80 }, 1280, 720)).toBe(false);
  });

  it('confirms sign only when conf >= 0.72, area > 32x32, and seen in >= 3 consecutive frames', () => {
    const filter = new TemporalSignFilter();

    // Reject low confidence (< 0.72) and tiny far-lane sign (<= 32x32)
    for (let f = 1; f <= 4; f++) {
      const res = filter.processFrame(
        [
          { classCode: 'P.127_50_toc_do_50', confidence: 0.68, bbox: { x: 950, y: 180, width: 50, height: 50 } },
          { classCode: 'P.123a_cam_re_trai', confidence: 0.91, bbox: { x: 950, y: 180, width: 28, height: 28 } },
        ],
        1280,
        720
      );
      expect(res.confirmed).toHaveLength(0);
    }

    // Valid sign: must wait until 3rd consecutive frame
    const validDetection = [
      { classCode: 'P.127_50_toc_do_50', confidence: 0.86, bbox: { x: 960, y: 180, width: 48, height: 48 } },
    ];
    expect(filter.processFrame(validDetection, 1280, 720).confirmed).toHaveLength(0); // frame 1
    expect(filter.processFrame(validDetection, 1280, 720).confirmed).toHaveLength(0); // frame 2
    const frame3 = filter.processFrame(validDetection, 1280, 720); // frame 3 -> CONFIRMED
    expect(frame3.confirmed).toHaveLength(1);
    expect(frame3.confirmed[0].classCode).toBe('P.127_50_toc_do_50');
  });
});

describe('4. 4-Step Directional Geofencing for AI Penalty Cameras (Section 5.2)', () => {
  const intersectionCameras: AiCameraRecord[] = [
    {
      camera_id: 'cam-southbound-match',
      latitude: 21.0288, // ~290m South of rider at 21.0314
      longitude: 105.7795,
      bearing_angle: 0, // Lens points North -> faces Southbound rider (180°)
      camera_type: 1,
      speed_limit_moto: 50,
      speed_limit_car: 60,
      road_name: 'Phạm Hùng - Tôn Thất Thuyết',
      is_verified: 1,
    },
    {
      camera_id: 'cam-opposite-lane',
      latitude: 21.0288,
      longitude: 105.7795,
      bearing_angle: 180, // Lens points South -> monitors Northbound traffic (opposite)
      camera_type: 1,
      speed_limit_moto: 50,
      speed_limit_car: 60,
      road_name: 'Phạm Hùng (Chiều ngược lại)',
      is_verified: 1,
    },
    {
      camera_id: 'cam-cross-road',
      latitude: 21.0288,
      longitude: 105.7795,
      bearing_angle: 90, // Cross street camera
      camera_type: 2,
      speed_limit_moto: 50,
      speed_limit_car: 60,
      road_name: 'Tôn Thất Thuyết cắt ngang',
      is_verified: 1,
    },
  ];

  it('alerts ONLY for oncoming-lens camera within ±30° bearing and triggers 300m TTS + 100m beep', () => {
    // Rider ~289m North of intersection heading South (180°)
    const alerts300 = evaluateDirectionalCameras(
      { lat: 21.0314, lng: 105.7795, headingDeg: 180 },
      intersectionCameras
    );
    expect(alerts300).toHaveLength(1);
    expect(alerts300[0].camera.camera_id).toBe('cam-southbound-match');
    expect(alerts300[0].alertTier).toBe('APPROACH_300M');
    expect(alerts300[0].ttsMessage).toBe(
      'Phía trước 300 mét có camera giám sát giao thông, chú ý tốc độ và làn đường'
    );

    // Rider advances to ~78m before camera, slight lane angle 198° (Delta = 18° <= 30°)
    const alerts100 = evaluateDirectionalCameras(
      { lat: 21.0295, lng: 105.7795, headingDeg: 198 },
      intersectionCameras
    );
    expect(alerts100).toHaveLength(1);
    expect(alerts100[0].alertTier).toBe('NEAR_100M');
  });

  it('handles 0°/360° wraparound correctly within ±30° tolerance', () => {
    const northCam: AiCameraRecord[] = [
      {
        camera_id: 'cam-wrap',
        latitude: 21.0340,
        longitude: 105.7795,
        bearing_angle: 190, // Ideal vehicle heading = (190 + 180) mod 360 = 10°
        camera_type: 2,
        speed_limit_moto: 50,
        speed_limit_car: 60,
        road_name: 'Xuân Thủy',
        is_verified: 1,
      },
    ];
    // Vehicle heading 350° -> difference from 10° is 20° (<= 30°)
    const res = evaluateDirectionalCameras(
      { lat: 21.0314, lng: 105.7795, headingDeg: 350 },
      northCam
    );
    expect(res).toHaveLength(1);
    expect(res[0].bearingDeltaDeg).toBeCloseTo(20, 0);
  });
});

describe('5. Rule Engine, Thông tư 31/2019 & Data Priority Hierarchy (3.4, 3.5, Risk 4)', () => {
  it('enforces Circular 31/2019 speed table separately for motorcycle, car, and truck', () => {
    expect(getCircular31SpeedLimit('motorcycle', { isUrban: true, isDivided: false })).toBe(50);
    expect(getCircular31SpeedLimit('motorcycle', { isUrban: true, isDivided: true })).toBe(60);
    expect(getCircular31SpeedLimit('car', { isUrban: false, isDivided: true })).toBe(90);
    expect(getCircular31SpeedLimit('truck', { isUrban: false, isDivided: false })).toBe(60);
  });

  it('prioritizes Level 1 Live AI Vision (<500m) over Level 2 Camera DB and Level 3 Static Map', () => {
    const decision = evaluateDrivingRules({
      vehicle: 'motorcycle',
      currentSpeedKmh: 47,
      roadContext: { isUrban: true, isDivided: true, mapSpeedLimitKmh: 60 },
      nearestCameraSpeedLimitKmh: 50,
      activeLiveSigns: [
        { classCode: 'P.127_40_toc_do_40', distanceSinceSeenM: 180 },
        { classCode: 'TL_RED', distanceSinceSeenM: 30 },
      ],
      plannedNextTurn: 'right',
    });

    expect(decision.effectiveSpeedLimitKmh).toBe(40);
    expect(decision.speedLimitSource).toBe('LIVE_AI');
    expect(decision.isOverspeed).toBe(true);
    expect(decision.redLightRightTurnBlocked).toBe(true); // No S.509 auxiliary sign!
  });

  it('allows right turn on red when S.509 auxiliary sign is detected alongside TL_RED', () => {
    const decision = evaluateDrivingRules({
      vehicle: 'motorcycle',
      currentSpeedKmh: 18,
      roadContext: { isUrban: true, isDivided: true },
      activeLiveSigns: [
        { classCode: 'TL_RED', distanceSinceSeenM: 25 },
        { classCode: 'S.509_duoc_re_phai_den_do', distanceSinceSeenM: 25 },
      ],
      plannedNextTurn: 'right',
    });

    expect(decision.redLightRightTurnBlocked).toBe(false);
    expect(decision.rightTurnOnRedAllowedWithYield).toBe(true);
  });

  it('enforces 15-second cooldown per alert type to prevent rider audio fatigue', () => {
    const cooldown = new AlertCooldownManager(15_000);
    expect(cooldown.shouldTrigger('OVERSPEED', 1_000)).toBe(true);
    expect(cooldown.shouldTrigger('OVERSPEED', 9_000)).toBe(false);
    expect(cooldown.shouldTrigger('CAM_300M', 9_000)).toBe(true); // distinct alert type allowed
    expect(cooldown.shouldTrigger('OVERSPEED', 16_500)).toBe(true); // > 15s elapsed
  });
});

describe('6. Vehicle-Aware Routing & Auto Re-Route to Bến xe Mỹ Đình (FR-02, End-to-End)', () => {
  it('excludes Vành đai 3 trên cao and Hầm chui Trung Hòa when profile is motorcycle', () => {
    const motoRoute = computeHanoiRoute({
      originId: 'cau_giay',
      destinationId: 'ben_xe_my_dinh',
      vehicle: 'motorcycle',
    });
    expect(motoRoute.usesRestrictedMotoSegment).toBe(false);
    expect(motoRoute.segmentNames.some((n) => n.includes('Vành đai 3 trên cao'))).toBe(false);

    // Car is allowed to take elevated Vành đai 3 expressway from Mai Dịch
    const carRoute = computeHanoiRoute({
      originId: 'hoang_quoc_viet_vanh_dai_3',
      destinationId: 'trung_hoa',
      vehicle: 'car',
    });
    expect(carRoute.segmentNames.some((n) => n.includes('Vành đai 3 trên cao'))).toBe(true);
  });

  it('automatically re-routes around newly detected P.123a no-left-turn sign', () => {
    const initial = computeHanoiRoute({
      originId: 'cau_giay',
      destinationId: 'ben_xe_my_dinh',
      vehicle: 'motorcycle',
    });
    const blockedEdgeId = initial.edgeIds[initial.edgeIds.length - 1];

    const rerouted = computeHanoiRoute({
      originId: 'cau_giay',
      destinationId: 'ben_xe_my_dinh',
      vehicle: 'motorcycle',
      blockedEdgeIds: [blockedEdgeId],
    });
    expect(rerouted.edgeIds).not.toContain(blockedEdgeId);
    expect(rerouted.destinationReached).toBe(true);
  });
});
