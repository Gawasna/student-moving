# Student Moving Service — Hệ Thống Quản Lý Dịch Vụ Chuyển Trọ Sinh Viên

> **Đồ án môn học:** Lập trình thiết bị di động đa nền tảng (LTDD)  
> **Quy mô:** 2 sinh viên / 2 tín chỉ  
> **Trọng tâm kiến trúc:** Cross-platform (Web + Capacitor Android) & Offline-first Field Execution

---

## 1. Cấu Trúc Monorepo

Dự án được tổ chức theo mô hình Monorepo với npm workspaces:

```text
.
├── apps/
│   ├── web/              # Customer Web + Staff Mobile UI (React + Vite + TypeScript + PWA + Dexie IndexedDB)
│   └── android/          # Capacitor Native Bridge (CameraPort, LocationPort, FileStoragePort)
│
├── server/               # Node.js + Express + TypeScript Backend API
│
├── packages/
│   └── shared/           # Enums, Data Models, API Contracts, Offline Sync Queue types
│
├── prisma/
│   ├── schema.prisma     # PostgreSQL Data Model (ERD chuẩn từ DATABASE.md)
│   └── seed/             # Script nạp dữ liệu mẫu phát triển & demo
│
├── docker-compose.yml    # Khởi chạy PostgreSQL 16 Alpine
├── .env.example          # Mẫu cấu hình môi trường
├── package.json          # Root orchestration scripts & workspaces config
└── README.md
```

---

## 2. Yêu Cầu Môi Trường (Prerequisites)

- **Node.js**: v20.x hoặc v22.x LTS (khuyến nghị v22)
- **NPM**: v10.x trở lên
- **Docker Desktop** (trên Windows): Dùng để chạy PostgreSQL
- **Android Studio** (tùy chọn khi build native Android APK qua Capacitor)

---

## 3. Hướng Dẫn Cài Đặt & Khởi Động

### Bước 1: Chuẩn bị file môi trường
Tạo file `.env` từ file mẫu `.env.example`:
```bash
cp .env.example .env
```

### Bước 2: Cài đặt toàn bộ dependencies cho monorepo
Tại thư mục gốc của dự án:
```bash
npm install
```

### Bước 3: Khởi chạy cơ sở dữ liệu PostgreSQL
Mở Docker Desktop, sau đó chạy lệnh:
```bash
npm run docker:up
```
*(Để dừng container: `npm run docker:down`)*

### Bước 4: Khởi tạo schema và nạp dữ liệu mẫu vào PostgreSQL
```bash
# 1. Sinh Prisma Client
npm run db:generate

# 2. Đẩy cấu trúc bảng vào PostgreSQL
npm run db:push

# 3. Nạp dữ liệu khởi tạo (Seed data)
npm run db:seed
```

### Bước 5: Chạy ứng dụng ở chế độ Development
Chạy đồng thời cả Backend API Server và Frontend Web App:
```bash
npm run dev
```

Hoặc chạy độc lập từng service:
- **Backend API Server:** `npm run dev:server` (Truy cập: `http://localhost:4000`, Health check: `http://localhost:4000/health`)
- **Frontend Web / PWA:** `npm run dev:web` (Truy cập: `http://localhost:3000`)

---

## 4. Danh Sách Lệnh Thao Tác (Scripts)

| Lệnh | Ý nghĩa |
|---|---|
| `npm run dev` | Khởi chạy song song Backend (`:4000`) và Frontend (`:3000`) |
| `npm run build` | Build tuần tự: shared -> server -> web |
| `npm run typecheck` | Kiểm tra tính đúng đắn của kiểu dữ liệu (TypeScript) trên toàn bộ workspaces |
| `npm run db:generate` | Tạo mới Prisma Client tương thích schema |
| `npm run db:push` | Đồng bộ schema trực tiếp vào PostgreSQL |
| `npm run db:migrate` | Chạy migration Prisma chuẩn |
| `npm run db:seed` | Nạp dữ liệu mẫu khách hàng, nhân viên, jobs, vật dụng |
| `npm run db:studio` | Mở giao diện Prisma Studio trực quan (`:5555`) |
| `npm run docker:up` | Bật container PostgreSQL qua Docker Compose |
| `npm run docker:down` | Tắt container PostgreSQL |
| `npm run cap:sync` | Đồng bộ bản build web sang thư mục native Android |
| `npm run cap:open` | Mở project Android trong Android Studio |

---

## 5. Kiến Trúc Adapter Đa Nền Tảng (Cross-Platform)

Phù hợp theo mục tiêu kiến trúc tại `BOOTSTRAP.md`:
- Hệ thống trừu tượng hóa các phần cứng di động qua các Port:
  - `CameraPort`: Hỗ trợ chụp ảnh hiện trường (dùng `@capacitor/camera` trên native Android và fallback trên Web).
  - `LocationPort`: Ghi nhận tọa độ GPS khi check-in / lưu bằng chứng (dùng `@capacitor/geolocation`).
  - `FileStoragePort`: Quản lý lưu trữ tệp offline (dùng `@capacitor/filesystem`).

---

## 6. Offline-First & Sync State Machine

Ứng dụng nhân viên hiện trường (Field Staff) cho phép:
1. Đọc và chỉnh sửa trạng thái kiểm kê (PICKUP / DELIVERY) ngay cả khi không có mạng.
2. Các thay đổi được lưu tức thời vào Local IndexedDB (thư viện Dexie).
3. Các mutation (Check-in, kiểm kê, chụp ảnh, hoàn tất) được đưa vào hàng đợi `SyncQueue`.
4. Khi phát hiện kết nối mạng trở lại (`online` event), hệ thống tự động đẩy gói đồng bộ lên `POST /api/sync` theo nguyên lý Idempotent.
