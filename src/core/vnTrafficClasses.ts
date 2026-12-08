export type SignCategory =
  | 'prohibition'
  | 'speed_limit'
  | 'mandatory_lane'
  | 'residential'
  | 'warning'
  | 'auxiliary'
  | 'traffic_light';

export interface VnTrafficSignMeta {
  id: number;
  classCode: string;
  qcvnCode: string;
  nameVi: string;
  shortLabel: string;
  category: SignCategory;
  speedLimitKmh?: number;
}

export const VN_TRAFFIC_CLASSES: VnTrafficSignMeta[] = [
  { id: 0, classCode: 'P.102_cam_di_nguoc_chieu', qcvnCode: 'P.102', nameVi: 'Cấm đi ngược chiều', shortLabel: 'CẤM NGƯỢC', category: 'prohibition' },
  { id: 1, classCode: 'P.103a_cam_oto', qcvnCode: 'P.103a', nameVi: 'Cấm xe ô tô', shortLabel: 'CẤM Ô TÔ', category: 'prohibition' },
  { id: 2, classCode: 'P.104_cam_xe_may', qcvnCode: 'P.104', nameVi: 'Cấm xe mô tô / xe máy', shortLabel: 'CẤM XE MÁY', category: 'prohibition' },
  { id: 3, classCode: 'P.106a_cam_xe_tai', qcvnCode: 'P.106a', nameVi: 'Cấm xe ô tô tải', shortLabel: 'CẤM XE TẢI', category: 'prohibition' },
  { id: 4, classCode: 'P.123a_cam_re_trai', qcvnCode: 'P.123a', nameVi: 'Cấm rẽ trái', shortLabel: 'CẤM RẼ TRÁI', category: 'prohibition' },
  { id: 5, classCode: 'P.123b_cam_re_phai', qcvnCode: 'P.123b', nameVi: 'Cấm rẽ phải', shortLabel: 'CẤM RẼ PHẢI', category: 'prohibition' },
  { id: 6, classCode: 'P.124a_cam_quay_dau', qcvnCode: 'P.124a', nameVi: 'Cấm quay đầu xe', shortLabel: 'CẤM QUAY ĐẦU', category: 'prohibition' },
  { id: 7, classCode: 'P.124b_cam_oto_quay_dau', qcvnCode: 'P.124b', nameVi: 'Cấm ô tô quay đầu', shortLabel: 'Ô TÔ CẤM QĐ', category: 'prohibition' },
  { id: 8, classCode: 'P.125_cam_vuot', qcvnCode: 'P.125', nameVi: 'Cấm vượt', shortLabel: 'CẤM VƯỢT', category: 'prohibition' },
  { id: 9, classCode: 'P.127_30_toc_do_30', qcvnCode: 'P.127', nameVi: 'Tốc độ tối đa 30 km/h', shortLabel: '30', category: 'speed_limit', speedLimitKmh: 30 },
  { id: 10, classCode: 'P.127_40_toc_do_40', qcvnCode: 'P.127', nameVi: 'Tốc độ tối đa 40 km/h', shortLabel: '40', category: 'speed_limit', speedLimitKmh: 40 },
  { id: 11, classCode: 'P.127_50_toc_do_50', qcvnCode: 'P.127', nameVi: 'Tốc độ tối đa 50 km/h', shortLabel: '50', category: 'speed_limit', speedLimitKmh: 50 },
  { id: 12, classCode: 'P.127_60_toc_do_60', qcvnCode: 'P.127', nameVi: 'Tốc độ tối đa 60 km/h', shortLabel: '60', category: 'speed_limit', speedLimitKmh: 60 },
  { id: 13, classCode: 'P.127_70_toc_do_70', qcvnCode: 'P.127', nameVi: 'Tốc độ tối đa 70 km/h', shortLabel: '70', category: 'speed_limit', speedLimitKmh: 70 },
  { id: 14, classCode: 'P.127_80_toc_do_80', qcvnCode: 'P.127', nameVi: 'Tốc độ tối đa 80 km/h', shortLabel: '80', category: 'speed_limit', speedLimitKmh: 80 },
  { id: 15, classCode: 'P.128_cam_bop_coi', qcvnCode: 'P.128', nameVi: 'Cấm sử dụng còi', shortLabel: 'CẤM CÒI', category: 'prohibition' },
  { id: 16, classCode: 'P.130_cam_dung_va_do_xe', qcvnCode: 'P.130', nameVi: 'Cấm dừng xe và đỗ xe', shortLabel: 'CẤM DỪNG ĐỖ', category: 'prohibition' },
  { id: 17, classCode: 'P.131a_cam_do_xe', qcvnCode: 'P.131a', nameVi: 'Cấm đỗ xe', shortLabel: 'CẤM ĐỖ', category: 'prohibition' },
  { id: 18, classCode: 'DP.133_het_cam_vuot', qcvnCode: 'DP.133', nameVi: 'Hết cấm vượt', shortLabel: 'HẾT CẤM VƯỢT', category: 'prohibition' },
  { id: 19, classCode: 'DP.134_het_han_che_toc_do_toi_da', qcvnCode: 'DP.134', nameVi: 'Hết hạn chế tốc độ tối đa', shortLabel: 'HẾT GH TĐ', category: 'prohibition' },
  { id: 20, classCode: 'DP.135_het_tat_ca_cac_lenh_cam', qcvnCode: 'DP.135', nameVi: 'Hết tất cả các lệnh cấm', shortLabel: 'HẾT LỆNH CẤM', category: 'prohibition' },
  { id: 21, classCode: 'R.301a_huong_di_thang_phai_theo', qcvnCode: 'R.301a', nameVi: 'Các xe chỉ được đi thẳng', shortLabel: 'ĐI THẲNG', category: 'mandatory_lane' },
  { id: 22, classCode: 'R.301d_huong_re_phai_phai_theo', qcvnCode: 'R.301d', nameVi: 'Các xe chỉ được rẽ phải', shortLabel: 'CHỈ RẼ PHẢI', category: 'mandatory_lane' },
  { id: 23, classCode: 'R.301e_huong_re_trai_phai_theo', qcvnCode: 'R.301e', nameVi: 'Các xe chỉ được rẽ trái', shortLabel: 'CHỈ RẼ TRÁI', category: 'mandatory_lane' },
  { id: 24, classCode: 'R.303_noi_giao_nhau_chay_theo_vong_xuyen', qcvnCode: 'R.303', nameVi: 'Nơi giao nhau chạy theo vòng xuyến', shortLabel: 'VÒNG XUYẾN', category: 'mandatory_lane' },
  { id: 25, classCode: 'R.407a_duong_mot_chieu', qcvnCode: 'R.407a', nameVi: 'Đường một chiều', shortLabel: '1 CHIỀU', category: 'mandatory_lane' },
  { id: 26, classCode: 'R.411_huong_di_tren_moi_lan_duong', qcvnCode: 'R.411', nameVi: 'Hướng đi trên mỗi làn đường theo vạch kẻ', shortLabel: 'HƯỚNG LÀN', category: 'mandatory_lane' },
  { id: 27, classCode: 'R.412_lan_xe_may', qcvnCode: 'R.412f', nameVi: 'Làn đường dành riêng cho xe máy', shortLabel: 'LÀN XE MÁY', category: 'mandatory_lane' },
  { id: 28, classCode: 'R.412_lan_oto', qcvnCode: 'R.412b', nameVi: 'Làn đường dành riêng cho xe ô tô con', shortLabel: 'LÀN Ô TÔ', category: 'mandatory_lane' },
  { id: 29, classCode: 'R.412_lan_xe_buyt', qcvnCode: 'R.412e', nameVi: 'Làn đường dành riêng cho xe buýt BRT', shortLabel: 'LÀN BRT', category: 'mandatory_lane' },
  { id: 30, classCode: 'R.415_gop_lan_duong_theo_phuong_tien', qcvnCode: 'R.415', nameVi: 'Biển gộp làn đường theo phương tiện', shortLabel: 'PHÂN LÀN', category: 'mandatory_lane' },
  { id: 31, classCode: 'R.420_khu_dong_dan_cu', qcvnCode: 'R.420', nameVi: 'Bắt đầu khu đông dân cư', shortLabel: 'ĐÔNG DÂN CƯ', category: 'residential' },
  { id: 32, classCode: 'R.421_het_khu_dong_dan_cu', qcvnCode: 'R.421', nameVi: 'Hết khu đông dân cư', shortLabel: 'HẾT KĐDC', category: 'residential' },
  { id: 33, classCode: 'W.205a_duong_giao_nhau', qcvnCode: 'W.205a', nameVi: 'Đường giao nhau', shortLabel: 'GIAO NHAU', category: 'warning' },
  { id: 34, classCode: 'W.207a_giao_nhau_voi_duong_khong_uu_tien', qcvnCode: 'W.207a', nameVi: 'Giao nhau với đường không ưu tiên', shortLabel: 'ĐƯỜNG ƯU TIÊN', category: 'warning' },
  { id: 35, classCode: 'W.224_duong_nguoi_di_bo_cat_ngang', qcvnCode: 'W.224', nameVi: 'Đường người đi bộ cắt ngang', shortLabel: 'ĐI BỘ QUA', category: 'warning' },
  { id: 36, classCode: 'S.509_duoc_re_phai_den_do', qcvnCode: 'S.509', nameVi: 'Đèn đỏ được phép rẽ phải (chú ý nhường người đi bộ)', shortLabel: 'ĐƯỢC RẼ PHẢI', category: 'auxiliary' },
  { id: 37, classCode: 'TL_RED', qcvnCode: 'ĐÈN ĐỎ', nameVi: 'Tín hiệu đèn giao thông ĐỎ', shortLabel: 'ĐÈN ĐỎ', category: 'traffic_light' },
  { id: 38, classCode: 'TL_YELLOW', qcvnCode: 'ĐÈN VÀNG', nameVi: 'Tín hiệu đèn giao thông VÀNG', shortLabel: 'ĐÈN VÀNG', category: 'traffic_light' },
  { id: 39, classCode: 'TL_GREEN', qcvnCode: 'ĐÈN XANH', nameVi: 'Tín hiệu đèn giao thông XANH', shortLabel: 'ĐÈN XANH', category: 'traffic_light' },
];

export const VN_TRAFFIC_CLASS_MAP: Record<string, VnTrafficSignMeta> = Object.fromEntries(
  VN_TRAFFIC_CLASSES.map((item) => [item.classCode, item])
);
