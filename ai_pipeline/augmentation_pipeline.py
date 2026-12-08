"""Data Augmentation & QCVN 41:2019 ROI Calibration for Vietnam Traffic Edge AI."""

from __future__ import annotations
from typing import Any, Dict, Tuple
import cv2
import numpy as np
import yaml


def load_vn_traffic_dataset_config(yaml_path: str) -> Dict[str, Any]:
    with open(yaml_path, 'r', encoding='utf-8') as f:
        data = yaml.safe_load(f)
    if not isinstance(data, dict) or data.get('nc') != 40:
        raise ValueError('VN traffic dataset config must define exactly 40 classes.')
    return data


def crop_qcvn41_roi(frame: np.ndarray) -> Tuple[np.ndarray, Dict[str, float]]:
    """
    Section 3.2 Constraint: Scan only the 65% top & right Region of Interest (ROI)
    where overhead lane gantries (R.412), traffic signal poles, and right-side signs
    are installed under QCVN 41:2019/BGTVT, ignoring the bottom-left 35% hood/road.

    Geometry:
      - Top 50% of frame across full width (0.50 * W * H)
      - Right 30% of frame across bottom 50% (0.30 * W * 0.50 * H = 0.15 * W * H)
      Total active ROI = 65.0% of frame area.
    """
    h, w = frame.shape[:2]
    top_cut = int(round(h * 0.50))
    right_cut = int(round(w * 0.70))

    mask = np.zeros((h, w), dtype=np.uint8)
    mask[:top_cut, :] = 1
    mask[top_cut:, right_cut:] = 1

    masked = frame.copy()
    masked[mask == 0] = 0
    active_ratio = float(np.count_nonzero(mask)) / float(h * w)

    return masked, {
        'active_area_ratio': active_ratio,
        'top_cut_px': float(top_cut),
        'right_cut_px': float(right_cut),
    }


def apply_hanoi_weather_augmentation(
    frame: np.ndarray,
    mode: str = 'motion_blur',
    seed: int = 42,
) -> np.ndarray:
    """
    Simulates real Vietnamese street riding disturbances (Phase 1 Week 2 & Risk 2):
      - motion_blur: handlebar vibration blur on uneven asphalt
      - rain: tropical rain streaks + contrast reduction
      - sun_glare: harsh afternoon backlight flare on Xuân Thủy - Phạm Hùng axis
      - night: low-light gamma compression + CMOS ISO grain
    """
    rng = np.random.default_rng(seed)
    img = frame.copy()
    h, w = img.shape[:2]

    if mode == 'motion_blur':
        ksize = 9
        kernel = np.zeros((ksize, ksize), dtype=np.float32)
        kernel[ksize // 2, :] = 1.0 / ksize
        return cv2.filter2D(img, -1, kernel)

    if mode == 'rain':
        rain_layer = np.zeros_like(img)
        num_drops = max(40, (h * w) // 900)
        for _ in range(num_drops):
            x = int(rng.integers(0, max(1, w - 6)))
            y = int(rng.integers(0, max(1, h - 14)))
            cv2.line(rain_layer, (x, y), (x + 3, y + 12), (210, 215, 220), 1)
        rain_blur = cv2.GaussianBlur(rain_layer, (3, 3), 0)
        dimmed = cv2.convertScaleAbs(img, alpha=0.82, beta=-8)
        return cv2.addWeighted(dimmed, 1.0, rain_blur, 0.55, 0)

    if mode == 'sun_glare':
        yy, xx = np.ogrid[:h, :w]
        cx, cy = w * 0.72, h * 0.18
        dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
        radius = max(h, w) * 0.55
        glow = np.clip(1.0 - dist / radius, 0.0, 1.0) ** 2
        flare = (glow[..., None] * np.array([150.0, 205.0, 255.0])).astype(np.float32)
        return np.clip(img.astype(np.float32) + flare, 0, 255).astype(np.uint8)

    if mode == 'night':
        norm = img.astype(np.float32) / 255.0
        dark = np.power(norm, 1.85) * 145.0
        noise = rng.normal(0.0, 7.5, size=img.shape).astype(np.float32)
        return np.clip(dark + noise, 0, 255).astype(np.uint8)

    raise ValueError(f'Unsupported augmentation mode: {mode}')
