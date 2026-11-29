# ADR-0005: Màn Invite (mời khách qua SMS) cho mobile app

## Metadata
- **Ngày tạo:** 2026-11-28
- **Trạng thái:** `STATUS: PENDING_HUMAN_APPROVAL` <!-- Giá trị hợp lệ: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Phạm vi ảnh hưởng:** `tradie-mate-app`, `tradie-mate-api`
- **Spec liên quan:** `docs/TradieMate — Feature Guide and Product Specification.md` (Group G: Invite — "Invites a customer or another tradie… Sent by SMS or share sheet. Customer consent is recorded.")

---

## 1. Context & Vấn đề cần giải quyết

Spec Group G yêu cầu màn **Invite**: mời khách (hoặc thợ khác) vào app hoặc trang thanh toán, gửi bằng **SMS hoặc share sheet**, và **ghi lại consent của khách**. Cặp đôi tự nhiên với màn Customers vừa làm (nút Invite ở mỗi dòng "Not invited").

Trạng thái hiện có:
- **Mockup:** `design/Invite.dc.html` — tiêu đề "Invite customers", câu giải thích "họ nhận text có link, không cần tải app", danh sách khách chọn nhiều (checkbox, avatar, "suburb · N jobs"), **xem trước tin nhắn** ("Hi {firstName}, it's Dave. You can see your quotes and invoices, and book me again, here: tradiemate.com.au/j/dave"), nút gửi theo số đã chọn.
- **SMS:** `tradie-mate-api/src/services/sms.service.ts` đã có `sendSms(to, body)` qua Twilio.
- **Customers API:** `/customers` vừa thêm; cột `source` đang dùng tạm cho trạng thái mời.
- **Consent:** CHƯA có bảng/ cột ghi consent cho **khách**. Consent hiện chỉ có cho **tradie** (`tradies.ts` legal consent). Spec bắt "customer consent is recorded" → cần chỗ lưu.
- **Màn vào từ:** ProfileNavigator (giống Customers), và nút Invite trên dòng khách ở CustomersScreen.

Ràng buộc: Design System v2, React Native CLI, Fastify/Drizzle, tenancy theo tradie, và **Spam Act 2003** (spec Security): consent ghi lại, tin quảng cáo có opt-out.

---

## 2. Phương án đề xuất & Trade-offs

### Phương án A (Đề xuất): Màn Invite chọn nhiều khách + gửi SMS qua API, ghi consent + đánh dấu đã mời

- **Mô tả kỹ thuật:**
  - **DB (migration mới — cần tạo, KHÔNG tự chạy):** thêm bảng `customer_invites` (id, tradieId, customerId, channel `SMS|SHARE`, invitedAt, consentRecordedAt, messageText) HOẶC thêm cột `invitedAt timestamptz` + `inviteChannel` vào `customers`. Đề xuất bảng riêng để giữ lịch sử mời và consent. Migration do người chạy, không chạy trong ADR này.
  - **API mới** (`routes/invite/index.ts` hoặc gộp vào `/customers`):
    - `POST /customers/invite` body `{ customerIds: string[], channel: 'SMS'|'SHARE' }` → với mỗi khách thuộc tradie: dựng message từ template, `sendSms` nếu channel=SMS, ghi `customer_invites` (invitedAt=now, consentRecordedAt=now vì khách đồng ý nhận khi tradie có số của họ — xem rủi ro), trả kết quả từng khách.
    - Mọi thao tác lọc `tradieId`. Số điện thoại lấy từ bản ghi customer, không nhận từ client (chống giả mạo).
  - **Màn RN** (`screens/customers/InviteScreen.tsx`): `Screen` + `NavHeader`, danh sách `SelectableRow` + `Avatar` (chọn nhiều), khối **message preview** (Section + AppText), `Button` gửi hiện số đã chọn ("Invite 3"), `Banner` kết quả. Channel share sheet dùng RN `Share` API; SMS gọi `POST /customers/invite`.
    - Vào từ: nút "Invite" trên dòng khách CustomersScreen (mở sẵn 1 khách đã chọn) và một lối chung từ CustomersScreen.
  - Sau khi mời xong, cập nhật trạng thái khách → màn Customers đọc `customer_invites` thay cho heuristic `source` tạm thời (gỡ placeholder ở ADR-0004).
- **Ưu điểm:** Đúng spec (SMS + share + consent ghi lại); thay heuristic tạm bằng dữ liệu thật; tái dùng component.
- **Nhược điểm / Trade-offs:** Thêm một migration DB (người chạy). Template link `tradiemate.com.au/j/<handle>` phụ thuộc domain payment link chưa chốt (spec Decisions) → bản đầu dùng link tạm, đánh dấu TODO.
- **Rủi ro & Cách giảm thiểu:**
  - **Spam Act / consent:** coi "tradie có số khách" là đủ để nhắn giao dịch, nhưng tin phải có opt-out và không spam. Giảm thiểu: message là giao dịch (không quảng cáo), thêm dòng/handle STOP; consentRecordedAt ghi mốc; văn bản consent cần luật sư duyệt (đã nằm trong mục Legal wording của spec).
  - **Gửi nhầm/nhiều lần:** chặn mời lại trong X giờ; nút gửi disable khi đang gửi.

### Phương án B (Thay thế): Chỉ share sheet, không gửi SMS từ server ở bản đầu

- **Lý do không chọn:** Nhanh hơn nhưng bỏ nửa spec (SMS) và không ghi consent tập trung. Có thể làm bước đệm nếu bạn muốn tránh migration ngay — nêu để bạn chọn.

---

## 3. Pre-Decision Human Accessibility & UX Audit

Màn có giao diện + tương tác → audit đầy đủ.

### 3.1. Semantics & Screen Reader
- Mỗi dòng chọn khách: `SelectableRow` với `accessibilityRole="checkbox"`, `accessibilityState={{ checked }}`, label = "tên, suburb, N jobs".
- Khối message preview: `accessibilityRole="text"`, đọc đủ nội dung mẫu.
- Nút gửi: label động "Invite N customers"; khi N=0 thì `accessibilityState={{ disabled:true }}`.
- Kết quả gửi: `Banner` với `accessibilityLiveRegion="polite"` / announceForAccessibility ("Đã mời 3 khách").

### 3.2. Keyboard & Navigation
- (Mobile) thứ tự focus: tiêu đề → danh sách chọn → preview → nút gửi. Nút gửi dính đáy không che item cuối.
- Back trả focus về CustomersScreen và trạng thái mời đã cập nhật.

### 3.3. Visual, Cognitive & Motor
- Token Design System v2; tương phản AA (mockup dùng `#1A1A1A`/`#605E58` trên nền sáng — kiểm bằng token thật).
- Vùng chạm: mỗi dòng ≥ `44x44` (mockup đặt `min-height:68px`, avatar 44), nút gửi ≥ 48 cao.
- Trạng thái chọn không chỉ bằng màu: có dấu tick + đổi viền, kèm `accessibilityState`.
- Tôn trọng Reduce Motion: không animation khi tick/untick nếu tắt.

---

## 4. Kế hoạch kiểm thử & Xác minh (Verification Plan)
- [ ] Tạo migration cho `customer_invites` (người chạy `npm run db:migrate`, KHÔNG chạy trong lúc code).
- [ ] `tradie-mate-api`: `npm run type-check`, `npm test` (thêm test `POST /customers/invite`: tenancy, ghi invite, message từ số của customer chứ không từ client).
- [ ] `tradie-mate-app`: `npm run type-check`, `npm run lint` (0 error).
- [ ] Cập nhật ADR-0004: gỡ heuristic `source`, màn Customers đọc trạng thái mời thật.
- [ ] Kiểm thủ công: chọn nhiều, preview đúng tên, gửi, trạng thái khách đổi sang "On the app/Invited", nút share sheet.
- [ ] Kiểm touch target + screen reader checkbox đọc đúng.

---

## 5. Kết luận duyệt từ con người (Human Sign-off)
- **Quyết định:** `PENDING_HUMAN_APPROVAL`
- **Người duyệt:** `<Khang Vo>`
- **Ngày duyệt:** `<YYYY-MM-DD>`
- **Ghi chú / Điều kiện kèm theo:** Cần duyệt 3 điểm: (1) Phương án A (có SMS + migration consent) hay B (chỉ share sheet, không migration); (2) lưu consent bằng bảng `customer_invites` riêng hay cột trên `customers`; (3) chấp nhận dùng link tạm cho preview tới khi chốt domain payment link. Chưa code tới khi duyệt. Văn bản consent vẫn chờ luật sư (mục Legal wording của spec).
