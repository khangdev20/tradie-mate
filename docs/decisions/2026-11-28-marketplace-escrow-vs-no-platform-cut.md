# ADR-0003: Gỡ bỏ Marketplace escrow để khớp quyết định "TradieMate không giữ tiền, không ăn phần trăm"

## Metadata
- **Ngày tạo:** 2026-11-28
- **Trạng thái:** `STATUS: APPROVED` <!-- Giá trị hợp lệ: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Phạm vi ảnh hưởng:** `tradie-mate-api`, `tradie-mate-web`, `tradie-mate-app`
- **Spec liên quan:** `docs/TradieMate — Feature Guide and Product Specification.md` (Group D: Payments; bảng Decisions, mục "Platform cut")

---

## 1. Context & Vấn đề cần giải quyết

Spec sản phẩm chốt hai điều về dòng tiền:

- **"TradieMate does not hold funds."** Khách trả thẳng cho thợ qua Stripe (Connect), tiền vào tài khoản ngân hàng của thợ.
- **"Platform cut: TradieMate takes no cut of payments. Revenue comes only from the subscription."**

Nhưng code hiện tại có một tính năng **Marketplace với escrow** mâu thuẫn trực tiếp:

- API: `tradie-mate-api/src/routes/marketplace/index.ts` áp `PLATFORM_FEE_PERCENT`; schema `src/db/schema/marketplace.ts` (bảng `marketplaceBookings`, `quotedAmountCents`...).
- Web: `tradie-mate-web/src/app/marketplace/page.tsx` và `src/screens/MarketplacePage.tsx` quảng bá "escrow-protected payments", "Payment is held in escrow and only released when the job is done", "Book with escrow".
- App: `tradie-mate-app/src/screens/supplies/`, các màn marketplace tương ứng (cần rà thêm khi triển khai).

Escrow nghĩa là nền tảng **giữ tiền** và thường **ăn phí** — ngược hẳn mô hình spec. Đây là mâu thuẫn kiến trúc + pháp lý (giữ tiền hộ người khác ở Úc có thể vướng quy định AFSL/PSP), không phải sửa chữ.

Ràng buộc: tuân thủ kiến trúc API Fastify/Drizzle, Stripe Connect (payout thẳng cho thợ), và quy trình 3 giai đoạn trong `AGENTS.md`.

---

## 2. Phương án đề xuất & Trade-offs

### Phương án A (Đề xuất): Gỡ bỏ Marketplace + escrow khỏi phạm vi launch

- **Mô tả kỹ thuật:**
  - API: bỏ mount route `/marketplace` trong `src/app.ts`; đánh dấu `marketplace` schema + service là deprecated, không xóa dữ liệu (giữ migration cũ, không thêm bảng mới). Gỡ `PLATFORM_FEE_PERCENT` khỏi luồng thanh toán.
  - Web: gỡ route `src/app/marketplace/page.tsx` và `MarketplacePage.tsx` khỏi điều hướng công khai, hoặc chuyển nội dung sang "Find a tradie" (search thuần, không escrow) theo Group E.
  - App: gỡ lối vào marketplace/booking-escrow khỏi điều hướng.
  - Giữ nguyên Stripe Connect payout thẳng cho thợ (đã khớp spec).
- **Ưu điểm:** Khớp spec và mô hình doanh thu (chỉ thu subscription); tránh rủi ro pháp lý giữ tiền; giảm bề mặt bảo trì.
- **Nhược điểm / Trade-offs:** Mất tính năng marketplace đã code; nếu sau này muốn làm marketplace thật thì phải khôi phục.
- **Rủi ro & Cách giảm thiểu:** Có thể còn chỗ khác tham chiếu marketplace → rà bằng grep toàn repo trước khi gỡ; không xóa bảng DB để tránh mất dữ liệu, chỉ ngừng expose.

### Phương án B (Thay thế đã cân nhắc): Giữ Marketplace nhưng bỏ escrow + bỏ platform fee

- **Lý do không chọn:** Marketplace không nằm trong spec Group A–H; giữ lại một tính năng ngoài spec chỉ để "sửa một nửa" làm phình phạm vi launch. Nếu bạn muốn marketplace là hướng sản phẩm, nên cập nhật spec trước rồi làm ADR riêng.

### Phương án C: Cập nhật spec để cho phép escrow (code là nguồn sự thật)

- **Lý do không chọn (để bạn cân nhắc):** Đây là lựa chọn kinh doanh + pháp lý lớn (giữ tiền hộ). Chỉ chọn nếu bạn chủ động muốn đổi mô hình doanh thu; cần tư vấn pháp lý Úc.

---

## 3. Pre-Decision Human Accessibility & UX Audit

Thay đổi chính là **gỡ bề mặt** (route, lối vào điều hướng), không thêm UI mới.

- **3.1 Semantics & Screen Reader:** Gỡ link marketplace khỏi nav → kiểm tra không còn link treo (dead link) cho screen reader; cập nhật landmark `<nav>` nếu số mục đổi.
- **3.2 Keyboard & Navigation:** Sau khi gỡ, kiểm tra thứ tự Tab trong nav vẫn liền mạch, không có focus trỏ vào phần tử đã ẩn.
- **3.3 Visual, Cognitive & Motor:** Không thêm phần tử tương tác mới. Nếu chuyển thành "Find a tradie", phần đó sẽ cần audit A11y riêng trong ADR của Find (P2).

---

## 4. Kế hoạch kiểm thử & Xác minh (Verification Plan)
- [ ] `tradie-mate-api`: `npm run type-check`, `npm test` sau khi gỡ route + fee.
- [ ] `tradie-mate-web`: `npm run type-check`, `npm run lint`, `npm run build`.
- [ ] `tradie-mate-app`: `npm run type-check`, `npm run lint`.
- [ ] Grep toàn repo xác nhận không còn tham chiếu `marketplace`/`escrow`/`PLATFORM_FEE_PERCENT` ở luồng còn sống.
- [ ] *(Nếu chạm web và có Playwright MCP)* `browser_snapshot` trang chủ để xác minh nav sau khi gỡ.

---

## 5. Kết luận duyệt từ con người (Human Sign-off)
- **Quyết định:** `APPROVED — Phương án A (gỡ Marketplace + escrow)`
- **Người duyệt:** `Khang Vo`
- **Ngày duyệt:** `2026-11-28`
- **Ghi chú / Điều kiện kèm theo:** Gỡ marketplace/escrow + `PLATFORM_FEE_PERCENT` khỏi luồng sống. Không xóa bảng DB/migration cũ, chỉ ngừng expose route và lối vào điều hướng. Giữ nguyên Stripe Connect payout thẳng cho thợ.
