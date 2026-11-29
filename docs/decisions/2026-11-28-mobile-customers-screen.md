# ADR-0004: Màn Customers (danh bạ khách) cho mobile app

## Metadata
- **Ngày tạo:** 2026-11-28
- **Trạng thái:** `STATUS: APPROVED` <!-- Giá trị hợp lệ: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Phạm vi ảnh hưởng:** `tradie-mate-app`, `tradie-mate-api`
- **Spec liên quan:** `docs/TradieMate — Feature Guide and Product Specification.md` (Group G: Customers)

---

## 1. Context & Vấn đề cần giải quyết

Spec Group G yêu cầu màn **Customers**: danh sách khách với địa chỉ, liên hệ, lịch sử job và tổng đã trả; tìm theo tên/sđt/suburb; sửa và ghi chú per khách. Hiện app **chưa có** màn này và **chưa có tab Customers** trong điều hướng (`AppNavigator.tsx` chỉ có Dashboard, Jobs, Calendar, Invoices, Notifications, Profile).

Trạng thái hiện có:
- **DB:** bảng `customers` đã đủ field (`tradie-mate-api/src/db/schema/customers.ts`): `name, phone, email, address, suburb, state, postcode, notes, totalJobs, totalSpentCents, lastJobAt, source`, có index theo `tradieId` và `phone`.
- **API:** CHƯA có route `/customers` riêng. Customer hiện chỉ được dùng lồng trong `routes/jobs` và `routes/tradies`.
- **Mockup:** `design/Customers.dc.html` đã có — header đếm ("38 customers · 12 on the app"), ô tìm, 3 tab lọc (All / On the app / Not invited), mỗi dòng: avatar chữ cái, tên, "suburb · N jobs", trạng thái (On the app / Not invited + nút Invite).
- **Design system:** các component cần đều có sẵn trong `tradie-mate-app/src/components/ds/`.

Ràng buộc: tuân thủ Design System v2, kiến trúc API Fastify/Drizzle, mobile React Native CLI, và quy tắc tenancy "mỗi query lọc theo tradie đăng nhập".

---

## 2. Phương án đề xuất & Trade-offs

### Phương án A (Đề xuất): CustomersScreen đọc trực tiếp từ API `/customers` mới (online-first, cache nhẹ)

- **Mô tả kỹ thuật:**
  - **API mới** (`tradie-mate-api/src/routes/customers/index.ts`, mount `/customers` + alias `/api/v1/customers`):
    - `GET /customers?search=&filter=all|on_app|not_invited` → trả list, lọc theo `request.tradie.id`.
    - `GET /customers/:id` → chi tiết + lịch sử job.
    - `PATCH /customers/:id` → sửa liên hệ/ghi chú.
    - Mọi query filter `eq(customers.tradieId, request.tradie.id)` (tenancy bắt buộc).
  - **Màn RN** (`tradie-mate-app/src/screens/customers/`):
    - `CustomersScreen.tsx`: `Screen` + `NavHeader`, `TextField` (ô tìm), `SegmentedControl` (3 tab lọc), danh sách `ListRow` + `Avatar`, `Pill`/`Button` cho trạng thái/Invite, `EmptyState` khi rỗng, `Fab` thêm khách.
    - `CustomerDetailScreen.tsx`: chi tiết + sửa + ghi chú + lịch sử job.
    - Đăng ký trong một `CustomersNavigator` và thêm **tab Customers** vào `AppNavigator.tsx`.
  - Dữ liệu: dùng TanStack Query (đã có trong app), cache in-memory; chưa cần WatermelonDB cho khách ở bản đầu (spec nói Customers nên offline — xem Phương án B).
- **Ưu điểm:** Nhanh ra màn, tái dùng gần như toàn bộ component; API gọn, đúng tenancy.
- **Nhược điểm / Trade-offs:** Chưa offline đầy đủ như spec Group G mong (khách xem offline). Bản đầu chỉ cache read; thêm offline sau.
- **Rủi ro & Cách giảm thiểu:** Tab nav thêm vào làm thanh tab 7 mục có thể chật → kiểm trên màn nhỏ, cân nhắc gộp vào "More" nếu quá tải; đây là điểm cần duyệt.

### Phương án B (Thay thế đã cân nhắc): Offline-first ngay, lưu customers vào WatermelonDB

- **Lý do không chọn (bản đầu):** Spec có nói Customers làm việc offline, nhưng dựng store offline + sync cho customers là một khối lớn riêng. Đề xuất tách thành ADR offline-customers sau, để bản UI đầu ra nhanh và kiểm được.

---

## 3. Pre-Decision Human Accessibility & UX Audit

Màn có giao diện + tương tác → audit đầy đủ.

### 3.1. Semantics & Screen Reader
- `CustomersScreen` dùng `NavHeader` làm tiêu đề (`accessibilityRole="header"`), danh sách là `FlatList` với mỗi `ListRow` có `accessibilityRole="button"` + `accessibilityLabel` ghép "tên, suburb, N jobs, trạng thái".
- Nút Invite: `accessibilityLabel="Invite <tên>"`, `accessibilityHint` nói sẽ mở share sheet.
- Ô tìm: `accessibilityLabel="Search customers by name, phone or suburb"`; kết quả cập nhật thông báo qua `accessibilityLiveRegion="polite"` (Android) / announceForAccessibility (iOS).
- `SegmentedControl` lọc: `accessibilityRole="tablist"`, mỗi tab `accessibilityState={{ selected }}`.

### 3.2. Keyboard & Navigation
- (Mobile) Thứ tự focus: tiêu đề → ô tìm → tab lọc → danh sách → Fab. Fab không chắn item cuối (padding-bottom danh sách).
- Đóng bàn phím khi cuộn danh sách; nút back trả focus đúng.

### 3.3. Visual, Cognitive & Motor
- Màu/chữ theo token Design System v2 (`#1A1A1A` trên `#FAFAF8` trong mockup đạt tương phản AA — kiểm lại bằng token thật).
- Vùng chạm: mỗi `ListRow`, nút Invite, tab lọc, Fab tối thiểu `44x44px` (mockup đã đặt `min-height:44px` cho tab và nút Invite) — ưu tiên `48x48` cho thao tác hiện trường.
- Trạng thái "On the app / Not invited" không chỉ bằng màu: luôn có nhãn chữ + (nếu dùng) icon.
- Tôn trọng `prefers-reduced-motion` / Reduce Motion: không animation vào/ra danh sách nếu người dùng tắt.

---

## 4. Kế hoạch kiểm thử & Xác minh (Verification Plan)
- [ ] `tradie-mate-api`: `npm run type-check`, `npm test` (thêm test cho route `/customers`, nhất là lọc tenancy).
- [ ] `tradie-mate-app`: `npm run type-check`, `npm run lint` (0 error), `npm test -- --runInBand`.
- [ ] Kiểm thủ công: tìm, 3 tab lọc, mở chi tiết, sửa ghi chú, nút Invite, trạng thái rỗng.
- [ ] Kiểm touch target + VoiceOver/TalkBack đọc đúng nhãn mỗi dòng.

---

## 5. Kết luận duyệt từ con người (Human Sign-off)
- **Quyết định:** `APPROVED — Phương án A (online-first)`
- **Người duyệt:** `Khang Vo`
- **Ngày duyệt:** `2026-11-28`
- **Ghi chú / Điều kiện kèm theo:** (1) Online-first: API `/customers` + cache TanStack Query; offline-customers để ADR sau. (2) KHÔNG thêm tab thứ 7 — Customers vào từ ProfileNavigator (đúng mạch "reached from Profile"), tránh thanh tab chật. Offline store cho khách tách ra bản sau.
