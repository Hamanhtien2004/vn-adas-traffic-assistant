import type { VehicleProfileType } from './ruleEngine';

export interface HanoiNode {
  id: string;
  nameVi: string;
  lat: number;
  lng: number;
}

export interface HanoiRoadEdge {
  id: string;
  from: string;
  to: string;
  roadNameVi: string;
  distanceMeters: number;
  isDivided: boolean;
  isUrban: boolean;
  defaultSpeedCarKmh: number;
  defaultSpeedMotoKmh: number;
  forbidsMotorcycle: boolean; // True for Vành đai 3 trên cao (CT20) & Hầm chui P.104
  maneuverAtEnd: 'straight' | 'left' | 'right';
  instructionVi: string;
  waypoints: [number, number][];
}

export const HANOI_LOCATIONS: Record<string, HanoiNode> = {
  cau_giay: {
    id: 'cau_giay',
    nameVi: 'Nút giao Cầu Giấy – Bưởi',
    lat: 21.0319,
    lng: 105.7998,
  },
  xuan_thuy_dhqg: {
    id: 'xuan_thuy_dhqg',
    nameVi: 'Xuân Thủy (ĐH Quốc Gia / ĐH Sư Phạm)',
    lat: 21.0367,
    lng: 105.7848,
  },
  tran_thai_tong: {
    id: 'tran_thai_tong',
    nameVi: 'Ngã tư Xuân Thủy – Trần Thái Tông',
    lat: 21.0368,
    lng: 105.7885,
  },
  hoang_quoc_viet_vanh_dai_3: {
    id: 'hoang_quoc_viet_vanh_dai_3',
    nameVi: 'Phạm Văn Đồng – Hoàng Quốc Việt',
    lat: 21.0462,
    lng: 105.7802,
  },
  nga_tu_mai_dich: {
    id: 'nga_tu_mai_dich',
    nameVi: 'Ngã tư Mai Dịch (Xuân Thủy – Phạm Hùng)',
    lat: 21.0372,
    lng: 105.7796,
  },
  pham_hung_duong_dinh_nghe: {
    id: 'pham_hung_duong_dinh_nghe',
    nameVi: 'Phạm Hùng – Dương Đình Nghệ (Keangnam)',
    lat: 21.0221,
    lng: 105.7812,
  },
  ton_that_thuyet_detour: {
    id: 'ton_that_thuyet_detour',
    nameVi: 'Trần Thái Tông – Tôn Thất Thuyết',
    lat: 21.0286,
    lng: 105.7868,
  },
  pham_hung_ton_that_thuyet: {
    id: 'pham_hung_ton_that_thuyet',
    nameVi: 'Ngã tư Phạm Hùng – Tôn Thất Thuyết',
    lat: 21.0288,
    lng: 105.7795,
  },
  ben_xe_my_dinh: {
    id: 'ben_xe_my_dinh',
    nameVi: 'Bến xe Mỹ Đình (Cổng Phạm Hùng)',
    lat: 21.0281,
    lng: 105.7782,
  },
  trung_hoa: {
    id: 'trung_hoa',
    nameVi: 'Nút giao Trung Hòa – Trần Duy Hưng',
    lat: 21.0076,
    lng: 105.7942,
  },
  thanh_xuan: {
    id: 'thanh_xuan',
    nameVi: 'Ngã tư Khuất Duy Tiến – Nguyễn Trãi',
    lat: 20.9935,
    lng: 105.8041,
  },
};

export const HANOI_EDGES: HanoiRoadEdge[] = [
  {
    id: 'e_cg_ttt',
    from: 'cau_giay',
    to: 'tran_thai_tong',
    roadNameVi: 'Đường Cầu Giấy – Xuân Thủy',
    distanceMeters: 1250,
    isDivided: true,
    isUrban: true,
    defaultSpeedCarKmh: 60,
    defaultSpeedMotoKmh: 60,
    forbidsMotorcycle: false,
    maneuverAtEnd: 'straight',
    instructionVi: 'Đi thẳng theo trục Cầu Giấy – Xuân Thủy (chú ý làn R.412)',
    waypoints: [
      [21.0319, 105.7998],
      [21.0348, 105.7936],
      [21.0368, 105.7885],
    ],
  },
  {
    id: 'e_ttt_xt',
    from: 'tran_thai_tong',
    to: 'xuan_thuy_dhqg',
    roadNameVi: 'Đường Xuân Thủy (Cầu vượt Dịch Vọng)',
    distanceMeters: 420,
    isDivided: true,
    isUrban: true,
    defaultSpeedCarKmh: 50,
    defaultSpeedMotoKmh: 50,
    forbidsMotorcycle: false,
    maneuverAtEnd: 'straight',
    instructionVi: 'Tiếp tục đi thẳng Xuân Thủy qua ĐH Quốc Gia (giới hạn 50 km/h)',
    waypoints: [
      [21.0368, 105.7885],
      [21.0367, 105.7848],
    ],
  },
  {
    id: 'e_xt_md',
    from: 'xuan_thuy_dhqg',
    to: 'nga_tu_mai_dich',
    roadNameVi: 'Đường Xuân Thủy – Nút giao Mai Dịch',
    distanceMeters: 560,
    isDivided: true,
    isUrban: true,
    defaultSpeedCarKmh: 50,
    defaultSpeedMotoKmh: 50,
    forbidsMotorcycle: false,
    maneuverAtEnd: 'left',
    instructionVi: 'Rẽ trái tại gầm cầu vượt Mai Dịch vào đường Phạm Hùng (đường dưới)',
    waypoints: [
      [21.0367, 105.7848],
      [21.0370, 105.7819],
      [21.0372, 105.7796],
    ],
  },
  // Elevated Vành đai 3 (CT20) — STRICTLY FORBIDDEN for motorcycles (Biển P.104)
  {
    id: 'e_hqv_vd3_elevated',
    from: 'hoang_quoc_viet_vanh_dai_3',
    to: 'nga_tu_mai_dich',
    roadNameVi: 'Phạm Văn Đồng',
    distanceMeters: 1000,
    isDivided: true,
    isUrban: true,
    defaultSpeedCarKmh: 60,
    defaultSpeedMotoKmh: 60,
    forbidsMotorcycle: false,
    maneuverAtEnd: 'straight',
    instructionVi: 'Đi thẳng Phạm Văn Đồng hướng về Mai Dịch',
    waypoints: [
      [21.0462, 105.7802],
      [21.0372, 105.7796],
    ],
  },
  {
    id: 'e_md_vd3_elevated_my_dinh',
    from: 'nga_tu_mai_dich',
    to: 'ben_xe_my_dinh',
    roadNameVi: 'Vành đai 3 trên cao (CT20 - Cấm xe máy P.104)',
    distanceMeters: 980,
    isDivided: true,
    isUrban: false,
    defaultSpeedCarKmh: 80,
    defaultSpeedMotoKmh: 0,
    forbidsMotorcycle: true,
    maneuverAtEnd: 'right',
    instructionVi: 'Lên đường Vành đai 3 trên cao CT20 (Chỉ dành cho Ô tô)',
    waypoints: [
      [21.0372, 105.7796],
      [21.0325, 105.7795],
      [21.0281, 105.7782],
    ],
  },
  {
    id: 'e_md_vd3_elevated_trung_hoa',
    from: 'nga_tu_mai_dich',
    to: 'trung_hoa',
    roadNameVi: 'Vành đai 3 trên cao & Hầm chui Trung Hòa (Cấm xe máy P.104)',
    distanceMeters: 3550,
    isDivided: true,
    isUrban: false,
    defaultSpeedCarKmh: 80,
    defaultSpeedMotoKmh: 0,
    forbidsMotorcycle: true,
    maneuverAtEnd: 'straight',
    instructionVi: 'Chạy thẳng Vành đai 3 trên cao qua Hầm chui Trung Hòa (Chỉ Ô tô)',
    waypoints: [
      [21.0372, 105.7796],
      [21.0221, 105.7812],
      [21.0076, 105.7942],
    ],
  },
  // Legal Surface Phạm Hùng road for Motorcycles & Local Cars
  {
    id: 'e_md_ph_ttt',
    from: 'nga_tu_mai_dich',
    to: 'pham_hung_ton_that_thuyet',
    roadNameVi: 'Phạm Hùng (Đường dưới - Làn hỗn hợp / Xe máy)',
    distanceMeters: 940,
    isDivided: true,
    isUrban: true,
    defaultSpeedCarKmh: 60,
    defaultSpeedMotoKmh: 50,
    forbidsMotorcycle: false,
    maneuverAtEnd: 'right',
    instructionVi: 'Đi thẳng đường dưới Phạm Hùng 940m (chú ý Camera phạt nguội 300m phía trước)',
    waypoints: [
      [21.0372, 105.7796],
      [21.0345, 105.7796],
      [21.0314, 105.7795],
      [21.0295, 105.7795],
      [21.0288, 105.7795],
    ],
  },
  {
    id: 'e_ph_ttt_bxmd',
    from: 'pham_hung_ton_that_thuyet',
    to: 'ben_xe_my_dinh',
    roadNameVi: 'Cổng vào Bến xe Mỹ Đình – Phạm Hùng',
    distanceMeters: 160,
    isDivided: true,
    isUrban: true,
    defaultSpeedCarKmh: 50,
    defaultSpeedMotoKmh: 50,
    forbidsMotorcycle: false,
    maneuverAtEnd: 'right',
    instructionVi: 'Rẽ phải vào Bến xe Mỹ Đình',
    waypoints: [
      [21.0288, 105.7795],
      [21.0281, 105.7782],
    ],
  },
  // Detour corridor via Trần Thái Tông -> Tôn Thất Thuyết -> Bến xe Mỹ Đình (used on Auto Re-Route!)
  {
    id: 'e_ttt_detour_1',
    from: 'tran_thai_tong',
    to: 'ton_that_thuyet_detour',
    roadNameVi: 'Phố Trần Thái Tông (Lộ trình thay thế qua vòng xuyến Duy Tân)',
    distanceMeters: 1320,
    isDivided: false,
    isUrban: true,
    defaultSpeedCarKmh: 38,
    defaultSpeedMotoKmh: 38,
    forbidsMotorcycle: false,
    maneuverAtEnd: 'right',
    instructionVi: 'Rẽ trái vào phố Trần Thái Tông, sau đó rẽ phải sang Tôn Thất Thuyết',
    waypoints: [
      [21.0368, 105.7885],
      [21.0320, 105.7882],
      [21.0286, 105.7868],
    ],
  },
  {
    id: 'e_ttt_detour_2',
    from: 'ton_that_thuyet_detour',
    to: 'pham_hung_ton_that_thuyet',
    roadNameVi: 'Phố Tôn Thất Thuyết',
    distanceMeters: 980,
    isDivided: false,
    isUrban: true,
    defaultSpeedCarKmh: 38,
    defaultSpeedMotoKmh: 38,
    forbidsMotorcycle: false,
    maneuverAtEnd: 'straight',
    instructionVi: 'Đi thẳng Tôn Thất Thuyết hướng ra ngã tư Phạm Hùng',
    waypoints: [
      [21.0286, 105.7868],
      [21.0287, 105.7825],
      [21.0288, 105.7795],
    ],
  },
  {
    id: 'e_ttt_detour_direct_bxmd',
    from: 'ton_that_thuyet_detour',
    to: 'ben_xe_my_dinh',
    roadNameVi: 'Tôn Thất Thuyết – Cổng sau Bến xe Mỹ Đình (Nguyễn Hoàng)',
    distanceMeters: 950,
    isDivided: false,
    isUrban: true,
    defaultSpeedCarKmh: 50,
    defaultSpeedMotoKmh: 50,
    forbidsMotorcycle: false,
    maneuverAtEnd: 'right',
    instructionVi: 'Đi vòng qua lối cổng phụ Bến xe Mỹ Đình để tránh nút cấm',
    waypoints: [
      [21.0286, 105.7868],
      [21.0298, 105.7818],
      [21.0281, 105.7782],
    ],
  },
  // Surface extension to Trung Hòa & Thanh Xuân for motorcycle legal routing
  {
    id: 'e_ph_ttt_keangnam',
    from: 'pham_hung_ton_that_thuyet',
    to: 'pham_hung_duong_dinh_nghe',
    roadNameVi: 'Phạm Hùng (Đường dưới qua Keangnam)',
    distanceMeters: 780,
    isDivided: true,
    isUrban: true,
    defaultSpeedCarKmh: 60,
    defaultSpeedMotoKmh: 50,
    forbidsMotorcycle: false,
    maneuverAtEnd: 'straight',
    instructionVi: 'Đi thẳng đường dưới Phạm Hùng qua tòa nhà Keangnam',
    waypoints: [
      [21.0288, 105.7795],
      [21.0221, 105.7812],
    ],
  },
  {
    id: 'e_keangnam_trung_hoa_surface',
    from: 'pham_hung_duong_dinh_nghe',
    to: 'trung_hoa',
    roadNameVi: 'Phạm Hùng – Nút giao Trung Hòa (Đường mặt đất, né Hầm chui)',
    distanceMeters: 2100,
    isDivided: true,
    isUrban: true,
    defaultSpeedCarKmh: 50,
    defaultSpeedMotoKmh: 50,
    forbidsMotorcycle: false,
    maneuverAtEnd: 'straight',
    instructionVi: 'Đi làn mặt đất qua nút giao Trần Duy Hưng (Cấm xe máy xuống hầm Trung Hòa)',
    waypoints: [
      [21.0221, 105.7812],
      [21.0145, 105.7875],
      [21.0076, 105.7942],
    ],
  },
  {
    id: 'e_trung_hoa_thanh_xuan_tunnel',
    from: 'trung_hoa',
    to: 'thanh_xuan',
    roadNameVi: 'Hầm chui Thanh Xuân – Vành đai 3 (Cấm xe máy P.104)',
    distanceMeters: 1850,
    isDivided: true,
    isUrban: false,
    defaultSpeedCarKmh: 70,
    defaultSpeedMotoKmh: 0,
    forbidsMotorcycle: true,
    maneuverAtEnd: 'straight',
    instructionVi: 'Đi qua Hầm chui Thanh Xuân (Chỉ dành cho Ô tô)',
    waypoints: [
      [21.0076, 105.7942],
      [20.9935, 105.8041],
    ],
  },
  {
    id: 'e_trung_hoa_thanh_xuan_surface',
    from: 'trung_hoa',
    to: 'thanh_xuan',
    roadNameVi: 'Khuất Duy Tiến (Đường dưới – Né Hầm chui Thanh Xuân)',
    distanceMeters: 1980,
    isDivided: true,
    isUrban: true,
    defaultSpeedCarKmh: 50,
    defaultSpeedMotoKmh: 50,
    forbidsMotorcycle: false,
    maneuverAtEnd: 'straight',
    instructionVi: 'Đi đường dưới Khuất Duy Tiến (Xe máy không xuống Hầm chui Thanh Xuân)',
    waypoints: [
      [21.0076, 105.7942],
      [21.0002, 105.7995],
      [20.9935, 105.8041],
    ],
  },
];

export interface RouteRequest {
  originId: string;
  destinationId: string;
  vehicle: VehicleProfileType;
  blockedEdgeIds?: string[];
}

export interface ComputedRoute {
  origin: HanoiNode;
  destination: HanoiNode;
  vehicle: VehicleProfileType;
  destinationReached: boolean;
  edges: HanoiRoadEdge[];
  edgeIds: string[];
  segmentNames: string[];
  excludedRestrictedSegments: string[];
  totalDistanceMeters: number;
  estimatedMinutes: number;
  usesRestrictedMotoSegment: boolean;
  polyline: [number, number][];
}

/**
 * FR-02 & Section 3.5: Vehicle-Aware Dijkstra Routing Engine
 * - Automatically strips elevated expressways (Vành đai 3 trên cao CT20) & P.104 tunnels
 *   (Hầm chui Trung Hòa / Thanh Xuân) when profile === 'motorcycle'.
 * - Supports instant Dynamic Re-route when Live AI detects a temporary prohibition sign.
 */
export function computeHanoiRoute(req: RouteRequest): ComputedRoute {
  const origin = HANOI_LOCATIONS[req.originId] ?? HANOI_LOCATIONS.cau_giay;
  const destination = HANOI_LOCATIONS[req.destinationId] ?? HANOI_LOCATIONS.ben_xe_my_dinh;
  const blocked = new Set(req.blockedEdgeIds ?? []);

  const excludedRestrictedSegments = HANOI_EDGES.filter(
    (e) => req.vehicle === 'motorcycle' && e.forbidsMotorcycle
  ).map((e) => e.roadNameVi);

  const allowedEdges = HANOI_EDGES.filter((edge) => {
    if (blocked.has(edge.id)) return false;
    if (req.vehicle === 'motorcycle' && edge.forbidsMotorcycle) return false;
    return true;
  });

  // Optimize travel time (seconds) using Dijkstra
  const bestTime = new Map<string, number>();
  const prevEdge = new Map<string, HanoiRoadEdge>();
  const unvisited = new Set<string>(Object.keys(HANOI_LOCATIONS));

  bestTime.set(origin.id, 0);

  while (unvisited.size > 0) {
    let currentId: string | null = null;
    let currentBest = Infinity;
    for (const nodeId of unvisited) {
      const t = bestTime.get(nodeId) ?? Infinity;
      if (t < currentBest) {
        currentBest = t;
        currentId = nodeId;
      }
    }
    if (!currentId || currentBest === Infinity) break;
    unvisited.delete(currentId);
    if (currentId === destination.id) break;

    for (const edge of allowedEdges) {
      if (edge.from !== currentId) continue;
      const speedKmh =
        req.vehicle === 'motorcycle' ? edge.defaultSpeedMotoKmh : edge.defaultSpeedCarKmh;
      const speedMs = Math.max(5, (speedKmh * 1000) / 3600);
      const travelSec = edge.distanceMeters / speedMs;
      const candidate = currentBest + travelSec;
      if (candidate < (bestTime.get(edge.to) ?? Infinity)) {
        bestTime.set(edge.to, candidate);
        prevEdge.set(edge.to, edge);
      }
    }
  }

  const chosenEdges: HanoiRoadEdge[] = [];
  let cursor = destination.id;
  while (cursor !== origin.id && prevEdge.has(cursor)) {
    const e = prevEdge.get(cursor)!;
    chosenEdges.unshift(e);
    cursor = e.from;
  }

  const destinationReached = cursor === origin.id;
  const totalDistanceMeters = chosenEdges.reduce((sum, e) => sum + e.distanceMeters, 0);
  const totalTimeSec = bestTime.get(destination.id) ?? 0;

  const polyline: [number, number][] = [];
  for (const edge of chosenEdges) {
    for (const pt of edge.waypoints) {
      const last = polyline[polyline.length - 1];
      if (!last || last[0] !== pt[0] || last[1] !== pt[1]) {
        polyline.push(pt);
      }
    }
  }

  return {
    origin,
    destination,
    vehicle: req.vehicle,
    destinationReached,
    edges: chosenEdges,
    edgeIds: chosenEdges.map((e) => e.id),
    segmentNames: chosenEdges.map((e) => e.roadNameVi),
    excludedRestrictedSegments,
    totalDistanceMeters,
    estimatedMinutes: Math.max(1, Math.round((totalTimeSec / 60) * 10) / 10),
    usesRestrictedMotoSegment: chosenEdges.some((e) => e.forbidsMotorcycle),
    polyline,
  };
}
