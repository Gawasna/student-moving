/**
 * Reference & illustrative mock pricing data
 * Defined in compliance with specs/designs/SPEC-DESIGN-PRICING-v0.1.md
 * Strictly for customer orientation; does not represent a completed payment contract.
 */

export interface ReferencePriceItem {
  id: string;
  category: string;
  priceRange: string;
  description: string;
  typicalItems: string[];
}

export interface PricingFactorItem {
  id: string;
  num: string;
  title: string;
  description: string;
}

export interface ExampleQuotationItem {
  context: {
    pickup: string;
    dropoff: string;
    distance: string;
    itemsSummary: string;
    condition: string;
  };
  breakdown: Array<{
    item: string;
    amount: string;
  }>;
  totalReference: string;
  label: string;
  note: string;
}

export interface CostConditionItem {
  title: string;
  detail: string;
}

export const referencePrices: ReferencePriceItem[] = [
  {
    id: 'room-small',
    category: 'Chuyển phòng nhỏ',
    priceRange: '150.000đ – 250.000đ',
    description: 'Phù hợp sinh viên ở ghép, chuyển ít đồ đạc cá nhân trong cự ly ngắn.',
    typicalItems: [
      '2 – 3 thùng carton sách vở & tài liệu',
      '1 – 2 vali hoặc túi đồ quần áo',
      'Đồ dùng cá nhân nhỏ gọn (quạt bàn, ấm đun)',
    ],
  },
  {
    id: 'room-standard',
    category: 'Chuyển phòng tiêu chuẩn',
    priceRange: '250.000đ – 400.000đ',
    description: 'Phù hợp sinh viên chuyển toàn bộ đồ phòng trọ đơn, có thiết bị điện lạnh mini.',
    typicalItems: [
      '3 – 5 thùng carton đồ đạc tổng hợp',
      'Vali quần áo & chăn ga gối đệm',
      '01 tủ lạnh mini (dưới 120L) & quạt cây',
      'Bàn ghế học tập gấp gọn',
    ],
  },
  {
    id: 'room-large',
    category: 'Chuyển nhiều đồ',
    priceRange: '400.000đ+',
    description: 'Phù hợp sinh viên ở lâu năm, phòng ở tầng cao thang bộ hoặc nhiều thiết bị cồng kềnh.',
    typicalItems: [
      'Trên 5 thùng carton đồ đạc lớn',
      'Tủ lạnh mini, cây máy tính để bàn (PC), màn hình',
      'Giá sách, tủ vải hoặc sào treo quần áo',
      'Khoảng cách vận chuyển xa hoặc lầu cao',
    ],
  },
];

export const pricingFactors: PricingFactorItem[] = [
  {
    id: 'factor-distance',
    num: '01',
    title: 'Khoảng cách di chuyển',
    description: 'Quãng đường thực tế từ địa chỉ phòng trọ cũ đến nơi ở mới. Đo lường chính xác qua lộ trình xe tải ngõ hẹp.',
  },
  {
    id: 'factor-volume',
    num: '02',
    title: 'Khối lượng & số lượng đồ',
    description: 'Số kiện thùng carton, vali, đồ gia dụng và kích thước các vật dụng cần không gian xếp xe chuyên dụng.',
  },
  {
    id: 'factor-access',
    num: '03',
    title: 'Điều kiện tiếp cận hiện trường',
    description: 'Số tầng lầu thang bộ, có thang máy hay không, vị trí đỗ xe có sát cửa phòng trọ hay phải khiêng bộ hẻm sâu.',
  },
  {
    id: 'factor-special',
    num: '04',
    title: 'Yêu cầu hỗ trợ đặc thù',
    description: 'Các vật dụng cần bọc lót chống sốc riêng, nệm cao su dày hoặc hỗ trợ tháo lắp nội thất cơ bản.',
  },
];

export const exampleQuotation: ExampleQuotationItem = {
  context: {
    pickup: 'KTX Khu A, ĐHQG TP.HCM, P. Linh Trung, Thủ Đức',
    dropoff: 'Phòng trọ đường Võ Văn Ngân, P. Linh Chiểu, Thủ Đức',
    distance: '4.5 km',
    itemsSummary: '01 Tủ lạnh mini + 03 Thùng carton sách + 01 Bàn gấp',
    condition: 'Tầng 2 thang bộ tại điểm đến (điểm đón trệt)',
  },
  breakdown: [
    { item: 'Cước vận chuyển chuyên dụng (4.5 km)', amount: '200.000đ' },
    { item: 'Bốc xếp & chuyển lầu thang bộ (Tầng 2)', amount: '80.000đ' },
    { item: 'Biên bản kiểm kê & ảnh đối chiếu hiện trường', amount: '20.000đ' },
  ],
  totalReference: '300.000đ',
  label: 'Ví dụ minh họa',
  note: 'Báo giá minh họa dựa trên yêu cầu chuyển đồ thực tế. Chi phí chính xác được nhân viên xác thực trước khi thực hiện.',
};

export const costConditions: CostConditionItem[] = [
  {
    title: 'Khối lượng đồ thực tế phát sinh',
    detail: 'Nếu số lượng kiện hàng hoặc thùng đồ thực tế tại hiện trường vượt đáng kể so với thông tin đăng ký ban đầu.',
  },
  {
    title: 'Địa hình thang bộ từ tầng 3 trở lên',
    detail: 'Phòng trọ ở tầng cao không có thang máy, cầu thang xoắn ốc hoặc hẹp cần bố trí thêm nhân sự khiêng vác an toàn.',
  },
  {
    title: 'Khoảng cách khiêng bộ vượt quá 50m',
    detail: 'Hẻm quá nhỏ xe tải không vào tận cửa, nhân viên phải đẩy bộ xe hàng khoảng cách xa từ xe vào phòng trọ.',
  },
  {
    title: 'Vật dụng quá khổ hoặc cần tháo lắp',
    detail: 'Tủ gỗ tự nhiên nguyên khối, nệm cao su nguyên tấm dày cần thông báo trước để mang theo dụng cụ tháo dỡ.',
  },
];

export const pricingNotes: string[] = [
  'Mức giá hiển thị trên website mang tính chất tham khảo, giúp sinh viên dự toán chi phí trước khi đặt lịch.',
  'Chi phí thực tế được nhân viên liên hệ xác thực và thống nhất rõ ràng qua điện thoại trước khi xuất phát.',
  'Cam kết minh bạch hai chiều: Không phát sinh bất kỳ khoản phụ phí ngoài thỏa thuận đã xác nhận.',
  'Hệ thống không thực hiện thu phí trực tuyến trên website; nghiệm thu thanh toán trực tiếp khi nhận đủ đồ.',
];
