# ADR: Dựng các màn app còn thiếu từ bộ DS có sẵn (prototype UI)

## Metadata
- **Ngày tạo:** 2026-11-29
- **Trạng thái:** `STATUS: APPROVED`
- **Phạm vi ảnh hưởng:** `tradie-mate-app`
- **Spec liên quan:** N/A. Nguồn thiết kế: các artboard app 390px trong `design/` (AddExpense, Expenses, TaxReport, Quote, PayoutSetup, Readiness, Invite, Account, Knockoff, SnapDocket, Backlog, Deadlines, CashPaid, Offline). Liên quan: [ADR bộ component mobile](./2026-11-28-mobile-ui-component-library.md).

---

## 1. Context & Vấn đề cần giải quyết
- Audit 2026-11-29 (chỉ component) kết luận: **app DS đủ 37 component, không thiếu component nào** cho mọi artboard app. Cái thiếu là **màn hình (screens)** chưa dựng — chỉ là lắp ráp từ component có sẵn.
- Màn **đã có**: Jobs/JobDetail/NewJob/QuickJob, Invoice(s)/Payment/Signature, Customers/CustomerDetail, Documents, Earnings, Notifications, Profile, Reviews, Team, Integrations, Calendar, Supplies, Dashboard, auth (Login/Register/OTP/ABN/TradeType/ForgotPassword/Phone), SyncHealth, Language, VoiceAgent.
- Màn **thiếu** (artboard có, screen chưa có) — chia nhóm theo feature group của spec:
  - **Group F (chi phí + thuế):** `AddExpense`, `Expenses`, `TaxReport`.
  - **Báo giá:** `Quote` (màn quote riêng; hiện chỉ có Invoice).
  - **Nhận tiền / sẵn sàng:** `PayoutSetup`, `Readiness`.
  - **Khách + mời:** `Invite` (chọn danh bạ để mời).
  - **Tài khoản:** `Account` (màn gốc tab Profile dạng lưới tile + rows).
  - **Lịch / việc tồn:** `Knockoff` (giờ làm + ngày trong tuần), `Backlog` (việc tồn), `Deadlines` (hạn chót).
  - **Thanh toán phụ:** `SnapDocket` (chụp hoá đơn → tách dòng), `CashPaid` (xác nhận tiền mặt).
  - **Trạng thái:** `Offline` (màn mất mạng / hàng chờ sync).
- **Không dựng màn mới** cho các artboard là biến thể của màn đã có: `Verify`≈OTPScreen, `PayOptions`/`TapToPay`≈PaymentScreen, `Settings`≈Profile/Settings hiện có, `Main`≈Dashboard, `NewPassword`/`SignInEmail` là style-playground (không phải màn auth thật).

### Ràng buộc
- Backend đang trong quá trình **di dời khỏi Supabase** (một phiên khác: `src/services/supabase.ts` đã xoá, `jest.setup.js` còn mock). Để không vướng việc dang dở đó, các màn mới dựng **prototype UI, CHƯA wire API** — dùng dữ liệu mẫu tĩnh trong màn, giống cách đã làm cho web. (Wire API là follow-up riêng.)
- Mọi màn dùng component từ `src/components/ds` + theme tokens; không tạo component mới; không màu/hex thô; dark mode qua theme có sẵn.
- Accessibility theo chuẩn app: `Screen`+`NavHeader`, `accessibilityRole/Label`, vùng chạm ≥44, `prefers-reduced-motion`.

---

## 2. Phương án đề xuất & Trade-offs

### Phương án A (Chọn): Dựng screen prototype, dữ liệu mẫu, nối vào navigator phù hợp
- **Mô tả kỹ thuật:**
  - Mỗi màn là 1 file trong `src/screens/<nhóm>/<Tên>Screen.tsx`, ráp từ DS (`Screen`, `NavHeader`/`LargeTitle`, `Card`, `ListRow`, `Chip`, `FieldRow`, `Money`, `SegmentedControl`, `DayPicker`, `SelectableRow`, `StatStrip`, `Banner`, `ProgressSegments`, `SlideAction`…).
  - Dữ liệu mẫu tĩnh (const trong file) — không gọi `apiService`/react-query. Nút bấm đi tới màn khác hoặc no-op có `accessibilityHint`.
  - **Nối navigator:**
    - Group F: thêm stack `ExpensesNavigator` (Expenses → AddExpense, TaxReport) treo dưới tab Profile hoặc Invoices (chốt khi code; mặc định: Profile).
    - `Quote`: thêm vào `InvoicesNavigator` (hoặc JobsNavigator).
    - `PayoutSetup`, `Readiness`, `Invite`, `Account`: dưới `ProfileNavigator`.
    - `Knockoff`, `Backlog`, `Deadlines`: dưới `JobsNavigator`/`CalendarScreen`.
    - `SnapDocket`, `CashPaid`: dưới `InvoicesNavigator` (luồng thanh toán).
    - `Offline`: component trạng thái/overlay, hoặc 1 screen demo trong `dev`.
  - Thêm route types vào `src/app/navigation/types.ts`.
  - Tất cả màn mới cũng được liệt kê trong `DesignCatalogScreen` (dev) để duyệt nhanh.
- **Ưu điểm:** không đụng backend đang migrate; nhanh; khớp design; dùng đúng DS đã duyệt.
- **Nhược điểm / Trade-offs:** dữ liệu mẫu phải thay bằng API sau; nhiều route mới cần khai báo types.
- **Rủi ro & giảm thiểu:** `npm test` của app hiện **đỏ sẵn** do thiếu `@supabase/supabase-js` trong `jest.setup.js` (việc migrate của phiên khác) — không phải do màn mới; tôi sẽ chạy `type-check` + `lint` (bắt buộc 0 error) và ghi rõ test đỏ là do nguyên nhân có sẵn, không tự sửa jest.setup ngoài phạm vi.

### Phương án B (đã cân nhắc): dựng kèm wire API luôn
- **Lý do không chọn:** backend đang migrate khỏi Supabase; wire API bây giờ dễ vỡ và đụng việc dang dở. Tách prototype trước, wire sau.

---

## 3. Pre-Decision Human Accessibility & UX Audit
- **Semantics:** mỗi màn 1 tiêu đề (`NavHeader title` hoặc `LargeTitle` role header); danh sách dùng `FlatList`/rows có `accessibilityRole`; nút/field có `accessibilityLabel`.
- **Keyboard/Focus:** form (AddExpense, Quote) dùng `TextField`/`FieldRow`/`AmountField` chuẩn, thứ tự focus theo DOM; nút back ở NavHeader 44px.
- **Visual/Motor:** màu/chữ từ theme (đạt AA như ADR mobile). Vùng chạm ≥44 (chip 44, day toggle 44, row ≥60). Trạng thái (quá hạn, owing, offline) dùng chấm + chữ, không chỉ màu. `Readiness`/`ProgressSegments` có nhãn chữ kèm.
- **Giảm chuyển động:** tôn trọng Reduce Motion cho mọi animation (SlideAction, skeleton).
- **Dark mode:** mọi màn render đúng cả 2 scheme qua theme (artboard có bản *Dark cho phần lớn).

---

## 4. Kế hoạch kiểm thử & Xác minh (Verification Plan)
- [ ] `npm run type-check` (0 error) và `npm run lint` (0 error) cho `tradie-mate-app`.
- [ ] `npm test -- --runInBand`: chạy và ghi nhận; nếu đỏ do `@supabase/supabase-js` thiếu (nguyên nhân có sẵn, không liên quan màn mới) thì nêu rõ, không sửa `jest.setup.js` trong phạm vi này.
- [ ] Mỗi màn mới hiển thị trong `DesignCatalogScreen` để duyệt UI.
- [ ] Kiểm thủ công: điều hướng vào/ra từng màn, VoiceOver nhãn (ghi chú nếu chưa chạy thiết bị thật — Metro/jest only trên môi trường này).

### Follow-up (ngoài phạm vi ADR này)
- Wire API cho các màn sau khi migrate backend xong (expenses, tax report, quote, payout, invite danh bạ…).
- `Offline` nối vào trạng thái sync thật (WatermelonDB/NetInfo).

---

## 5. Kết luận duyệt từ con người (Human Sign-off)
- **Quyết định:** `APPROVED`
- **Người duyệt:** Khang Vo (chủ repo)
- **Ngày duyệt:** 2026-11-29
- **Ghi chú / Điều kiện kèm theo:** Duyệt trong chat ("Duyệt ADR, dựng hết 14 màn app"). Phạm vi phương án A: 14 màn prototype UI (chưa wire API), ráp từ DS có sẵn, nối navigator, thêm vào DesignCatalog. Người dùng yêu cầu dùng CLI (Codex) để tiết kiệm token.
