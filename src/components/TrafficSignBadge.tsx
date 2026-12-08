import { VN_TRAFFIC_CLASS_MAP } from '../core/vnTrafficClasses';

interface TrafficSignBadgeProps {
  classCode: string;
  size?: 'sm' | 'md';
}

export function TrafficSignBadge({ classCode }: TrafficSignBadgeProps) {
  const meta = VN_TRAFFIC_CLASS_MAP[classCode];
  if (!meta) {
    return <span className="priority-chip">{classCode}</span>;
  }

  if (meta.category === 'speed_limit') {
    return (
      <div className="vn-sign-speed" title={`${meta.qcvnCode}: ${meta.nameVi}`}>
        {meta.speedLimitKmh}
      </div>
    );
  }

  if (meta.category === 'traffic_light') {
    return (
      <div className="vn-sign-light" title={meta.nameVi}>
        <span className={`lamp-dot ${classCode === 'TL_RED' ? 'red-on' : ''}`} />
        <span className={`lamp-dot ${classCode === 'TL_YELLOW' ? 'yellow-on' : ''}`} />
        <span className={`lamp-dot ${classCode === 'TL_GREEN' ? 'green-on' : ''}`} />
      </div>
    );
  }

  if (
    meta.category === 'mandatory_lane' ||
    meta.category === 'residential' ||
    meta.category === 'auxiliary'
  ) {
    return (
      <div className="vn-sign-lane" title={`${meta.qcvnCode}: ${meta.nameVi}`}>
        <span>{meta.qcvnCode}</span>
        <span>{meta.shortLabel}</span>
      </div>
    );
  }

  return (
    <div className="vn-sign-prohibit" title={`${meta.qcvnCode}: ${meta.nameVi}`}>
      <span>{meta.shortLabel}</span>
    </div>
  );
}
