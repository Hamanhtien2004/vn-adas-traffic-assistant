import os
import unittest
import numpy as np
import yaml

from ai_pipeline.augmentation_pipeline import (
    apply_hanoi_weather_augmentation,
    crop_qcvn41_roi,
    load_vn_traffic_dataset_config,
)
from ai_pipeline.train_export_yolov8n import build_training_and_export_plan


class TestVnTrafficAiPipeline(unittest.TestCase):
    def test_dataset_yaml_defines_exact_40_vietnam_traffic_classes(self):
        cfg_path = os.path.join(
            os.path.dirname(__file__), '..', 'vn_traffic_40_classes.yaml'
        )
        cfg = load_vn_traffic_dataset_config(cfg_path)
        self.assertEqual(cfg['nc'], 40)
        self.assertEqual(len(cfg['names']), 40)
        # Must cover core QCVN 41:2019 signs required in FR-03 & Section 3.5
        names = set(cfg['names'].values()) if isinstance(cfg['names'], dict) else set(cfg['names'])
        for required in [
            'P.102_cam_di_nguoc_chieu',
            'P.104_cam_xe_may',
            'P.123a_cam_re_trai',
            'P.123b_cam_re_phai',
            'P.127_50_toc_do_50',
            'P.127_60_toc_do_60',
            'R.412_lan_xe_may',
            'R.412_lan_oto',
            'R.420_khu_dong_dan_cu',
            'S.509_duoc_re_phai_den_do',
            'TL_RED',
            'TL_YELLOW',
            'TL_GREEN',
        ]:
            self.assertIn(required, names)

    def test_crop_qcvn41_roi_extracts_top_and_right_65_percent_region(self):
        # 720p frame: 720 height x 1280 width x 3 channels
        frame = np.ones((720, 1280, 3), dtype=np.uint8) * 200
        masked, roi_meta = crop_qcvn41_roi(frame)
        self.assertEqual(masked.shape, frame.shape)
        self.assertAlmostEqual(roi_meta['active_area_ratio'], 0.65, delta=0.03)
        # Top-right sign area must remain intact
        self.assertEqual(int(masked[100, 1100, 0]), 200)
        # Bottom-left hood / front-wheel road area must be zeroed out
        self.assertEqual(int(masked[690, 100, 0]), 0)

    def test_augmentation_simulates_motion_blur_rain_glare_and_night(self):
        rng_frame = np.full((240, 320, 3), 120, dtype=np.uint8)
        rng_frame[60:120, 140:200] = [0, 0, 255]  # Red traffic sign patch

        for mode in ['motion_blur', 'rain', 'sun_glare', 'night']:
            out = apply_hanoi_weather_augmentation(rng_frame, mode=mode, seed=42)
            self.assertEqual(out.shape, rng_frame.shape)
            self.assertEqual(out.dtype, np.uint8)
            self.assertFalse(np.array_equal(out, rng_frame), f'{mode} must transform frame')

    def test_export_plan_enforces_int8_tflite_and_latency_budget(self):
        plan = build_training_and_export_plan(
            model_arch='yolov8n',
            imgsz=640,
            epochs=100,
            output_name='vn_traffic_v1.tflite',
        )
        self.assertEqual(plan['quantization'], 'INT8')
        self.assertEqual(plan['artifact_name'], 'vn_traffic_v1.tflite')
        self.assertLessEqual(plan['max_size_mb'], 6.0)
        self.assertLessEqual(plan['target_frame_latency_ms'], 40.0)
        self.assertGreaterEqual(plan['target_map50_day'], 0.88)


if __name__ == '__main__':
    unittest.main()
