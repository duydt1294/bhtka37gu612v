# GTest - Mô phỏng Web App Quản Lý Khách Hàng (MongoDB + Vercel)

Ứng dụng web mô phỏng giao diện tạo & quản lý hồ sơ Khách / Chủ với bảng tỉ lệ `Cò` / `Trúng` theo 3 miền (`M.NAM`, `M.BẮC`, `M.TRUNG`), lưu trữ dữ liệu trên **MongoDB Atlas** (database `th1n342hgvtb3`, collection `th1n342hgvtb3`) thông qua Vercel Serverless Functions.

## Cấu trúc thư mục
- `index.html`, `css/styles.css`, `js/*`: Giao diện ứng dụng di động & logic frontend gọi `/api/customers`.
- `api/customers.js`, `api/health.js`: Vercel Serverless Functions kết nối MongoDB Atlas.
- `lib/mongodb.js`, `lib/customerRepo.js`: Quản lý connection pool MongoDB và thao tác CRUD / xóa theo ngày, tuần, tháng.
- `server.js`: Server Node.js để chạy thử cục bộ kèm API (`/api/customers`, `/api/health`).
- `.env.example`: Mẫu biến môi trường (`MONGODB_URI`, `MONGODB_DB`, `MONGODB_COLLECTION`).
- `vercel.json`, `.vercelignore`: Cấu hình deploy lên Vercel.
- `tests/*.test.js`: Bộ kiểm thử đơn vị (Node.js).

## Chạy cục bộ (Local)
1. Cài dependencies:
   ```powershell
   npm install
   ```
2. Tạo file `.env` từ `.env.example` và thay `<db_password>` bằng mật khẩu thật của MongoDB user `duydemo1294`:
   ```env
   MONGODB_URI=mongodb+srv://duydemo1294:MAT_KHAU_CUA_BAN@duydt19.ayap1vy.mongodb.net/th1n342hgvtb3?retryWrites=true&w=majority&appName=duydt19
   MONGODB_DB=th1n342hgvtb3
   MONGODB_COLLECTION=th1n342hgvtb3
   PORT=3000
   ```
3. Chạy server:
   ```powershell
   npm start
   ```
   Sau đó mở `http://localhost:3000`.
4. Chạy kiểm thử:
   ```powershell
   npm test
   ```

## Deploy lên Vercel
1. Trên **MongoDB Atlas → Network Access**, đảm bảo cho phép IP truy cập từ Vercel (thường thêm `0.0.0.0/0` vì IP của Vercel Serverless thay đổi động).
2. Import dự án lên Vercel (hoặc chạy `npx vercel --prod`).
3. Vào **Vercel Dashboard → Project Settings → Environment Variables**, thêm 3 biến:
   - `MONGODB_URI`: `mongodb+srv://duydemo1294:MAT_KHAU_CUA_BAN@duydt19.ayap1vy.mongodb.net/th1n342hgvtb3?retryWrites=true&w=majority&appName=duydt19`
   - `MONGODB_DB`: `th1n342hgvtb3`
   - `MONGODB_COLLECTION`: `th1n342hgvtb3`
4. Redeploy lại để biến môi trường có hiệu lực.
