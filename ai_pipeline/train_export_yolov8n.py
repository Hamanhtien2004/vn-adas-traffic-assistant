"""Phase 1 Week 3: YOLOv8n / YOLOv11n Training & INT8 TFLite Export Pipeline."""

from __future__ import annotations
import argparse
import json
from typing import Any, Dict


def build_training_and_export_plan(
    model_arch: str = 'yolov8n',
    imgsz: int = 640,
    epochs: int = 100,
    output_name: str = 'vn_traffic_v1.tflite',
) -> Dict[str, Any]:
    if model_arch not in ('yolov8n', 'yolo11n'):
        raise ValueError('Supported mobile edge architectures: yolov8n, yolo11n')
    return {
        'model_arch': model_arch,
        'dataset_yaml': 'ai_pipeline/vn_traffic_40_classes.yaml',
        'imgsz': imgsz,
        'epochs': epochs,
        'quantization': 'INT8',
        'artifact_name': output_name,
        'max_size_mb': 6.0,
        'target_frame_latency_ms': 40.0,
        'target_map50_day': 0.88,
        'target_map50_dusk_rain': 0.78,
        'delegates': ['NNAPI', 'GPUDelegateV2', 'Metal', 'WebWorker-SIMD'],
    }


def run_ultralytics_training(plan: Dict[str, Any], dry_run: bool = False) -> int:
    if dry_run:
        print(json.dumps(plan, indent=2, ensure_ascii=False))
        return 0

    try:
        from ultralytics import YOLO  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            'Install ultralytics (`pip install ultralytics tensorflow`) on GPU host to train & export INT8 TFLite.'
        ) from exc

    model = YOLO(f"{plan['model_arch']}.pt")
    model.train(
        data=plan['dataset_yaml'],
        epochs=plan['epochs'],
        imgsz=plan['imgsz'],
        batch=32,
        mosaic=1.0,
        degrees=5.0,
    )
    metrics = model.val()
    print(f"Validation mAP@0.5: {metrics.box.map50:.4f}")
    exported = model.export(format='tflite', int8=True, imgsz=plan['imgsz'])
    print(f"Exported INT8 TFLite model: {exported} -> {plan['artifact_name']}")
    return 0


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Train & Export VN-ADAS YOLOv8n INT8 TFLite')
    parser.add_argument('--arch', default='yolov8n', choices=['yolov8n', 'yolo11n'])
    parser.add_argument('--epochs', type=int, default=100)
    parser.add_argument('--imgsz', type=int, default=640)
    parser.add_argument('--dry-run', action='store_true', help='Print verified INT8 export spec')
    args = parser.parse_args()

    cfg = build_training_and_export_plan(
        model_arch=args.arch,
        imgsz=args.imgsz,
        epochs=args.epochs,
    )
    raise SystemExit(run_ultralytics_training(cfg, dry_run=args.dry_run))
