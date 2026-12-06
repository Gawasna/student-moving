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
│   ├── migrations/       # Lịch sử migration Prisma (baseline 0_init)
│   └── seed/             # Script nạp dữ liệu mẫu (safe upsert mặc định)
│
├── infra/homelab/        # Cấu hình Docker Compose & Storage đồng bộ lên HP (ignored in git)
├── scripts/homelab.mjs   # CLI kiểm tra, backup và đồng bộ MSI <-> HP
├── docker-compose.yml    # Fallback local khẩn cấp (KHÔNG dùng trong luồng MSI -> HP chuẩn)
├── .env.example          # Mẫu cấu hình môi trường trỏ tới Homelab HP
├── package.json          # Root orchestration scripts & workspaces config
└── README.md
```

---

## 2. Yêu Cầu Môi Trường (Prerequisites)

- **Node.js**: v20.x hoặc v22.x LTS (khuyến nghị v22)
- **NPM**: v10.x trở lên
- **Tailscale + SSH key (`gawasyu@hp`)**: Dùng kết nối tới Homelab `HP` nơi chạy PostgreSQL (`5432`), Storage HTTP (`5050`) và Adminer (`8088`). *Không chạy Docker DB hay Storage container trên máy dev MSI.*
- **Android Studio** (tùy chọn khi build native Android APK qua Capacitor)

---

## 3. Hướng Dẫn Cài Đặt & Khởi Động

### Bước 1: Chuẩn bị file môi trường
Tạo file `.env` từ file mẫu `.env.example` (trỏ `DATABASE_URL` về `hp:5432` và `STORAGE_ENDPOINT` về `http://hp:5050`):
```bash
cp .env.example .env
```

### Bước 2: Cài đặt toàn bộ dependencies cho monorepo
Tại thư mục gốc của dự án:
```bash
npm install
```

### Bước 3: Kiểm tra & khởi chạy hạ tầng Homelab trên `HP`
Đảm bảo Tailscale đang bật trên máy dev (`MSI`), sau đó kiểm tra trạng thái DB/Storage trên `HP`:
```bash
npm run homelab:check
```
*(Nếu container trên `HP` chưa chạy, bật từ xa bằng `npm run homelab:up`. Không chạy Docker DB trên máy MSI).*

### Bước 4: Khởi tạo Prisma Client, kiểm tra schema & nạp dữ liệu mẫu
```bash
# 1. Sinh Prisma Client
npm run db:generate

# 2. Kiểm tra trạng thái migration trên HP
npm run db:migrate:status

# 3. Nạp dữ liệu mẫu an toàn (safe upsert, không xóa dữ liệu sẵn có)
npm run db:seed
```
*(Để backup DB trước thao tác lớn: `npm run db:backup`)*

### Bước 5: Chạy ứng dụng ở chế độ Development (trên `MSI`)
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
| `npm run dev` | Khởi chạy song song Backend (`:4000`) và Frontend (`:3000`) trên MSI |
| `npm run build` | Build tuần tự: shared -> android -> server -> web |
| `npm run typecheck` | Kiểm tra tính đúng đắn của kiểu dữ liệu (TypeScript) trên toàn bộ workspaces |
| `npm run homelab:check` | Kiểm tra Tailscale, cổng `5432`/`5050`/`8088`, Storage `/health`, containers trên `HP` và schema drift |
| `npm run homelab:up` | Khởi chạy stack PostgreSQL + Storage + Adminer trên `HP` qua SSH |
| `npm run homelab:down` | Dừng stack homelab trên `HP` qua SSH |
| `npm run homelab:pull` | Kéo ngược cấu hình non-secret từ `HP` về `infra/homelab/*` (hỗ trợ `--dry-run`) |
| `npm run homelab:sync` | Đồng bộ `infra/homelab/*` lên `HP` và áp dụng `docker compose up -d` (hỗ trợ `--dry-run`) |
| `npm run homelab:logs` | Xem logs container trên `HP` (`--service=storage\|postgres\|adminer`) |
| `npm run homelab:storage-smoke` | Kiểm thử `PUT -> GET -> DELETE` lên Storage `http://hp:5050` |
| `npm run db:generate` | Tạo mới Prisma Client tương thích schema |
| `npm run db:migrate:status` | Kiểm tra trạng thái Prisma migrations trên `HP` |
| `npm run db:migrate:deploy` | Áp dụng các migration pending lên `HP` |
| `npm run db:migrate:dev` | Tạo migration mới trong quá trình phát triển schema |
| `npm run db:push` | Đồng bộ schema trực tiếp vào PostgreSQL (khi prototype nhanh) |
| `npm run db:seed` | Nạp dữ liệu mẫu theo chế độ an toàn (`upsert`, không wipe DB) |
| `npm run db:seed:reset` | Xóa toàn bộ dữ liệu và seed lại từ đầu (chỉ dùng khi muốn reset sạch) |
| `npm run db:backup` | Dump PostgreSQL từ `HP` về thư mục local `backups/` |
| `npm run db:studio` | Mở giao diện Prisma Studio trực quan (`:5555`) |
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
