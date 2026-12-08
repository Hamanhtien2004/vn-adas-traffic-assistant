import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { ComputedRoute } from '../core/routingEngine';
import { HANOI_EDGES } from '../core/routingEngine';
import type { AiCameraRecord, CameraAlertMatch } from '../core/directionalGeofencing';

interface MiniMapPanelProps {
  route: ComputedRoute;
  lat: number;
  lng: number;
  headingDeg: number;
  distanceToNextTurnM: number;
  remainingDistanceM: number;
  currentInstructionVi: string;
  allCameras: AiCameraRecord[];
  matchedCameras: CameraAlertMatch[];
  rerouteCount: number;
}

export function MiniMapPanel({
  route,
  lat,
  lng,
  headingDeg,
  distanceToNextTurnM,
  remainingDistanceM,
  currentInstructionVi,
  allCameras,
  matchedCameras,
  rerouteCount,
}: MiniMapPanelProps) {
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const vehicleMarkerRef = useRef<L.Marker | null>(null);
  const cameraLayerRef = useRef<L.LayerGroup | null>(null);

  // Initialize Leaflet Mini-Map once
  useEffect(() => {
    if (!mapDivRef.current || mapInstanceRef.current) return;

    const map = L.map(mapDivRef.current, {
      center: [lat, lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: false,
    });

    // Dark high-contrast basemap tiles (gracefully degrades to dark vector grid offline per NFR-03)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      maxZoom: 19,
      subdomains: 'abcd',
    }).addTo(map);

    routeLayerRef.current = L.layerGroup().addTo(map);
    cameraLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Draw active vehicle-compliant route + dashed red forbidden motorcycle highways/tunnels
  useEffect(() => {
    const group = routeLayerRef.current;
    const map = mapInstanceRef.current;
    if (!group || !map) return;

    group.clearLayers();

    // If motorcycle selected, draw banned Vành đai 3 trên cao & tunnels in dashed red for clarity
    if (route.vehicle === 'motorcycle') {
      for (const edge of HANOI_EDGES) {
        if (edge.forbidsMotorcycle) {
          L.polyline(edge.waypoints, {
            color: '#ef4444',
            weight: 3,
            dashArray: '6, 8',
            opacity: 0.65,
          })
            .bindTooltip(`CẤM XE MÁY: ${edge.roadNameVi}`)
            .addTo(group);
        }
      }
    }

    if (route.polyline.length > 1) {
      L.polyline(route.polyline, {
        color: '#10b981',
        weight: 6,
        opacity: 0.92,
      }).addTo(group);
    }

    // Destination flag
    L.circleMarker([route.destination.lat, route.destination.lng], {
      radius: 7,
      color: '#ffffff',
      weight: 2,
      fillColor: '#10b981',
      fillOpacity: 1,
    })
      .bindTooltip(route.destination.nameVi)
      .addTo(group);
  }, [route]);

  // Render AI Penalty Cameras & highlight Directional Geofencing (±30°) matches
  useEffect(() => {
    const camGroup = cameraLayerRef.current;
    if (!camGroup) return;
    camGroup.clearLayers();

    const matchedIds = new Set(matchedCameras.map((m) => m.camera.camera_id));

    for (const cam of allCameras) {
      const isMatched = matchedIds.has(cam.camera_id);
      const color = isMatched ? '#ef4444' : cam.is_verified ? '#f59e0b' : '#38bdf8';

      L.circleMarker([cam.latitude, cam.longitude], {
        radius: isMatched ? 9 : 5,
        color: isMatched ? '#fef2f2' : '#090d14',
        weight: isMatched ? 2.5 : 1.5,
        fillColor: color,
        fillOpacity: isMatched ? 1 : 0.65,
      })
        .bindTooltip(
          `${cam.road_name} • Hướng soi ${cam.bearing_angle}° • TĐ Xe máy ${cam.speed_limit_moto}km/h`
        )
        .addTo(camGroup);

      // Draw short directional lens vector line so user sees which direction the camera points
      const rad = (cam.bearing_angle * Math.PI) / 180;
      const dLat = Math.cos(rad) * 0.0008;
      const dLng = Math.sin(rad) * 0.0008;
      L.polyline(
        [
          [cam.latitude, cam.longitude],
          [cam.latitude + dLat, cam.longitude + dLng],
        ],
        {
          color,
          weight: isMatched ? 3 : 1.5,
          opacity: isMatched ? 0.95 : 0.45,
        }
      ).addTo(camGroup);
    }
  }, [allCameras, matchedCameras]);

  // Update live vehicle marker pose & keep Mini-Map centered
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const arrowIcon = L.divIcon({
      className: 'vehicle-nav-icon',
      html: `<div style="
        width: 26px;
        height: 26px;
        display: flex;
        align-items: center;
        justify-content: center;
        transform: rotate(${headingDeg}deg);
      ">
        <div style="
          width: 0;
          height: 0;
          border-left: 9px solid transparent;
          border-right: 9px solid transparent;
          border-bottom: 22px solid #06b6d4;
          filter: drop-shadow(0 0 6px rgba(6,182,212,0.85));
        "></div>
      </div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });

    if (!vehicleMarkerRef.current) {
      vehicleMarkerRef.current = L.marker([lat, lng], { icon: arrowIcon }).addTo(map);
    } else {
      vehicleMarkerRef.current.setLatLng([lat, lng]);
      vehicleMarkerRef.current.setIcon(arrowIcon);
    }

    map.panTo([lat, lng], { animate: true, duration: 0.35 });
  }, [lat, lng, headingDeg]);

  const primaryCamAlert = matchedCameras[0] ?? null;

  return (
    <aside className="minimap-card" aria-label="Mini-Map dẫn đường và cảnh báo Camera phạt nguội">
      <div className="minimap-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span className="maneuver-distance">{distanceToNextTurnM} m</span>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            Còn {(remainingDistanceM / 1000).toFixed(2)} km • ~{route.estimatedMinutes} phút
          </span>
        </div>
        <div className="maneuver-text">{currentInstructionVi}</div>
        {rerouteCount > 0 && (
          <span className="priority-chip" style={{ alignSelf: 'flex-start', color: '#fde68a' }}>
            Đã tự động Re-route ({rerouteCount} lần) né biển cấm mới
          </span>
        )}
      </div>

      <div ref={mapDivRef} className="minimap-viewport" />

      <div className="minimap-footer">
        {primaryCamAlert ? (
          <div
            className={`camera-alert-card ${
              primaryCamAlert.alertTier === 'NEAR_100M' ? 'urgent' : ''
            }`}
          >
            <div>
              <strong>
                CAM PHẠT NGUỘI • {primaryCamAlert.distanceMeters}m (±
                {primaryCamAlert.bearingDeltaDeg}°)
              </strong>
              <div>{primaryCamAlert.camera.road_name}</div>
            </div>
            <span className="vn-sign-speed" style={{ width: 42, height: 42, fontSize: '1rem', borderWidth: 5 }}>
              {route.vehicle === 'motorcycle'
                ? primaryCamAlert.camera.speed_limit_moto
                : primaryCamAlert.camera.speed_limit_car}
            </span>
          </div>
        ) : (
          <div style={{ color: 'var(--text-secondary)' }}>
            Geofencing ±30°: Không có Camera phạt nguội cùng chiều trong 400m tới (đã lọc bỏ cam
            chiều ngược/cắt ngang).
          </div>
        )}

        <div style={{ color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
          <span>Đích: {route.destination.nameVi}</span>
          <span>CSDL R-Tree: {allCameras.length} Cam</span>
        </div>
      </div>
    </aside>
  );
}
