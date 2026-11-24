export interface MovingCatalogItem {
  id: string;
  name: string;
  volumeM3: number;
  category: 'furniture' | 'appliances' | 'storage' | 'bedding' | 'general';
  description?: string;
}

export interface ServicePackage {
  id: string;
  name: string;
  tagline: string;
  minVolumeM3: number;
  maxVolumeM3: number;
  recommendedVehicle: string;
  description: string;
  defaultBaseVolume: number;
}

export const STUDENT_MOVING_CATALOG: MovingCatalogItem[] = [
  {
    id: 'desk',
    name: 'Bàn học / Bàn làm việc',
    volumeM3: 0.4,
    category: 'furniture',
    description: 'Bàn chân sắt, bàn gỗ sinh viên',
  },
  {
    id: 'mini-fridge',
    name: 'Tủ lạnh mini (50L - 90L)',
    volumeM3: 0.3,
    category: 'appliances',
    description: 'Tủ lạnh mini sinh viên',
  },
  {
    id: 'medium-fridge',
    name: 'Tủ lạnh vừa (120L - 180L)',
    volumeM3: 0.8,
    category: 'appliances',
    description: 'Tủ lạnh 2 cánh cỡ nhỏ',
  },
  {
    id: 'box-standard',
    name: 'Thùng carton đồ dùng (tiêu chuẩn)',
    volumeM3: 0.1,
    category: 'storage',
    description: 'Thùng đóng sách vở, quần áo (60x40x40 cm)',
  },
  {
    id: 'fan',
    name: 'Quạt cây / Đồ gia dụng rời',
    volumeM3: 0.1,
    category: 'appliances',
    description: 'Quạt đứng, máy lọc nước mini, ấm đun',
  },
  {
    id: 'single-mattress',
    name: 'Nệm đơn gập / Đệm cuộn',
    volumeM3: 0.3,
    category: 'bedding',
    description: 'Nệm bông ép 1m2 - 1m4 gập 3',
  },
  {
    id: 'bookshelf-wardrobe',
    name: 'Giá sách / Tủ vải / Tủ nhựa mini',
    volumeM3: 0.3,
    category: 'furniture',
    description: 'Tủ vải khung sắt hoặc giá để đồ sinh viên',
  },
];

export const SERVICE_PACKAGES: ServicePackage[] = [
  {
    id: 'student-mini',
    name: 'Student Mini (KTX / Đồ ít)',
    tagline: 'Tiết kiệm tối đa cho phòng KTX hoặc ít đồ đạc rời',
    minVolumeM3: 1.0,
    maxVolumeM3: 2.5,
    recommendedVehicle: 'Xe ba gác / Bán tải nhỏ',
    description: 'Phù hợp 1 người, 3-5 thùng đồ, quạt cây, đệm gấp.',
    defaultBaseVolume: 1.8,
  },
  {
    id: 'standard-room',
    name: 'Standard Room (Phòng trọ đơn)',
    tagline: 'Phổ biến nhất - Phù hợp phòng trọ đơn 15-20m²',
    minVolumeM3: 2.5,
    maxVolumeM3: 6.0,
    recommendedVehicle: 'Xe tải Van 500kg',
    description: 'Đầy đủ bàn học, tủ lạnh mini, tủ vải, đệm và 6-10 thùng đồ.',
    defaultBaseVolume: 3.5,
  },
  {
    id: 'shared-apartment',
    name: 'Shared Apartment (Phòng ghép 2-3 người)',
    tagline: 'Không gian chuyển rộng rãi cho nhóm sinh viên',
    minVolumeM3: 6.0,
    maxVolumeM3: 15.0,
    recommendedVehicle: 'Xe tải thùng 1.25 tấn',
    description: 'Nhiều đồ điện lạnh, 2-3 bộ bàn ghế, nhiều thùng hàng cồng kềnh.',
    defaultBaseVolume: 7.5,
  },
];
