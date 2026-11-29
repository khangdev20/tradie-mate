# ADR-0008: Văn bản pháp lý — Terms & Conditions, Privacy Policy, Community Standards

## Metadata
- **Ngày tạo:** 2026-11-29
- **Trạng thái:** `STATUS: APPROVED`
- **Phạm vi ảnh hưởng:** `tradie-mate-web`, `tradie-mate-api`, `tradie-mate-app`
- **Spec liên quan:** `docs/TradieMate — Feature Guide and Product Specification.md`

---

## 1. Context & Vấn đề cần giải quyết

Code đã có hạ tầng cho legal consent nhưng **chưa có nội dung văn bản**:
- `tradie-mate-api/src/domain/legal.ts` định nghĩa `CURRENT_LEGAL_VERSIONS` cho 3 tài liệu: `terms`, `privacy`, `disclaimer` (version hiện tại `2026-06-02`).
- Migration `drizzle/0004_legal_consent.sql` lưu `terms_accepted_at/version`, `privacy_accepted_at/version`, `disclaimer_accepted_at/version` trên bảng `tradies`.
- `legal.ts` ghi chú **phải khớp** với `tradie-mate-web/src/legal/constants.ts` — nhưng file này **chưa tồn tại** (lệch hợp đồng giữa API và web).
- Chưa có route legal nào trên web (`/legal/*`), chưa có nội dung Terms / Privacy / Community Standards.

Người dùng yêu cầu soạn **3 văn bản**: Terms & Conditions, Privacy Policy, Community Standards.

**Sự thật sản phẩm cần phản ánh chính xác (từ spec):**
- Phần mềm cho thợ (tradie) độc lập ở Úc: quản lý job, hoá đơn, thanh toán. **Chỉ là phần mềm** — không bảo lãnh, không thẩm định, không giới thiệu thợ.
- **TradieMate không giữ tiền.** Khách trả thẳng cho thợ qua Stripe (Stripe Connect). Không lấy % payment; doanh thu chỉ từ subscription (Free / Solo $19 founding → $29 / Team sắp ra).
- Hạ tầng: Better Auth (đăng nhập), Managed Postgres (Neon/Railway), **Cloudflare R2** (file), **AWS Textract** (OCR đọc docket/receipt), **Stripe** (tiền), **Firebase FCM** (push), **Twilio** (SMS), **Google Maps** (điều hướng + live tracking), **Xero** (đồng bộ kế toán).
- Dữ liệu cá nhân thu thập: tên, số mobile, email, ABN, giấy phép/bảo hiểm/White Card/police check (ảnh/PDF), ảnh job, chữ ký, **live location khi đang tracking**, dữ liệu khách hàng do thợ nhập.
- Pháp lý Úc: Privacy Act 1988 + Australian Privacy Principles (APP), Spam Act 2003 (SMS có opt-out STOP), GST 10%, hoá đơn thuế theo chuẩn ATO.
- Live location: chỉ hiện cho khách của job đó, chỉ khi tracking bật, **xoá 30 ngày** sau khi job đóng.
- Khách đã xoá được **ẩn danh hoá, không xoá cứng** nếu còn hoá đơn tham chiếu.
- Card/bank do **Stripe** giữ — TradieMate không lưu số thẻ / số tài khoản.
- Tax report có notice sẵn: "estimate, not tax advice".

---

## 2. Phương án đề xuất & Trade-offs

### Phương án A (Đề xuất): Markdown nguồn trong `docs/legal/` + hằng số version dùng chung + render web sau khi duyệt

- **Mô tả kỹ thuật:**
  1. **Nội dung nguồn** là 3 file Markdown trong `docs/legal/`:
     - `terms-and-conditions.md`
     - `privacy-policy.md`
     - `community-standards.md`
     Đây là "source of truth" để luật sư review (spec yêu cầu lawyer review trước launch).
  2. **Đồng bộ version:** tạo `tradie-mate-web/src/legal/constants.ts` export `LEGAL_VERSIONS` **khớp đúng** `CURRENT_LEGAL_VERSIONS` trong `legal.ts`. Thêm key `community` nếu chọn ràng buộc consent Community Standards (xem Quyết định chốt #2).
  3. **Version string:** đề xuất **cập nhật** từ `2026-06-02` → `2026-11-29` cho cả `legal.ts` và `constants.ts` để khớp ngày phát hành nội dung mới (hoặc giữ nguyên — xem Quyết định chốt #1).
  4. **Render web (giai đoạn triển khai sau khi duyệt):** route `tradie-mate-web/src/app/legal/[doc]/page.tsx` đọc Markdown, render bằng DS components hiện có (không `dangerouslySetInnerHTML` — theo lesson đã lưu). 3 trang: `/legal/terms`, `/legal/privacy`, `/legal/community`. Footer landing link tới chúng.
  5. **Nội dung:** tiếng Anh (sản phẩm cho tradie Úc, đối tượng đọc là người Úc + luật sư Úc). Mỗi văn bản có header: version, ngày hiệu lực, dòng "Draft — pending Australian legal review".

- **Ưu điểm:**
  - Nội dung tách khỏi code → luật sư review Markdown dễ, Git diff rõ.
  - Vá được lỗi lệch hợp đồng `legal.ts` ↔ `constants.ts` (hiện web thiếu file).
  - 100% khớp sự thật sản phẩm (không giữ tiền, chỉ phần mềm, APP compliance).
  - Web render bằng real React, theo lesson & Design System.

- **Nhược điểm / Trade-offs:**
  - Chưa phải văn bản luật sư cuối cùng — là draft chất lượng cao để review (spec yêu cầu lawyer review; không agent nào thay luật sư được).
  - Nếu ràng buộc consent Community Standards cần thêm cột DB + migration (xem #2).

- **Rủi ro & Cách giảm thiểu:**
  - *Rủi ro:* nội dung bị hiểu là tư vấn pháp lý. *Giảm thiểu:* mỗi file ghi rõ "draft, pending legal review", không thay thế tư vấn luật sư.
  - *Rủi ro:* sai lệch với hành vi thật (ví dụ claim "data in Australia" khi region chưa confirm). *Giảm thiểu:* dùng từ ngữ thận trọng khớp spec ("we aim to store… region to be confirmed"), không hứa điều chưa chắc.

### Phương án B (Thay thế đã cân nhắc): Chỉ viết nội dung trong CMS/DB, không file Markdown
- **Lý do không chọn:** khó cho luật sư review, không versioned bằng Git, lệch với mô hình version-hằng-số đang có trong code.

---

## 3. Pre-Decision Human Accessibility & UX Audit

Phần soạn nội dung (giai đoạn này) thuần văn bản. Phần **render web** (triển khai sau duyệt) có giao diện nên audit ở đây:

### 3.1. Semantics & Screen Reader
- Trang legal dùng `<main>` chứa `<article>`; tiêu đề tài liệu là `<h1>` duy nhất, mục lớn `<h2>`, mục con `<h3>` — **phân cấp tuần tự, không nhảy cấp**.
- Mỗi điều khoản là một `<section>` có heading; danh sách dùng `<ul>/<ol>`.
- Link trong văn bản có text mô tả rõ (không "click here"); link ngoài (ATO, Stripe) có nhãn rõ đích đến.

### 3.2. Keyboard & Navigation
- Toàn bộ là nội dung đọc + link → điều hướng bằng Tab theo thứ tự đọc tự nhiên, `:focus-visible` rõ ràng.
- Không modal/overlay ở trang legal tĩnh. "Mục lục" (nếu có) là anchor links trong trang, focus nhảy đúng tới section.

### 3.3. Visual, Cognitive & Motor
- Dùng token màu Design System v2 đạt WCAG AA (≥ 4.5:1 cho body text).
- Link và anchor target chạm ≥ `44x44px`.
- Ngôn ngữ đơn giản, câu ngắn (đối tượng là tradie, không phải luật sư) — giảm tải nhận thức; vẫn giữ mục định nghĩa.
- Trang tĩnh, không animation → `prefers-reduced-motion` không áp dụng, không có motion gây hại.

---

## 4. Kế hoạch kiểm thử & Xác minh (Verification Plan)
- [ ] `tradie-mate-api`: `npm run type-check`, `npm test` (sau khi sửa version trong `legal.ts` nếu chọn đổi).
- [ ] `tradie-mate-web`: `npm run type-check`, `npm run lint`, `npm run build` (sau khi thêm `constants.ts` + route legal).
- [ ] Kiểm tra `constants.ts` khớp tuyệt đối `CURRENT_LEGAL_VERSIONS`.
- [ ] *(Nếu render web + có Playwright MCP)* `browser_snapshot` trang `/legal/privacy` kiểm tra heading hierarchy & ARIA.

---

## 5. Quyết định cần con người chốt (bắt buộc trước khi code)

1. **Version string:** đổi `2026-06-02` → `2026-11-29` (khớp ngày nội dung mới) hay giữ `2026-06-02`?
2. **Community Standards có ràng buộc consent không?** Hiện DB chỉ có terms/privacy/disclaimer. Chọn: (a) Community Standards là tài liệu **chỉ-đọc** (không thêm DB), hay (b) thêm cột `community_accepted_at/version` + migration mới + key trong constants.
3. **"Disclaimer" hiện có trong code** — gộp nội dung disclaimer (không giữ tiền, chỉ phần mềm, không tư vấn thuế/pháp lý) **vào trong Terms** hay giữ là văn bản thứ 4 riêng? (Bạn yêu cầu 3 văn bản; disclaimer đang là version thứ 3 trong code.)
4. **Ngôn ngữ:** tiếng Anh (đề xuất, vì đối tượng + luật sư Úc) hay song ngữ Anh/Việt?

---

## 6. Kết luận duyệt từ con người (Human Sign-off)
- **Quyết định:** `APPROVED`
- **Người duyệt:** Khang Vo
- **Ngày duyệt:** 2026-11-29
- **Ghi chú / Điều kiện kèm theo:** Dùng mặc định — (1) version `2026-11-29`; (2) Community Standards **chỉ-đọc** (không thêm cột DB); (3) gộp disclaimer vào Terms (giữ `disclaimer` version trong code trỏ cùng ngày để không vỡ hợp đồng); (4) nội dung tiếng Anh. Đây là draft chờ luật sư Úc review trước launch.
