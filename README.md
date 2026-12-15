# GTest - Mô phỏng Web App Quản Lý Khách Hàng (Lưu trữ tối đa 30 ngày)

Ứng dụng web mô phỏng giao diện tạo & quản lý hồ sơ Khách / Chủ với đầy đủ bảng tỉ lệ `Cò` / `Trúng` theo 3 miền (`M.NAM`, `M.BẮC`, `M.TRUNG`).

## Cấu trúc thư mục
- `index.html`: Giao diện ứng dụng (màn hình `TẠO KHÁCH HÀNG`, `DANH SÁCH KHÁCH HÀNG`, và ngăn kéo quản lý lưu trữ 30 ngày).
- `css/styles.css`: Thiết kế chuẩn theo mẫu di động (header đỏ đô bo góc, ô nhập nhãn nổi trên viền, radio tích đỏ, tab 3 miền).
- `js/config.js`: Cấu hình các trường tỉ lệ mặc định của `M.NAM`, `M.BẮC`, `M.TRUNG` và hằng số `RETENTION_DAYS = 30`.
- `js/storage.js`: Module lưu trữ `localStorage` kèm cơ chế TTL 30 ngày và tự động dọn dữ liệu quá hạn.
- `js/app.js`: Logic điều khiển giao diện, chuyển tab bảo toàn dữ liệu, tìm kiếm/lọc và kiểm thử dọn dữ liệu.
- `tests/storage.test.js`: Bộ kiểm thử đơn vị (Node.js) kiểm tra schema 3 miền và logic tự động xóa sau 30 ngày.

## Cách chạy
1. **Mở trực tiếp:** Mở file `index.html` bằng trình duyệt bất kỳ (Chrome/Edge/Safari).
2. **Hoặc chạy qua server cục bộ (tùy chọn):**
   ```powershell
   npx --yes serve .
   ```
3. **Chạy kiểm thử logic lưu trữ 30 ngày:**
   ```powershell
   node --test tests/storage.test.js
   ```
