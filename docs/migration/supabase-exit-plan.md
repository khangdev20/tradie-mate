# Kế hoạch rời bỏ hoàn toàn Supabase

**Mục tiêu:** Thay Supabase bằng **Better Auth** (đăng nhập) + **Cloudflare R2** (lưu file) + **Managed Postgres** (database). Sau khi xong, project không còn gọi Supabase ở bất kỳ đâu.

Ngày lập: 2026-11-28. Phạm vi: `tradie-mate-api` và `tradie-mate-app`.

---

## 1. Supabase đang làm gì (hiện trạng)

| Vai trò | Nơi dùng | Thay bằng |
|---|---|---|
| Đăng nhập OTP SMS | `api/src/routes/auth/handler.ts`, `app/src/store/auth.store.ts` | Better Auth + Twilio |
| Đăng nhập Google / Apple | `api/.../auth/handler.ts` (`signInWithIdToken`) | Better Auth social |
| Đăng nhập email/mật khẩu | `api/.../auth/handler.ts` | Better Auth email+password |
| Phát & kiểm tra JWT | `api/src/middleware/auth.middleware.ts` (`getUser`) | Better Auth session/JWT |
| Làm mới phiên (refresh) | server + `app/.../auth.store.ts` | Better Auth session |
| Database (Postgres) | `api/src/config/db.ts` qua Drizzle | Managed Postgres (chỉ đổi URL) |
| Lưu file | **đã chuyển sang R2** ở bước trước | — (xong) |

**Điểm mấu chốt:** Database đã là Postgres thuần (Drizzle + `postgres-js`), nên đổi nhà Postgres **không phải sửa code**, chỉ đổi connection string và chuyển dữ liệu. Phần tốn công nhất là **Auth**.

---

## 2. Điểm khó cần xử lý trước

1. **ID người dùng.** Hiện `tradies.auth_user_id` (uuid) và `tradie_auth_methods.provider_id` lưu **Supabase user ID**. Better Auth tạo ID riêng. Phải ánh xạ ID cũ → ID mới khi di dời, nếu không user mất tài khoản.
2. **Mật khẩu email.** Hash mật khẩu nằm trong Supabase Auth, không lấy ra được. Xử lý: ép người dùng email đặt lại mật khẩu một lần sau khi chuyển, hoặc xuất hash nếu Supabase cho phép (thường không).
3. **SMS OTP.** Supabase đang tự gửi SMS. Sau khi bỏ, API tự sinh mã OTP, lưu vào Redis (đã có), gửi qua **Twilio** (đã có env Twilio). App không gọi `supabase.auth` nữa mà gọi API.
4. **Google/Apple token.** Trước Supabase thay ta kiểm tra id_token. Sau này tự kiểm tra bằng thư viện của Better Auth (hoặc `google-auth-library` / verify Apple JWKS).
5. **Dữ liệu file cũ** trên Supabase Storage (nếu có): copy sang R2 trước khi tắt.

---

## 3. Các giai đoạn

### Giai đoạn 0 — Chuẩn bị (không đụng production)
- [ ] Tạo Managed Postgres (Railway/Neon). Lấy `DATABASE_URL` + `DIRECT_DATABASE_URL`.
- [ ] Tạo bucket R2 + API token + public URL. Điền `R2_*` vào `.env`.
- [ ] Tạo Google OAuth client (web + iOS + Android) và Apple Sign in key — lấy trực tiếp, không qua Supabase.
- [ ] Dựng một môi trường staging để thử toàn bộ trước khi đụng người dùng thật.

### Giai đoạn 1 — Chuyển Database sang Managed Postgres
- [ ] `pg_dump` từ Postgres của Supabase (chỉ schema `public` + dữ liệu app, bỏ schema `auth` của Supabase).
- [ ] `pg_restore` vào Managed Postgres mới.
- [ ] Đổi `DATABASE_URL` / `DIRECT_DATABASE_URL` sang DB mới.
- [ ] Chạy `npm run db:migrate` để xác nhận schema khớp. Chạy test.
- [ ] **Không cần sửa code** (`config/db.ts` giữ nguyên).

### Giai đoạn 2 — Thay Auth bằng Better Auth (phần lớn nhất)
Cài: `npm i better-auth` (API), cấu hình adapter Drizzle trỏ cùng Postgres.

- [ ] Thêm bảng Better Auth (user, session, account, verification) qua migration Drizzle.
- [ ] **Email + mật khẩu:** bật plugin email/password.
- [ ] **Google + Apple:** cấu hình social providers bằng client ID/secret riêng.
- [ ] **OTP SMS:** bật plugin phone-number; hàm gửi SMS gọi Twilio (`services/` đã có nền). OTP lưu/giới hạn tần suất qua Redis như hiện tại.
- [ ] Viết lại `api/src/routes/auth/handler.ts`:
  - `sendOtp` / `verifyOtp` → Better Auth phone plugin.
  - `emailRegister` / `emailLogin` / `forgotPassword` → Better Auth email.
  - `oauthCallback` / `sso` → Better Auth social verify.
  - `refresh` / `logout` → Better Auth session.
- [ ] Viết lại `api/src/middleware/auth.middleware.ts`: xác thực session của Better Auth thay cho `supabaseAdmin.auth.getUser`.
- [ ] Giữ nguyên bảng `tradies` / `tradie_auth_methods`; ánh xạ `auth_user_id` sang user ID của Better Auth.

### Giai đoạn 3 — Di dời tài khoản người dùng
- [ ] Script: với mỗi user Supabase cũ, tạo user Better Auth tương ứng; ghi lại ID cũ → ID mới.
- [ ] Cập nhật `tradies.auth_user_id` và `tradie_auth_methods.provider_id` sang ID mới.
- [ ] Người đăng nhập bằng mật khẩu email: gửi email "đặt lại mật khẩu một lần" (vì không lấy được hash cũ).
- [ ] Người dùng OTP/Google/Apple: không cần đặt lại, chỉ cần ID khớp.

### Giai đoạn 4 — Cập nhật App (mobile)
- [ ] Bỏ `@supabase/supabase-js` khỏi app. Xoá `app/src/services/supabase.ts`.
- [ ] `auth.store.ts`: mọi chỗ `supabase.auth.*` đổi sang gọi API của mình:
  - `sendOtp` / `verifyOtp` → `POST /auth/otp/*` (đã có route).
  - `refreshSession` → `POST /auth/refresh`.
  - `logout` → `POST /auth/logout`.
- [ ] Giữ Google/Apple SDK native để lấy id_token, vẫn gửi lên `POST /auth/oauth/callback` như cũ.
- [ ] Xoá `supabaseUrl` / `supabaseAnonKey` khỏi `app/src/constants/config.ts`.

### Giai đoạn 5 — Dọn dẹp
- [ ] Gỡ `@supabase/supabase-js` khỏi `api/package.json` và `app/package.json`.
- [ ] Xoá `api/src/config/supabase.ts`.
- [ ] Xoá biến `SUPABASE_*` khỏi `env.ts`, `.env`, `.env.example`.
- [ ] Sửa các test còn nhắc Supabase (`tests/unit/auth.otp.test.ts`, `integration/integrations-auth.test.ts`, `p0_onboarding_high_priority.test.ts`, `scripts/test-auth-flow.ts`).
- [ ] `grep -ri supabase` toàn repo → phải trống.
- [ ] Cập nhật tài liệu product spec (ghi chú "login dùng Twilio" đã khớp code).

---

## 4. Thứ tự triển khai an toàn

1. R2 (xong) → ít rủi ro nhất.
2. Managed Postgres → chỉ đổi URL, dễ quay lui.
3. Better Auth trên **staging** → thử kỹ cả 4 kiểu đăng nhập.
4. Di dời user trên bản sao DB → kiểm ID khớp.
5. Cắt sang production trong khung giờ ít người dùng. Giữ Supabase bật thêm vài ngày để quay lui nếu cần, rồi mới huỷ.

---

## 5. Rủi ro & cách giảm

| Rủi ro | Giảm thiểu |
|---|---|
| Mất mật khẩu email | Ép đặt lại một lần, báo trước cho user |
| Lệch ID user → mất tài khoản | Script ánh xạ, kiểm trên bản sao trước |
| SMS OTP lỗi | Thử Twilio trên staging; giữ số test dev |
| Cold start nếu chọn Neon | Dùng Railway luôn-bật, hoặc Neon gói Scale |
| File cũ trên Supabase Storage | Copy sang R2 trước khi tắt |

---

## 6. Ước lượng chi phí sau khi rời

- Database: ~$5 (Railway) đến ~$15 (Neon) / tháng, thay cho ~$25 Supabase Pro.
- Auth: **$0** (Better Auth chạy trong API). Bỏ được phí SMS "nâng cao" ~$75/tháng của Supabase.
- SMS: trả theo tin nhắn Twilio (không đổi dù nhà nào).
- R2: rẻ, không tính phí tải xuống (egress) — lợi hơn S3.

**Khoản tiết kiệm lớn nhất là ở Auth, không phải Database.**
