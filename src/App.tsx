import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCooldownManager,
  VEHICLE_PROFILES,
  evaluateDrivingRules,
  type ActiveLiveSignObservation,
  type VehicleProfileType,
} from './core/ruleEngine';
import {
  HANOI_LOCATIONS,
  computeHanoiRoute,
} from './core/routingEngine';
import { KalmanSpeedTracker } from './core/kalmanGps';
import { SingleBufferFrameGate, evaluateThermalPolicy } from './core/frameQueue';
import type { ConfirmedSignDetection, RawSignDetection } from './core/temporalFilter';
import {
  evaluateDirectionalCameras,
  type AiCameraRecord,
} from './core/directionalGeofencing';
import { HANOI_SEED_CAMERAS } from './core/hanoiCamerasSeed';
import { sampleRouteAtProgress } from './core/journeySimulator';
import { MultimodalAudioEngine } from './core/audioFeedback';
import { CameraVisionPanel, type VisionTelemetry } from './components/CameraVisionPanel';
import { MiniMapPanel } from './components/MiniMapPanel';
import { HudModeView } from './components/HudModeView';
import { CommunityCameraModal } from './components/CommunityCameraModal';
import type { WorkerAnalysisResponse } from './workers/aiVision.worker';

export function App() {
  // FR-01: Vehicle Profile (Default: 'motorcycle' per End-to-End Use Case Step 1)
  const [vehicle, setVehicle] = useState<VehicleProfileType>('motorcycle');
  const [originId, setOriginId] = useState<string>('cau_giay');
  const [destinationId, setDestinationId] = useState<string>('ben_xe_my_dinh');
  const [blockedEdgeIds, setBlockedEdgeIds] = useState<string[]>([]);
  const [rerouteCount, setRerouteCount] = useState(0);

  // Camera & Simulation Modes
  const [cameraMode, setCameraMode] = useState<'simulation' | 'webcam'>('simulation');
  const [isDriving, setIsDriving] = useState(true);
  const [progress, setProgress] = useState(0.02);
  const [targetCruiseSpeedKmh, setTargetCruiseSpeedKmh] = useState(44);
  const [redLightStopSim, setRedLightStopSim] = useState(false);
  const [injectedSigns, setInjectedSigns] = useState<string[]>([]);

  // Hardware, HUD & Audio state
  const [hudMode, setHudMode] = useState(false);
  const [batteryTempC, setBatteryTempC] = useState(38.0);
  const [audioMuted, setAudioMuted] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);

  // Offline-first AI Camera DB (pre-loaded locally per NFR-03, synced with SQLite R-Tree API)
  const [cameras, setCameras] = useState<AiCameraRecord[]>(HANOI_SEED_CAMERAS);
  const [apiOnline, setApiOnline] = useState(false);

  // Live Pipeline Outputs
  const [displaySpeedKmh, setDisplaySpeedKmh] = useState(0);
  const [isDriftLocked, setIsDriftLocked] = useState(false);
  const [isInputLocked, setIsInputLocked] = useState(false);
  const [candidatesInRoi, setCandidatesInRoi] = useState<RawSignDetection[]>([]);
  const [confirmedSigns, setConfirmedSigns] = useState<ConfirmedSignDetection[]>([]);
  const [liveObservations, setLiveObservations] = useState<ActiveLiveSignObservation[]>([]);
  const [activeWarningBanner, setActiveWarningBanner] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<VisionTelemetry>({
    aiFps: 24,
    inferenceLatencyMs: 12.4,
    processedFrames: 0,
    droppedFrames: 0,
  });

  const kalmanRef = useRef(new KalmanSpeedTracker());
  const frameGateRef = useRef(new SingleBufferFrameGate());
  const cooldownRef = useRef(new AlertCooldownManager(15_000));
  const audioRef = useRef(new MultimodalAudioEngine());
  const workerRef = useRef<Worker | null>(null);
  const frameCounterRef = useRef(0);
  const fpsTimestampsRef = useRef<number[]>([]);

  // Sync camera catalog from SQLite R-Tree Backend on mount (gracefully stays offline if unavailable)
  useEffect(() => {
    fetch('/api/cameras')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('offline'))))
      .then((data: { cameras?: AiCameraRecord[] }) => {
        if (Array.isArray(data.cameras) && data.cameras.length > 0) {
          setCameras(data.cameras);
          setApiOnline(true);
        }
      })
      .catch(() => {
        setApiOnline(false);
      });
  }, []);

  useEffect(() => {
    audioRef.current.setMuted(audioMuted);
  }, [audioMuted]);

  // Compute Vehicle-Compliant Route (FR-02)
  const route = useMemo(
    () =>
      computeHanoiRoute({
        originId,
        destinationId,
        vehicle,
        blockedEdgeIds,
      }),
    [originId, destinationId, vehicle, blockedEdgeIds]
  );

  const thermal = useMemo(() => evaluateThermalPolicy(batteryTempC), [batteryTempC]);

  // Current interpolated vehicle pose & simulated street scene signs
  const journeySample = useMemo(
    () => sampleRouteAtProgress(route, progress, 1280, 720, injectedSigns),
    [route, progress, injectedSigns]
  );

  // Initialize Background Web Worker (Isolate equivalent per Section 3.1)
  useEffect(() => {
    const worker = new Worker(new URL('./workers/aiVision.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;

    worker.onmessage = (ev: MessageEvent<WorkerAnalysisResponse>) => {
      if (ev.data.type !== 'FRAME_RESULT') return;
      frameGateRef.current.release();

      const now = performance.now();
      fpsTimestampsRef.current.push(now);
      while (fpsTimestampsRef.current.length > 0 && fpsTimestampsRef.current[0] < now - 1000) {
        fpsTimestampsRef.current.shift();
      }

      const gateStats = frameGateRef.current.getStats();
      setTelemetry({
        aiFps: fpsTimestampsRef.current.length,
        inferenceLatencyMs: ev.data.inferenceLatencyMs,
        processedFrames: gateStats.processedFrames,
        droppedFrames: gateStats.droppedFrames,
      });

      setCandidatesInRoi(ev.data.candidatesInRoi);
      setConfirmedSigns(ev.data.confirmed);

      if (ev.data.confirmed.length > 0) {
        setLiveObservations((prev) => {
          const map = new Map(prev.map((p) => [p.classCode, p]));
          for (const c of ev.data.confirmed) {
            map.set(c.classCode, { classCode: c.classCode, distanceSinceSeenM: 0 });
          }
          return Array.from(map.values());
        });
      }
    };

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  // Dispatch simulation frames to Web Worker respecting Thermal Target FPS (30fps -> 15fps >43°C)
  useEffect(() => {
    if (cameraMode !== 'simulation') return;
    const intervalMs = Math.round(1000 / thermal.targetFps);

    const timer = window.setInterval(() => {
      const nextFrameId = (frameCounterRef.current += 1);
      if (!frameGateRef.current.tryAcquire(nextFrameId)) {
        // Single-buffer drop-oldest policy dropped this frame because worker was busy
        return;
      }
      workerRef.current?.postMessage({
        type: 'ANALYZE_FRAME',
        frameId: nextFrameId,
        width: thermal.width,
        height: thermal.height,
        simulatedDetections: journeySample.simulatedDetections,
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [cameraMode, thermal, journeySample.simulatedDetections]);

  // Forward real WebRTC RGBA frames through the same Single-Buffer Drop-Oldest Worker Gate
  const handleWebcamRgbaFrame = useCallback(
    (rgbaBuffer: ArrayBuffer, width: number, height: number) => {
      const nextFrameId = (frameCounterRef.current += 1);
      if (!frameGateRef.current.tryAcquire(nextFrameId)) return;
      workerRef.current?.postMessage(
        {
          type: 'ANALYZE_FRAME',
          frameId: nextFrameId,
          width,
          height,
          rgbaBuffer,
        },
        [rgbaBuffer]
      );
    },
    []
  );

  // Advance simulated journey & run 1Hz Kalman GPS + Decay 500m Live Sign validity
  useEffect(() => {
    const tickMs = 250;
    const timer = window.setInterval(() => {
      const nowMs = Date.now();

      if (isDriving && !redLightStopSim && route.totalDistanceMeters > 0) {
        const speedMs = (targetCruiseSpeedKmh * 1000) / 3600;
        const deltaMeters = speedMs * (tickMs / 1000);
        setProgress((p) => {
          const next = p + deltaMeters / route.totalDistanceMeters;
          return next >= 1 ? 0.02 : next;
        });

        // Age live sign observations by distance traveled (valid up to 500m per Section 3.4)
        setLiveObservations((prev) =>
          prev
            .map((obs) => ({
              ...obs,
              distanceSinceSeenM: obs.distanceSinceSeenM + deltaMeters,
            }))
            .filter((obs) => obs.distanceSinceSeenM <= 500)
        );
      }

      // Simulate realistic GPS receiver noise (including 3-6 km/h jitter when stopped at red light!)
      const jitterKmh = redLightStopSim
        ? 3.4 + Math.random() * 2.8
        : isDriving
          ? targetCruiseSpeedKmh + (Math.random() - 0.5) * 2.4
          : 0;

      const jitterLat = redLightStopSim
        ? journeySample.lat + (Math.random() - 0.5) * 0.000008 // < 1.2m drift
        : journeySample.lat;
      const jitterLng = redLightStopSim
        ? journeySample.lng + (Math.random() - 0.5) * 0.000008
        : journeySample.lng;

      const gps = kalmanRef.current.update({
        lat: jitterLat,
        lng: jitterLng,
        rawSpeedKmh: isDriving || redLightStopSim ? jitterKmh : 0,
        timestampMs: nowMs,
        accelMagnitudeMs2: redLightStopSim || !isDriving ? 0.08 : 0.45,
      });

      setDisplaySpeedKmh(gps.displaySpeedKmh);
      setIsDriftLocked(gps.isDriftLocked);
      setIsInputLocked(gps.isInputLocked);
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [
    isDriving,
    redLightStopSim,
    targetCruiseSpeedKmh,
    route.totalDistanceMeters,
    journeySample.lat,
    journeySample.lng,
  ]);

  // Section 5.2: Directional Geofencing (±30° Bearing Match)
  const matchedCameras = useMemo(
    () =>
      evaluateDirectionalCameras(
        {
          lat: journeySample.lat,
          lng: journeySample.lng,
          headingDeg: journeySample.headingDeg,
        },
        cameras
      ),
    [journeySample.lat, journeySample.lng, journeySample.headingDeg, cameras]
  );

  const primaryCamera = matchedCameras[0] ?? null;
  const nearestCamLimit = primaryCamera
    ? vehicle === 'motorcycle'
      ? primaryCamera.camera.speed_limit_moto
      : primaryCamera.camera.speed_limit_car
    : undefined;

  // Section 3.4 & 3.5: Rule Engine Evaluation
  const ruleDecision = useMemo(
    () =>
      evaluateDrivingRules({
        vehicle,
        currentSpeedKmh: displaySpeedKmh,
        roadContext: {
          isUrban: journeySample.currentEdge?.isUrban ?? true,
          isDivided: journeySample.currentEdge?.isDivided ?? true,
          mapSpeedLimitKmh:
            vehicle === 'motorcycle'
              ? journeySample.currentEdge?.defaultSpeedMotoKmh
              : journeySample.currentEdge?.defaultSpeedCarKmh,
        },
        nearestCameraSpeedLimitKmh: nearestCamLimit,
        activeLiveSigns: liveObservations,
        plannedNextTurn: journeySample.currentEdge?.maneuverAtEnd ?? 'straight',
      }),
    [
      vehicle,
      displaySpeedKmh,
      journeySample.currentEdge,
      nearestCamLimit,
      liveObservations,
    ]
  );

  // FR-06 & Risk 4: Multimodal Alerts (TTS + Beep + Red Pulsing Border + Auto Re-Route) with 15s Cooldown
  useEffect(() => {
    const now = Date.now();

    if (ruleDecision.triggersAutoReroute && ruleDecision.rerouteReasonVi) {
      const currentEdgeId = journeySample.currentEdge?.id;
      if (currentEdgeId && !blockedEdgeIds.includes(currentEdgeId)) {
        setBlockedEdgeIds((prev) => [...prev, currentEdgeId]);
        setRerouteCount((c) => c + 1);
        setInjectedSigns((prev) =>
          prev.filter((s) => !s.startsWith('P.123') && !s.startsWith('P.104'))
        );
        setActiveWarningBanner(ruleDecision.rerouteReasonVi);
        audioRef.current.speakVietnamese(ruleDecision.rerouteReasonVi);
        return;
      }
    }

    if (primaryCamera?.alertTier === 'APPROACH_300M' && primaryCamera.ttsMessage) {
      setActiveWarningBanner(
        `CAMERA PHẠT NGUỘI ${primaryCamera.distanceMeters}m: ${primaryCamera.camera.road_name}`
      );
      if (
        cooldownRef.current.shouldTrigger(`CAM_300_${primaryCamera.camera.camera_id}`, now)
      ) {
        audioRef.current.speakVietnamese(primaryCamera.ttsMessage);
      }
      return;
    }

    if (primaryCamera?.alertTier === 'NEAR_100M') {
      setActiveWarningBanner(
        `SÁT VÙNG QUÉT CAMERA AI (${primaryCamera.distanceMeters}m) — Giữ đúng làn & tốc độ!`
      );
      if (
        cooldownRef.current.shouldTrigger(`CAM_100_${primaryCamera.camera.camera_id}`, now)
      ) {
        audioRef.current.playProximityBeep('camera_100m');
      }
      return;
    }

    if (ruleDecision.isOverspeed) {
      const msg = `Cảnh báo quá tốc độ! Giới hạn hiện tại ${ruleDecision.effectiveSpeedLimitKmh} ki lô mét trên giờ`;
      setActiveWarningBanner(
        `QUÁ TỐC ĐỘ (+${ruleDecision.overspeedDeltaKmh} km/h) • Giới hạn ${ruleDecision.effectiveSpeedLimitKmh} km/h`
      );
      if (cooldownRef.current.shouldTrigger('OVERSPEED', now)) {
        audioRef.current.playProximityBeep('warning');
        audioRef.current.speakVietnamese(msg);
      }
      return;
    }

    if (ruleDecision.redLightWarningVi) {
      setActiveWarningBanner(ruleDecision.redLightWarningVi);
      if (cooldownRef.current.shouldTrigger('RED_LIGHT', now)) {
        audioRef.current.speakVietnamese(ruleDecision.redLightWarningVi);
      }
      return;
    }

    if (ruleDecision.laneAdvisoryVi) {
      setActiveWarningBanner(ruleDecision.laneAdvisoryVi);
      return;
    }

    setActiveWarningBanner(null);
  }, [
    primaryCamera,
    ruleDecision,
    journeySample.currentEdge,
    blockedEdgeIds,
  ]);

  const hasCriticalDanger =
    ruleDecision.isOverspeed ||
    ruleDecision.redLightRightTurnBlocked ||
    primaryCamera?.alertTier === 'NEAR_100M' ||
    primaryCamera?.alertTier === 'APPROACH_300M';

  // Scenario Helper: Inject a temporary No-Turn sign matching current edge's planned turn to demo Live Auto Re-route
  const handleTriggerLiveSignReroute = () => {
    const plannedTurn = journeySample.currentEdge?.maneuverAtEnd ?? 'left';
    const signToInject =
      plannedTurn === 'right' ? 'P.123b_cam_re_phai' : 'P.123a_cam_re_trai';
    setInjectedSigns((prev) =>
      prev.includes(signToInject) ? prev : [...prev, signToInject]
    );
  };

  const handleToggleRedLightScenario = () => {
    if (!redLightStopSim) {
      setRedLightStopSim(true);
      setInjectedSigns(['TL_RED']);
    } else {
      setRedLightStopSim(false);
      setInjectedSigns([]);
    }
  };

  const handleToggleAuxRightTurnSign = () => {
    setInjectedSigns((prev) =>
      prev.includes('S.509_duoc_re_phai_den_do')
        ? prev.filter((s) => s !== 'S.509_duoc_re_phai_den_do')
        : [...prev, 'TL_RED', 'S.509_duoc_re_phai_den_do']
    );
  };

  if (hudMode) {
    return (
      <HudModeView
        displaySpeedKmh={displaySpeedKmh}
        effectiveSpeedLimitKmh={ruleDecision.effectiveSpeedLimitKmh}
        isOverspeed={ruleDecision.isOverspeed}
        distanceToNextTurnM={journeySample.distanceToNextTurnM}
        currentInstructionVi={journeySample.currentEdge?.instructionVi ?? ''}
        confirmedSigns={confirmedSigns}
        primaryCameraAlert={primaryCamera}
        batteryTempC={batteryTempC}
        aiFps={telemetry.aiFps}
        onExitHud={() => setHudMode(false)}
      />
    );
  }

  return (
    <div className={`cockpit-shell ${hasCriticalDanger ? 'danger-flash' : ''}`}>
      {/* Top Bar: Brand, FR-01 Vehicle Profile Selector, HUD Mode & Offline Status */}
      <header className="topbar">
        <div className="brand-group">
          <span className="brand-tag">VN-ADAS AI</span>
          <div>
            <h1 className="brand-title">
              Trợ lý Lái xe Thông minh &amp; Cảnh báo Cam Phạt Nguội
            </h1>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
              {VEHICLE_PROFILES[vehicle].subtitleVi} •{' '}
              {apiOnline ? 'Đã đồng bộ SQLite R-Tree Server' : 'Chế độ Offline-First 100%'}
            </div>
          </div>
        </div>

        <div className="vehicle-pills" role="group" aria-label="Chọn hồ sơ phương tiện">
          {(['motorcycle', 'car', 'truck'] as VehicleProfileType[]).map((v) => (
            <button
              key={v}
              type="button"
              className={`pill-btn ${vehicle === v ? 'active' : ''}`}
              onClick={() => {
                setVehicle(v);
                setBlockedEdgeIds([]);
                setRerouteCount(0);
              }}
            >
              {VEHICLE_PROFILES[v].labelVi}
            </button>
          ))}
        </div>

        <div className="vehicle-pills">
          <button
            type="button"
            className={`pill-btn ${thermal.recommendHud ? 'amber' : ''}`}
            onClick={() => setHudMode(true)}
          >
            HUD Mode (Nền đen OLED)
          </button>
          <button
            type="button"
            className="pill-btn"
            onClick={() => setAudioMuted((m) => !m)}
          >
            {audioMuted ? 'TTS: Đang tắt' : 'TTS Tiếng Việt: Bật'}
          </button>
          <button
            type="button"
            className="pill-btn"
            onClick={() => setShowReportModal(true)}
          >
            + Báo Cam Mới
          </button>
        </div>
      </header>

      {/* Main 70% Camera AI + 30% Mini-Map Split-Screen Workspace */}
      <main className="split-workspace">
        <CameraVisionPanel
          cameraMode={cameraMode}
          roadNameVi={journeySample.currentEdge?.roadNameVi ?? 'Xuân Thủy – Phạm Hùng'}
          progress={progress}
          displaySpeedKmh={displaySpeedKmh}
          isDriftLocked={isDriftLocked}
          effectiveSpeedLimitKmh={ruleDecision.effectiveSpeedLimitKmh}
          speedLimitSource={ruleDecision.speedLimitSource}
          isOverspeed={ruleDecision.isOverspeed}
          thermal={thermal}
          candidatesInRoi={candidatesInRoi}
          confirmedSigns={confirmedSigns}
          telemetry={telemetry}
          activeWarningBanner={activeWarningBanner}
          nearestCameraDistM={primaryCamera?.distanceMeters ?? null}
          onWebcamRgbaFrame={handleWebcamRgbaFrame}
          onCameraError={(msg) => {
            setCameraMode('simulation');
            setActiveWarningBanner(msg);
          }}
        />

        <MiniMapPanel
          route={route}
          lat={journeySample.lat}
          lng={journeySample.lng}
          headingDeg={journeySample.headingDeg}
          distanceToNextTurnM={journeySample.distanceToNextTurnM}
          remainingDistanceM={journeySample.remainingDistanceM}
          currentInstructionVi={journeySample.currentEdge?.instructionVi ?? ''}
          allCameras={cameras}
          matchedCameras={matchedCameras}
          rerouteCount={rerouteCount}
        />
      </main>

      {/* Bottom Interactive Field Testing & Routing Control Deck */}
      <footer className="control-deck" aria-label="Bảng điều khiển lộ trình và kịch bản thực địa">
        <div className="control-group">
          <label style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            Điểm đi / Điểm đến {isInputLocked ? '(ĐÃ KHÓA >5 km/h)' : ''}:
          </label>
          <select
            aria-label="Chọn điểm xuất phát"
            className="route-select"
            value={originId}
            disabled={isInputLocked}
            onChange={(e) => {
              setOriginId(e.target.value);
              setProgress(0.02);
              setBlockedEdgeIds([]);
            }}
          >
            <option value="cau_giay">Nút giao Cầu Giấy – Xuân Thủy</option>
            <option value="hoang_quoc_viet_vanh_dai_3">Phạm Văn Đồng – Hoàng Quốc Việt</option>
          </select>
          <span>→</span>
          <select
            aria-label="Chọn điểm đến"
            className="route-select"
            value={destinationId}
            disabled={isInputLocked}
            onChange={(e) => {
              setDestinationId(e.target.value);
              setProgress(0.02);
              setBlockedEdgeIds([]);
            }}
          >
            {Object.values(HANOI_LOCATIONS)
              .filter((loc) => loc.id !== originId)
              .map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.nameVi}
                </option>
              ))}
          </select>

          <button
            type="button"
            className={`pill-btn ${isDriving ? 'active' : ''}`}
            onClick={() => {
              setIsDriving((d) => !d);
              setRedLightStopSim(false);
            }}
          >
            {isDriving ? 'Tạm dừng xe (Mở khóa nhập liệu)' : 'Tiếp tục lăn bánh'}
          </button>

          <button
            type="button"
            className="pill-btn"
            onClick={() =>
              setCameraMode((m) => (m === 'simulation' ? 'webcam' : 'simulation'))
            }
          >
            {cameraMode === 'simulation'
              ? 'Dùng Camera Thật (WebRTC)'
              : 'Về Mô phỏng Thực địa HN'}
          </button>
        </div>

        <div className="control-group">
          <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            Tốc độ chạy ({targetCruiseSpeedKmh} km/h):
          </label>
          <input
            aria-label="Điều chỉnh vận tốc hành trình"
            type="range"
            min={0}
            max={75}
            value={targetCruiseSpeedKmh}
            onChange={(e) => setTargetCruiseSpeedKmh(Number(e.target.value))}
          />

          <button
            type="button"
            className={`pill-btn ${redLightStopSim ? 'danger' : ''}`}
            onClick={handleToggleRedLightScenario}
          >
            {redLightStopSim ? 'Đang dừng Đèn đỏ (Drift 0 km/h)' : 'Test Đèn đỏ & Khóa Drift'}
          </button>

          <button
            type="button"
            className="pill-btn"
            onClick={handleToggleAuxRightTurnSign}
          >
            Test Biển phụ S.509 Rẽ phải
          </button>

          <button
            type="button"
            className="pill-btn amber"
            onClick={handleTriggerLiveSignReroute}
          >
            Cắm biển Cấm rẽ (Auto Re-route)
          </button>

          <label style={{ fontSize: '0.75rem', color: thermal.isThrottled ? '#fca5a5' : 'var(--text-secondary)' }}>
            Nhiệt pin {batteryTempC}°C {thermal.isThrottled ? '(Hạ 15 FPS!)' : ''}:
          </label>
          <input
            aria-label="Mô phỏng nhiệt độ pin điện thoại"
            type="range"
            min={35}
            max={47}
            step={0.5}
            value={batteryTempC}
            onChange={(e) => setBatteryTempC(Number(e.target.value))}
          />
        </div>
      </footer>

      {showReportModal && (
        <CommunityCameraModal
          currentLat={journeySample.lat}
          currentLng={journeySample.lng}
          currentHeadingDeg={journeySample.headingDeg}
          defaultRoadName={journeySample.currentEdge?.roadNameVi ?? 'Xuân Thủy – Phạm Hùng'}
          onClose={() => setShowReportModal(false)}
          onSubmitted={(newCam) => setCameras((prev) => [newCam, ...prev])}
        />
      )}
    </div>
  );
}
