# GTest - Mô phỏng Web App Quản Lý Khách Hàng

Ứng dụng web mô phỏng giao diện tạo & quản lý hồ sơ Khách / Chủ với bảng tỉ lệ `Cò` / `Trúng` theo 3 miền (`M.NAM`, `M.BẮC`, `M.TRUNG`).

## Cấu trúc thư mục
- `index.html`: Giao diện ứng dụng (màn hình `TẠO KHÁCH HÀNG`, `DANH SÁCH KHÁCH HÀNG`, và ngăn kéo quản lý dữ liệu).
- `css/styles.css`: Thiết kế chuẩn theo ảnh mẫu di động.
- `js/config.js`: Cấu hình các trường tỉ lệ mặc định của `M.NAM`, `M.BẮC`, `M.TRUNG`.
- `js/storage.js`: Module lưu trữ `localStorage` kèm chức năng xóa chủ động theo khoảng ngày (`Từ ngày` – `Đến ngày`), theo tuần và theo tháng.
- `js/app.js`: Logic điều khiển giao diện, chuyển tab giữ nguyên giá trị, lọc/tìm kiếm và hộp thoại xác nhận trước khi xóa.
- `tests/storage.test.js`: Bộ kiểm thử đơn vị (Node.js) kiểm tra schema 3 miền và logic xóa theo khoảng ngày / tuần / tháng.
- `vercel.json` & `.vercelignore`: Cấu hình triển khai tĩnh (Static Site) trên Vercel.

## Cách chạy cục bộ
1. Mở trực tiếp file `index.html` bằng trình duyệt.
2. Chạy kiểm thử tự động:
   ```powershell
   npm test
   ```

## Deploy lên Vercel
Dự án là static site thuần HTML/CSS/JS (không cần bước build):

### Cách 1: Deploy qua Vercel CLI
```powershell
npx vercel
npx vercel --prod
```

### Cách 2: Deploy qua Git (GitHub / GitLab / Bitbucket)
1. Push thư mục dự án lên repository Git của bạn.
2. Vào [Vercel Dashboard](https://vercel.com/new) → **Import Project** → chọn repository.
3. Giữ nguyên cấu hình (Framework Preset: **Other**, Build Command: để trống, Output Directory: `.`) — `vercel.json` sẽ tự động áp dụng.
4. Bấm **Deploy**.
