# Twilight Whisper — Lời Thì Thầm Hoàng Hôn

Website lưu trữ nhân vật AI và cốt truyện Roleplay với hai chế độ sáng – tối, hiệu ứng khu rừng hoàng hôn, trang quản trị `/admin` bảo mật phía máy chủ, tùy chỉnh hình nền và đồng bộ dữ liệu trực tiếp qua Firebase Firestore.

## Tính năng chính

- **Hai chế độ sáng – tối**:
  - Chế độ sáng: Trắng kem (`#FAF5EB`), vàng mật ong (`#E49B39`), xanh thiên thanh (`#619DC9`).
  - Chế độ tối: Đen xanh (`#10141F`), xanh cyan (`#36B8E8`), tím huyền ảo (`#9B60F5`).
  - Tự động ghi nhớ lựa chọn giao diện của người dùng.
- **Kho nhân vật AI công khai**:
  - Ảnh chân dung tỷ lệ 1:1, tên nhân vật, thể loại, lời giới thiệu ngắn, cốt truyện đầy đủ và nhiều đường dẫn Roleplay.
  - Tìm kiếm, lọc theo thể loại và hiển thị nhân vật ghim lên đầu.
  - Khách truy cập không cần đăng nhập; dữ liệu đồng bộ trực tiếp từ Firestore.
- **Trang quản trị `/admin`**:
  - Đăng nhập bằng tên tài khoản và mật khẩu xác thực phía máy chủ (hỗ trợ hiện/ẩn mật khẩu, giới hạn số lần đăng nhập sai, bảo mật phiên bằng Bearer Token).
  - Thêm, sửa, xóa, ẩn/hiện và ghim nhân vật; tải ảnh 1:1 từ thiết bị hoặc dán đường dẫn ảnh.
  - Tùy chỉnh hình nền riêng cho chế độ sáng và tối (hỗ trợ JPG, PNG, WebP, GIF, MP4/WebM hoặc link URL; xem trước trực tiếp; chỉnh độ sáng, độ mờ, lớp phủ, vị trí, kích thước, tốc độ hiệu ứng, bật/tắt chuyển động và hiệu ứng bướm/nốt nhạc/hạt ánh sáng; khôi phục mặc định).
  - Chỉnh sửa logo, tên website, phụ đề, slogan và lời giới thiệu.
  - Đổi mật khẩu quản trị và đăng xuất.

## Cấu trúc thư mục

```text
.
├── server.ts                    # Express server, xác thực Admin, API & phục vụ media
├── index.html                   # HTML gốc và tải phông chữ
├── package.json                 # Thư viện và các lệnh chạy/build
├── vite.config.ts               # Cấu hình Vite + Tailwind CSS v4
├── tsconfig.json                # Cấu hình TypeScript
├── eslint.config.js             # Cấu hình ESLint cho Firestore Security Rules
├── firebase-applet-config.json  # Cấu hình kết nối Firebase Web SDK
├── firebase-blueprint.json      # Mô tả cấu trúc dữ liệu Firestore
├── firestore.rules              # Quy tắc bảo mật Firestore
├── security_spec.md             # Đặc tả bảo mật dữ liệu
├── .env.example                 # Mẫu biến môi trường (không chứa mật khẩu thật)
└── src/
    ├── main.tsx
    ├── App.tsx                  # Định tuyến SPA (/, /admin) và trạng thái phiên
    ├── index.css                # Giao diện sáng – tối, khung kính mờ và hiệu ứng
    ├── types.ts                 # Kiểu dữ liệu và hàm kiểm tra URL an toàn
    ├── hooks/
    │   ├── useTheme.ts
    │   └── useBackgroundSettings.ts
    ├── lib/
    │   ├── firebase.ts          # Khởi tạo Firebase Firestore phía trình duyệt
    │   └── imageUtils.ts        # Nén ảnh 1:1 và tối ưu ảnh/video hình nền
    └── components/
        ├── TwilightBackdrop.tsx
        ├── BrandEmblem.tsx
        ├── ErrorBoundary.tsx
        ├── PublicArchive.tsx
        ├── CharacterCard.tsx
        ├── CharacterModal.tsx
        ├── AdminPage.tsx
        ├── AdminCharacterForm.tsx
        └── AdminBackgroundPanel.tsx
```

## Hướng dẫn cài đặt và chạy cục bộ

### Yêu cầu môi trường
- Node.js phiên bản **20 trở lên** (khuyến nghị Node.js 22).
- Tài khoản Firebase có cơ sở dữ liệu Cloud Firestore.

### Bước 1: Cài đặt thư viện
```bash
npm install
```

### Bước 2: Cấu hình biến môi trường
Sao chép `.env.example` thành `.env` và điền thông tin tài khoản quản trị ban đầu:

```bash
cp .env.example .env
```

Trong tệp `.env`:
```env
ADMIN_USERNAME="ten_tai_khoan_admin"
ADMIN_PASSWORD="mat_khau_manh_cua_ban"
```

> Lưu ý: Không bao giờ tải tệp `.env` chứa mật khẩu thật lên kho mã nguồn công khai. Nếu chưa thiết lập `ADMIN_USERNAME` và `ADMIN_PASSWORD`, truy cập `/admin` sẽ hiển thị biểu mẫu khởi tạo tài khoản quản trị lần đầu.

### Bước 3: Kiểm tra cấu hình Firebase và triển khai Firestore Rules
- Kiểm tra tệp `firebase-applet-config.json` khớp với dự án Firebase và `firestoreDatabaseId` của bạn.
- Kiểm tra quy tắc bảo mật trước khi triển khai:
```bash
npm run lint:rules
```
- Triển khai `firestore.rules` lên dự án Firebase của bạn thông qua Firebase CLI hoặc Firebase Console.

### Bước 4: Chạy môi trường phát triển (Development)
```bash
npm run dev
```
Ứng dụng sẽ chạy tại `http://localhost:3000`.
- Trang chính: `http://localhost:3000/`
- Trang quản trị: `http://localhost:3000/admin`

## Kiểm thử và triển khai (Production)

### Kiểm tra kiểu TypeScript và bản dựng Production
```bash
npm run lint
npm run build
```

### Chạy máy chủ Production
Thiết lập biến môi trường `NODE_ENV=production` (cùng `PORT=3000`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`), sau đó chạy:
```bash
NODE_ENV=production npm start
```
(Hoặc dùng `NODE_ENV=production npx tsx server.ts` nếu môi trường máy chủ sử dụng Node < 22.6.)

---
© 2026 Twilight Whisper — Between Day and Night.
