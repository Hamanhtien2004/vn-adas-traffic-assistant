# VN-ADAS — Trợ lý Lái xe Thông minh & Cảnh báo Camera Phạt Nguội

Ứng dụng **Mobile Web App / PWA + SQLite R-Tree Spatial Backend + Python Edge AI Pipeline** triển khai theo đầy đủ đặc tả kỹ thuật trong tài liệu `Ke_Hoach_Chi_Tiet_App_ADAS_Dan_Duong_Canh_Bao_Cam_AI.docx`.

## 1. Các Ràng buộc & Tính năng Đã Triển khai

- **FR-01 & Mục 3.5 (Hồ sơ Phương tiện & Thông tư 31/2019/TT-BGTVT):** Chọn `Xe máy`, `Ô tô con`, `Xe tải`; tự động áp bảng tốc độ tối đa trong/ngoài khu đông dân cư, kiểm tra biển phân làn `R.412`, đèn đỏ kèm biển phụ `S.509`.
- **FR-02 (Định tuyến & Split-Screen 70% Camera AI / 30% Mini-Map):** Khi chọn `Xe máy`, hệ thống tự động loại bỏ **Vành đai 3 trên cao (CT20)** và **Hầm chui Trung Hòa / Thanh Xuân (P.104)**; hỗ trợ **Tự động Re-route** ngay khi AI đọc được biển cấm rẽ mới (`P.123a/b`) tại hiện trường.
- **FR-03, Mục 3.1 & 3.2 (Web Worker AI tách luồng, Drop-oldest & Lọc nhiễu 3 Frame):**
  - Toàn bộ xử lý ảnh chạy trên **Background Web Worker** (`src/workers/aiVision.worker.ts`) với hàng đợi dung lượng 1 (`SingleBufferFrameGate` — hủy ngay frame thừa khi luồng AI bận).
  - Cắt **ROI 65% phía trên & bên phải** khung hình theo quy chuẩn `QCVN 41:2019/BGTVT`.
  - Chỉ xác nhận biển báo khi đồng thời đạt `Confidence >= 0.72`, `>= 3 khung hình liên tiếp`, và diện tích `Bounding Box > 32x32 px`.
- **FR-04 & Mục 3.3 (Bộ lọc Kalman 1D GPS & Khóa Drift 0 km/h):** Làm mượt vận tốc GPS; ép tốc độ hiển thị về `0 km/h` khi dừng đèn đỏ có độ trôi tọa độ `< 3m / 2s`; tự động khóa ô chọn điểm đến khi xe lăn bánh `> 5 km/h` (**NFR-05**).
- **FR-05 & Mục 5.1, 5.2 (CSDL SQLite R-Tree & Directional Geofencing 4 Bước):**
  - Backend Node 24 tích hợp `SQLite R-Tree` (`server/cameraDb.ts`) truy vấn không gian `< 2ms` cùng script SQL Server 2022 (`server/sql/schema_sqlserver.sql`).
  - Lọc chính xác góc ống kính `±30°` ngược chiều xe chạy, phát TTS tiếng Việt ở `250m–320m` và tiếng bíp + nháy đỏ ở `<= 100m`.
- **FR-06, FR-07, NFR-04 & Mục 7 (TTS Tiếng Việt, Cooldown 15s, HUD Mode & Hạ nhiệt > 43°C):**
  - Cảnh báo giọng nói `vi-VN` kèm chu kỳ hồi chiêu `15 giây` chống làm phiền.
  - Chế độ **HUD Mode** nền đen OLED `#000000` (tắt render video, giữ AI & GPS chạy ngầm, hỗ trợ lật gương chiếu kính lái).
  - Tự động hạ luồng camera từ `1280x720 @ 30 FPS` xuống `640x480 @ 15 FPS` khi nhiệt độ pin vượt `43°C`.
- **Giai đoạn 1 (`ai_pipeline/`):** Cấu hình chuẩn 40 lớp biển báo & đèn tín hiệu VN (`vn_traffic_40_classes.yaml`), pipeline Data Augmentation (mưa, lóa nắng, rung lắc xe máy Motion Blur, ban đêm) và script huấn luyện/xuất `vn_traffic_v1.tflite` (`INT8`).

## 2. Cách Chạy & Kiểm thử

```powershell
# 1. Chạy kiểm thử tự động TypeScript (18 tests) & Python (4 tests)
npm test
npm run test:py

# 2. Khởi chạy Backend SQLite R-Tree API (cổng 3001)
npm run dev:api

# 3. Khởi chạy Giao diện Web App / PWA (cổng 5173)
npm run dev:web
```

Mở trình duyệt tại `http://localhost:5173`.
