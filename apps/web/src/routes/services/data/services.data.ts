// Static mock and presentation data for Service Description Route (/services) v0.2
// Pure data layer separated from JSX presentation

export interface ServiceIndexItem {
  id: string;
  num: string;
  label: string;
}

export const serviceIndexItems: ServiceIndexItem[] = [
  { id: 'overview', num: '01', label: 'TỔNG QUAN' },
  { id: 'scope', num: '02', label: 'PHẠM VI' },
  { id: 'workflow', num: '03', label: 'QUY TRÌNH' },
  { id: 'included', num: '04', label: 'BAO GỒM' },
  { id: 'preparation', num: '05', label: 'CHUẨN BỊ' },
  { id: 'special-cases', num: '06', label: 'ĐẶC BIỆT' },
  { id: 'assurance', num: '07', label: 'GHI NHẬN' },
  { id: 'faq', num: '08', label: 'HỎI ĐÁP' },
];

export interface CapabilityItem {
  num: string;
  title: string;
  description: string;
}

export const serviceCapabilities: CapabilityItem[] = [
  {
    num: '01',
    title: 'Tiếp nhận & khảo sát lịch trình',
    description: 'Xác thực địa chỉ hai đầu ngõ hẻm, định lượng khối lượng đồ và thống nhất khung giờ di chuyển tránh kẹt xe.',
  },
  {
    num: '02',
    title: 'Kiểm kê & ghi nhận hiện trường',
    description: 'Kiểm đếm từng kiện đồ, lập danh mục đối chiếu và chụp ảnh hiện trạng các vết trầy xước có sẵn trước khi di chuyển.',
  },
  {
    num: '03',
    title: 'Vận chuyển chuyên chở ngõ hẹp',
    description: 'Bố trí xe bán tải hoặc xe tải nhỏ cơ động, hỗ trợ mang vác hai đầu từ phòng cũ sang tận phòng mới.',
  },
  {
    num: '04',
    title: 'Bàn giao đối chiếu & ký nhận số',
    description: 'Rà soát 100% số lượng kiện đồ tại điểm đến, đảm bảo đủ số lượng trước khi sinh viên ký nghiệm thu hoàn tất.',
  },
];

export interface HandleCategory {
  id: string;
  index: string;
  title: string;
  subtitle: string;
  items: string[];
}

export const handleCategories: HandleCategory[] = [
  {
    id: 'personal',
    index: '01',
    title: 'ĐỒ DÙNG CÁ NHÂN & HỌC TẬP',
    subtitle: 'Các vật dụng sinh hoạt hàng ngày, tài liệu học tập và thiết bị cá nhân',
    items: [
      'Vali quần áo, ba lô, túi xách du lịch',
      'Thùng carton sách vở, giáo trình, tài liệu ôn thi',
      'Bộ máy tính để bàn (thùng PC, màn hình học tập)',
      'Đèn bàn học, phụ kiện công nghệ và đồ dùng cá nhân',
    ],
  },
  {
    id: 'appliances',
    index: '02',
    title: 'ĐỒ GIA DỤNG PHÒNG TRỌ',
    subtitle: 'Dụng cụ nấu nướng và thiết bị gia dụng cơ bản trong phòng trọ',
    items: [
      'Nồi cơm điện, ấm đun siêu tốc, bếp từ đơn hoặc bếp hồng ngoại',
      'Quạt cây, quạt hộp, quạt treo tường',
      'Lò vi sóng mini, nồi chiên không dầu nhỏ',
      'Bàn ủi quần áo, máy sấy tóc và đồ dùng bếp gọn nhẹ',
    ],
  },
  {
    id: 'electronics',
    index: '03',
    title: 'THIẾT BỊ ĐIỆN TỬ & TIỆN ÍCH',
    subtitle: 'Thiết bị làm mát, bảo quản và tiện ích phòng trọ sinh viên',
    items: [
      'Tủ lạnh mini sinh viên (dung tích dưới 120L)',
      'Máy lọc không khí nhỏ, máy hút bụi cầm tay',
      'Kệ để giày dép tháo lắp, hộp nhựa lưu trữ đa năng',
      'Thùng nhựa đựng đồ, giỏ đựng quần áo giặt',
    ],
  },
  {
    id: 'furniture',
    index: '04',
    title: 'NỘI THẤT LẮP RÁP SINH VIÊN',
    subtitle: 'Đồ nội thất gọn nhẹ có khả năng tháo rời bu-lông hoặc gấp gọn',
    items: [
      'Bàn học gấp gọn, ghế xoay văn phòng hoặc ghế xếp',
      'Tủ vải khung kim loại, sào treo quần áo tháo rời',
      'Đệm bông ép gấp 3, chăn ga gối đệm cá nhân',
      'Giá sách gỗ công nghiệp loại nhỏ có thể tháo ốc',
    ],
  },
];

export interface WorkflowStepItem {
  num: string;
  title: string;
  desc: string;
  detail: string;
}

export const workflowSteps: WorkflowStepItem[] = [
  {
    num: '01',
    title: 'Đăng ký yêu cầu',
    desc: 'Điền thông tin điểm đón, điểm đến và ước lượng đồ đạc.',
    detail: 'Khách hàng cung cấp vị trí, tầng lầu, thời gian chuyển dự kiến và số lượng kiện hàng sơ bộ.',
  },
  {
    num: '02',
    title: 'Xác nhận & Điều phối',
    desc: 'Nhân viên gọi điện xác thực thông tin và điều phối phương tiện.',
    detail: 'Hệ thống kiểm tra phương tiện phù hợp với địa hình ngõ hẻm và chốt khung giờ đón chính xác.',
  },
  {
    num: '03',
    title: 'Đến điểm đón',
    desc: 'Nhân viên check-in GPS và liên hệ trực tiếp trước khi đến nơi.',
    detail: 'Tài xế định vị vị trí đỗ xe an toàn, thông báo cho sinh viên trước 15-30 phút.',
  },
  {
    num: '04',
    title: 'Kiểm kê & Vận chuyển',
    desc: 'Kiểm đếm danh mục, chụp ảnh vết trầy và bốc xếp an toàn.',
    detail: 'Lập danh mục điện tử hai bên cùng xác nhận, bọc lót chống va đập và chuyển lên thùng xe.',
  },
  {
    num: '05',
    title: 'Bàn giao & Nghiệm thu',
    desc: 'Đối chiếu từng kiện tại phòng mới và ký nhận điện tử.',
    detail: 'Khiêng đồ vào tận phòng, cùng sinh viên đếm đủ số kiện, kiểm tra nguyên vẹn và ký hoàn tất.',
  },
];

export interface IncludedItem {
  title: string;
  desc: string;
}

export const includedItems: IncludedItem[] = [
  {
    title: 'Tiếp nhận & xác thực lịch hẹn chuẩn giờ',
    desc: 'Rà soát thông tin địa chỉ hai đầu, số lượng đồ ước tính và hẹn khung giờ linh hoạt theo lịch học của bạn.',
  },
  {
    title: 'Hỗ trợ bốc xếp hai đầu tiêu chuẩn',
    desc: 'Nhân viên hỗ trợ mang vác đồ từ phòng cũ ra xe và vận chuyển từ xe vào tận phòng trọ mới.',
  },
  {
    title: 'Phương tiện chuyên chở ngõ hẹp linh hoạt',
    desc: 'Bố trí xe bán tải hoặc xe tải nhỏ có khả năng vào sâu các hẻm trọ hoặc cổng ký túc xá đông đúc.',
  },
  {
    title: 'Lập danh mục kiểm kê thực địa',
    desc: 'Kiểm đếm và thống nhất danh sách số lượng kiện hàng trực tiếp với bạn ngay trước khi xếp lên xe.',
  },
  {
    title: 'Chụp ảnh ghi nhận hiện trạng ban đầu',
    desc: 'Ghi chú và lưu ảnh các vết trầy xước, nứt vỡ có sẵn vào hồ sơ điện tử để đối chiếu công bằng hai chiều.',
  },
  {
    title: 'Đối chiếu tận phòng & ký nhận số',
    desc: 'Rà soát 100% đồ đạc tại nơi ở mới, kiểm tra nguyên vẹn trước khi sinh viên ký tên xác nhận hoàn tất.',
  },
];

export interface PrepItem {
  title: string;
  desc: string;
}

export const prepItems: PrepItem[] = [
  {
    title: 'Đóng gói đồ dùng vào thùng hoặc vali',
    desc: 'Sách vở, giáo trình và quần áo nên được cho vào thùng carton hoặc vali, dán băng keo chắc chắn ở đáy thùng.',
  },
  {
    title: 'Tự giữ tài sản quý & giấy tờ tùy thân',
    desc: 'Giấy tờ tùy thân, tiền mặt, trang sức, laptop và đồ điện tử đắt tiền nên tự mang theo bên mình.',
  },
  {
    title: 'Xả đông tủ lạnh & cuộn gọn dây thiết bị',
    desc: 'Rút điện tủ lạnh mini trước 2 - 4 tiếng để xả đá, lau khô khay nước; cuộn gọn dây cắm màn hình và máy tính.',
  },
  {
    title: 'Quan sát điều kiện ngõ ngách & chỗ đỗ',
    desc: 'Kiểm tra đường hẻm xem có vướng chợ cóc họp tạm, rạp sự kiện hoặc công trình đang thi công hay không.',
  },
  {
    title: 'Báo trước ban quản lý hoặc chủ nhà trọ',
    desc: 'Nếu ở ký túc xá hoặc tòa nhà chung cư, xin trước giấy phép hoặc báo bảo vệ về khung giờ chuyển đồ để mở cổng.',
  },
];

export interface SpecialCaseItem {
  label: string;
  detail: string;
}

export const specialCaseItems: SpecialCaseItem[] = [
  {
    label: 'Đồ quá khổ & nệm cao su:',
    detail: 'Tủ quần áo gỗ nguyên khối, nệm cao su nguyên tấm dày cần thông báo trước kích thước để chuẩn bị phương án khiêng vác.',
  },
  {
    label: 'Tầng cao không có thang máy:',
    detail: 'Phòng trọ từ tầng 3 trở lên có cầu thang bộ hẹp hoặc xoắn ốc cần ghi chú rõ để điều phối thêm nhân lực phụ trợ.',
  },
  {
    label: 'Hẻm sâu xe không thể tiếp cận:',
    detail: 'Khoảng cách khiêng bộ từ vị trí đỗ xe vào phòng trọ vượt quá 50m cần thông báo trước để mang theo xe đẩy tay chuyên dụng.',
  },
  {
    label: 'Vật dụng dễ vỡ đặc biệt:',
    detail: 'Mặt bàn kính lớn, gương soi toàn thân cần được bọc lót lớp xốp bong bóng (bubble wrap) chống va đập từ trước.',
  },
];

export interface ServiceFaqItem {
  question: string;
  answer: string;
}

export const serviceFaqItems: ServiceFaqItem[] = [
  {
    question: 'Dịch vụ có nhận chuyển vào ban đêm hoặc sáng sớm không?',
    answer: 'Dịch vụ hỗ trợ các khung giờ linh hoạt theo lịch học của sinh viên, từ 06:00 đến 21:00 hàng ngày. Các chuyến đi ngoài khung giờ này cần được đặt trước ít nhất 1 ngày để điều phối nhân sự phù hợp.',
  },
  {
    question: 'Tôi có được đi cùng xe vận chuyển sang phòng trọ mới không?',
    answer: 'Tùy thuộc vào loại phương tiện được điều phối. Nếu là xe bán tải có cabin 5 chỗ, sinh viên có thể đi cùng (tối đa 1-2 người). Nếu là xe tải nhỏ chỉ có 2 ghế cabin (dành cho tài xế và phụ xe), sinh viên sẽ chủ động di chuyển bằng xe máy cá nhân.',
  },
  {
    question: 'Nếu đồ đạc nhiều hơn dự kiến ban đầu thì xử lý thế nào?',
    answer: 'Khi nhân viên đến kiểm kê thực tế, nếu số lượng đồ phát sinh vượt quá sức chứa một chuyến xe, nhân viên sẽ trao đổi trực tiếp phương án chạy thêm chuyến hoặc ưu tiên chuyển đồ quan trọng trước.',
  },
  {
    question: 'Nhân viên có hỗ trợ tháo lắp giường tủ phức tạp không?',
    answer: 'Dịch vụ hỗ trợ tháo lắp các loại nội thất sinh viên thông dụng như bàn học gấp, giá sách bắt vít đơn giản, tủ vải. Các loại tủ gỗ công nghiệp lớn gắn tường hoặc giường tầng phức tạp cần thông báo trước để mang theo dụng cụ chuyên dụng.',
  },
  {
    question: 'Làm thế nào để đảm bảo không bị thất lạc thùng đồ?',
    answer: 'Trước khi bốc xếp, nhân viên cùng sinh viên đánh số thứ tự lên từng thùng và ghi rõ vào danh mục kiểm kê. Tại điểm đến, nhân viên sẽ kiểm đếm từng số kiện trước khi sinh viên ký nhận số hoàn tất.',
  },
];
