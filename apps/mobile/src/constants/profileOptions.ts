export const CARE_GOALS = [
  'Giãn cơ sau tập',
  'Đau cổ vai gáy',
  'Đau thắt lưng',
  'Phục hồi chấn thương',
  'Nắn chỉnh xương khớp',
];

export const POPULAR_DISTRICTS = [
  'Quận Hải Châu, Đà Nẵng',
  'Quận Thanh Khê, Đà Nẵng',
  'Quận Sơn Trà, Đà Nẵng',
  'Quận Ngũ Hành Sơn, Đà Nẵng',
  'Quận Liên Chiểu, Đà Nẵng',
  'Quận Cẩm Lệ, Đà Nẵng',
  'Huyện Hòa Vang, Đà Nẵng',
  'Quận 1, TP.HCM',
  'Quận 3, TP.HCM',
  'Quận 7, TP.HCM',
  'Quận Bình Thạnh, TP.HCM',
  'Quận Phú Nhuận, TP.HCM',
  'Quận Tân Bình, TP.HCM',
  'TP. Thủ Đức, TP.HCM',
  'Quận Hoàn Kiếm, Hà Nội',
  'Quận Ba Đình, Hà Nội',
  'Quận Đống Đa, Hà Nội',
  'Quận Cầu Giấy, Hà Nội',
  'Quận Hai Bà Trưng, Hà Nội',
  'Quận Thanh Xuân, Hà Nội',
  'Quận Tây Hồ, Hà Nội',
  'TP. Thuận An, Bình Dương',
  'TP. Thủ Dầu Một, Bình Dương',
  'TP. Biên Hòa, Đồng Nai',
  'Quận Ninh Kiều, Cần Thơ',
  'TP. Nha Trang, Khánh Hòa',
  'Quận Ngô Quyền, Hải Phòng',
];

export function normalizeViText(value: string): string {
  return value
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export const VN_PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)\d{8}$/;

