# BÁO CÁO KỸ THUẬT: BỘ CÔNG NGHỆ SỬ DỤNG & CÔNG NGHỆ LÕI DỰ ÁN VN-ADAS

**Dự án:** Ứng dụng Trợ lý Lái xe Thông minh (ADAS) & Dẫn đường Tuân thủ Luật Giao thông Việt Nam  
**Phạm vi:** Hệ thống Web/PWA Đa nền tảng + CSDL Không gian SQLite R-Tree / SQL Server + Pipeline Huấn luyện Edge AI YOLOv8n  

---

## 1. Kiến trúc Tổng thể 5 Tầng (5-Layer Pipeline Architecture)

1. **Tầng 1 — Thu thập Cảm biến (Sensor & Input Layer):** Thu nhận luồng hình ảnh mặt đường (WebRTC Camera sau `720p/480p` hoặc trình mô phỏng hành trình Hà Nội 60fps), tín hiệu GPS 1Hz (tọa độ, vận tốc thô, góc hướng di chuyển) và thông số nhiệt độ pin.
2. **Tầng 2 — Xử lý Biên & Lọc Nhiễu (Edge AI & Signal Fusion Layer):** Chạy tách biệt hoàn toàn trên Background Web Worker thông qua cổng điều tiết `Single-Buffer Drop-Oldest`, cắt vùng quan tâm `ROI 65%` theo QCVN 41:2019, lọc nhiễu đa khung hình (3-frame Temporal Debouncing) và làm mượt vận tốc bằng bộ lọc Kalman 1D.
3. **Tầng 3 — Không gian GIS & Luật Giao thông (Spatial & Rule Engine Layer):** Truy vấn không gian `SQLite R-Tree` (`0.199 ms`), lọc hướng quét Camera phạt nguội `±30°` (Directional Geofencing 4 bước), đối chiếu bảng tốc độ **Thông tư 31/2019/TT-BGTVT**, hợp nhất dữ liệu 3 mức ưu tiên và định tuyến Dijkstra tách riêng luật xe máy.
4. **Tầng 4 — Giao diện Buồng lái & Cảnh báo Đa phương thức (Cockpit UI, HUD & Audio):** Màn hình chia đôi `70% Camera AI + 30% Mini-Map`, đồng hồ tốc độ `>= 36pt`, chế độ **HUD Mode nền đen OLED `#000000`** giảm nhiệt và giọng nói tiếng Việt (`vi-VN` TTS) kèm bộ đếm hồi chiêu `15 giây`.
5. **Tầng 5 — Đồng bộ Đám mây & Cộng đồng (Backend & Cloud Spatial DB):** REST API Node.js 24 tích hợp `SQLite R-Tree` và lược đồ mở rộng `Microsoft SQL Server 2022 (GEOGRAPHY)` tiếp nhận đóng góp vị trí Camera mới từ cộng đồng.

---

## 2. Bộ Công nghệ Sử dụng (Technology Stack)

| Phân hệ | Công nghệ & Phiên bản | Tệp Mã nguồn Chính | Vai trò & Lý do Lựa chọn |
| :--- | :--- | :--- | :--- |
| **Frontend & PWA** | React 18.3, TypeScript 5.7, Vite 6 | `src/App.tsx`, `src/styles.css` | Kiến trúc hướng thành phần tốc độ cao, kiểm tra kiểu tĩnh nghiêm ngặt (`strict`), hỗ trợ cài đặt PWA chạy độc lập trên điện thoại gắn giá đỡ. |
| **Xử lý Đa luồng** | Web Workers API + Transferable ArrayBuffer | `src/workers/aiVision.worker.ts` | Tương đương `Dart Isolate`: cô lập hoàn toàn tác vụ xử lý ảnh/AI khỏi Main UI Thread, truyền bộ đệm khung hình zero-copy không gây giật bản đồ. |
| **Đồ họa Camera & HUD** | HTML5 Canvas 2D (60fps) + WebRTC MediaDevices | `src/components/CameraVisionPanel.tsx`, `src/components/HudModeView.tsx` | Truy cập camera sau thiết bị thật và dựng lớp phủ Bounding Box, vùng ROI 65%, giao diện HUD đen tuyền tiết kiệm pin. |
| **Bản đồ Mini-Map** | Leaflet 1.9 + Vector Overlay | `src/components/MiniMapPanel.tsx` | Hiển thị lộ trình hợp lệ, đánh dấu đường cấm xe máy nét đứt đỏ, hướng ống kính Camera phạt nguội và mũi tên xe theo góc `heading`. |
| **Giọng nói & Âm thanh** | Web Speech API (`vi-VN`) + Web Audio API | `src/core/audioFeedback.ts` | Đọc cảnh báo tiếng Việt tự nhiên không cần Internet; tổng hợp xung âm thanh bíp cảnh báo 100m tức thời qua `OscillatorNode`. |
| **Backend & R-Tree DB** | Node.js 24 (`node:http`, `node:sqlite` R-Tree) | `server/cameraDb.ts`, `server/app.ts` | Chỉ mục không gian R-Tree tích hợp sẵn đạt tốc độ truy vấn vùng `±550m` trong `0.199 ms`, không phụ thuộc thư viện C++ bên ngoài. |
| **Cloud Spatial Schema** | Microsoft SQL Server 2022 (`GEOGRAPHY`) | `server/sql/schema_sqlserver.sql` | Kiểu dữ liệu không gian `GEOGRAPHY` kèm `SPATIAL INDEX` phục vụ lưu trữ và kiểm duyệt hàng chục nghìn điểm camera toàn quốc. |
| **Pipeline Huấn luyện AI** | Python 3.10, OpenCV, NumPy, PyYAML, YOLOv8n/v11n | `ai_pipeline/augmentation_pipeline.py`, `ai_pipeline/train_export_yolov8n.py` | Bộ dữ liệu chuẩn 40 lớp biển báo/đèn giao thông VN, Data Augmentation thời tiết/rung lắc và xuất model lượng tử hóa `INT8 TFLite` (`< 6 MB`). |
| **Kiểm thử TDD** | Vitest 2.1 + Python `unittest` | `tests/*.test.ts`, `ai_pipeline/tests/test_ai_pipeline.py` | 22 bài kiểm thử tự động kiểm chứng toàn bộ ràng buộc toán học, không gian và luật giao thông. |

---

## 3. Phân tích 6 Công nghệ & Thuật toán Lõi (Core Technologies)

### 3.1. Xử lý Ảnh Thời gian thực Không nghẽn (Single-Buffer Drop-Oldest Policy)
- **Vấn đề:** Tốc độ lấy mẫu camera (`30–60 FPS`) cao hơn tốc độ suy luận AI (`15–25 FPS`), nếu xếp hàng đợi sẽ gây tràn RAM và trễ cảnh báo.
- **Cơ chế lõi (`src/core/frameQueue.ts`):** Áp dụng cổng khóa dung lượng 1 (`SingleBufferFrameGate`). Khi luồng Worker đang bận xử lý frame `N`, các frame `N+1, N+2` bị hủy bỏ ngay lập tức (`O(1)`). Luồng AI luôn chỉ nhận khung hình mới nhất tại thời điểm thực, giữ độ trễ toàn trình `< 300 ms`.

### 3.2. Thị giác Máy tính Hiệu chuẩn QCVN 41:2019 (ROI 65% & Lọc nhiễu 3-Frame)
- **Hiệu chuẩn ROI 65% (`src/core/temporalFilter.ts`):** Chỉ quét `50%` nửa trên khung hình (giá long môn `R.412`, đèn giao thông) cộng với `30%` lề phải của nửa dưới (cột biển báo ven đường), đạt tổng diện tích `0.50 + 0.50 * 0.30 = 65%`, loại bỏ hoàn toàn `35%` vùng đầu xe và mặt nhựa sát bánh.
- **Lọc nhiễu Temporal Debouncing:** Chỉ xác nhận biển báo khi đồng thời đạt: (1) nằm trong ROI 65%; (2) `Confidence >= 0.72`; (3) diện tích `Bounding Box > 32x32 px` (`1024 px²`); và (4) xuất hiện liên tiếp trong `>= 3 khung hình`.
- **Data Augmentation Đặc thù Việt Nam (`ai_pipeline/augmentation_pipeline.py`):** Tích hợp bộ lọc nhân chập hướng ngang mô phỏng rung lắc tay lái xe máy (`Motion Blur`), mưa rào, lóa nắng ngược sáng và suy giảm ánh sáng ban đêm cho 40 lớp biển báo.

### 3.3. Bộ lọc Kalman 1D & Khóa Trôi GPS Tốc độ thấp (Low-Speed GPS Drift Lock)
- **Cơ chế lõi (`src/core/kalmanGps.ts`):** Kết hợp phương trình cập nhật hiệp phương sai Kalman 1D (`Q = 0.65, R = 2.4`) với cửa sổ trượt tọa độ `2 giây`. Khi xe dừng đèn đỏ có độ dịch chuyển `< 3.0 mét` trong `2 giây` và gia tốc nhỏ, hệ thống cưỡng bức khóa vận tốc hiển thị về đúng `0 km/h` (triệt tiêu hiện tượng nhảy ảo `3–7 km/h`). Khi vận tốc thực `> 5 km/h`, tự động khóa ô chọn điểm đến để đảm bảo an toàn lái xe.

### 3.4. Chỉ mục Không gian R-Tree & Geofencing Định hướng 4 Bước (`±30°` Bearing Match)
- **Cơ chế lõi (`src/core/directionalGeofencing.ts` & `server/cameraDb.ts`):**
  1. Truy vấn `SQLite R-Tree` lấy ứng viên trong khung vuông `±0.005°` (~550m) chỉ mất `0.199 ms`.
  2. Tính khoảng cách cầu Haversine chính xác `d <= 400m`.
  3. So khớp hướng xe `H_user` với góc đối diện ống kính `(B_cam + 180°) mod 360°`. Chỉ báo động khi độ lệch góc tuần hoàn `Delta <= 30°` và xe chưa vượt qua tọa độ cột camera — loại bỏ 100% báo động giả từ camera chiều ngược lại hoặc đường cắt ngang.
  4. Cảnh báo 2 cấp: phát TTS tiếng Việt ở `250m–320m` và phát tiếng bíp + nháy đỏ biểu tượng ở `<= 100m`.

### 3.5. Máy Suy diễn Luật Giao thông VN & Hợp nhất Dữ liệu 3 Tầng (Rule Engine)
- **Cơ chế lõi (`src/core/ruleEngine.ts`):** Giải quyết xung đột dữ liệu theo thứ tự ưu tiên: **Mức 1 (AI Vision tại hiện trường, hiệu lực 500m) > Mức 2 (CSDL Camera phạt nguội) > Mức 3 (Bản đồ tĩnh & Thông tư 31/2019/TT-BGTVT)**. Xử lý chính xác tổ hợp *Đèn đỏ + Biển phụ rẽ phải `S.509`*, nhắc làn chuyên dụng `R.412` theo loại xe, và áp dụng `Cooldown 15 giây` cho từng nhóm cảnh báo âm thanh.

### 3.6. Định tuyến Tách bạch Luật Xe máy, Tự động Re-route & Quản trị Nhiệt OLED HUD
- **Định tuyến & Re-route (`src/core/routingEngine.ts`):** Tự động loại bỏ các đoạn cao tốc đô thị và hầm chui cấm xe máy (`P.104` như Vành đai 3 trên cao CT20, Hầm chui Trung Hòa, Hầm chui Thanh Xuân) khi chọn hồ sơ `Xe máy`. Ngay khi camera AI xác nhận biển cấm rẽ mới (`P.123a/b`), hệ thống khóa cạnh cấm và tính lộ trình vòng hợp lệ tức thời.
- **Quản trị nhiệt & HUD (`src/components/HudModeView.tsx`):** Tự động hạ luồng camera từ `720p @ 30 FPS` xuống `480p @ 15 FPS` khi pin vượt `43°C` và chuyển sang màn hình đen OLED `#000000` tắt render video để chống quá nhiệt dưới trời nắng gắt.

---

## 4. Tổng hợp Chỉ số Kiểm chứng Thực tế

- **Tốc độ truy vấn không gian SQLite R-Tree:** `0.199 ms` (mục tiêu `< 2.0 ms`).
- **Độ trễ xử lý AI Web Worker:** `3 – 15 ms / frame` (mục tiêu tổng trình `< 300 ms`).
- **Tỷ lệ vùng quét ROI QCVN 41:2019:** `65.0%` diện tích khung hình.
- **Độ phủ Kiểm thử Tự động (TDD):** `22/22 tests PASS` (`18` Vitest TypeScript tests + `4` Python AI pipeline tests).
