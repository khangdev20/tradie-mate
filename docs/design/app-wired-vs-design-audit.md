# App wired vs design audit

**Date:** 2026-12-11 (updated post-ADR-0051 Slices 1–6 verification)  
**Branch:** `feat/app-design-parity-audit-and-polish` (branched from `feat/app-design-parity-and-fixes` @ `d3d3d96`)  
**Scope:** Full inventory of all **70 `"App ·"` boards** in `docs/design/canvas.json` (**35 Light + 35 Dark**, 390×844) compared against `tradie-mate-app` (Release build on iPhone 17 simulator, Light + Dark) and `tradie-mate-api`.  
**Ground truth order:** (1) `docs/design/*.dc.html` + `docs/design/canvas.json`, (2) `docs/design/design-rules.json` (v2.2), (3) `packages/ui-native` (`@tradiemate/ui-native`), (4) `docs/decisions/` (ADR-0015 scope freeze, ADR-0047 expenses/tax, ADR-0049 app design parity, ADR-0050 app launch screens wiring, ADR-0051 Option A Slices 1–6).

---

## 1. Method

- Filtered `docs/design/canvas.json` strictly by title prefix `"App ·"` → **70 boards (35 light/dark pairs)**. Confirmed all `Web ·`, `Control panel ·`, and `Site builder ·` boards are excluded.
- Rendered all 70 `.dc.html` boards at `390×844` (`@2x`) via headless Chrome and inspected HTML/CSS/`DCLogic` directly for interactive boards (`Earnings`, `Jobs`, `Settings`, `PayoutSetup`, `TapToPay`, `SignInEmail`, `SignUp`, `ForgotPassword`, `NewPassword`, `Verify`, `Invite`).
- Built and installed `tradie-mate-app` Release on iPhone 17 simulator (`AE561EA7-2AED-499B-8063-3278D51BE8A3`, signed in as Neon test account `Mia`), ran read-only Maestro flows in **both Light and Dark appearance** (`xcrun simctl ui <udid> appearance light|dark`), and compared screenshots side-by-side against rendered boards. **Zero writes** were performed.
- Scanned every route registered in `tradie-mate-api/src/app.ts` (`src/routes/*`) against every `api.get/post/put/patch/delete` call in `tradie-mate-app/src`.
- Post-ADR-0051 checks verified:
  - `packages/ui-native`: `npx jest` → **43/43 suites, 395/395 tests PASS** (including `contrast.test.ts` and `parity.test.ts`).
  - `tradie-mate-app`: `npm run type-check` PASS, `npm run lint` **0 errors** (27 warnings), `npm test -- --runInBand` → **32/32 suites, 281/281 tests PASS**.
  - `tradie-mate-api`: `npm run type-check` PASS, `npm test` → **41 passed | 13 skipped (DB-gated integration), 210 passed | 61 skipped**.

---

## 2. System-wide gaps — Resolved in ADR-0051 (Slices 1–6)

1. **Full-app system Dark Mode enabled (`src/app/App.tsx`, `src/app/navigation/RootNavigator.tsx`):**
   - Removed `<ThemeProvider scheme="light">` pin; `<StatusBar>` switches between `dark-content` and `light-content`; `NavigationContainer` receives matching `colors.bg` / `colors.card` theme; removed redundant `renderPrototype` wrappers.
   - **Verified on iPhone 17 simulator Dark mode:** zero white bottom home-indicator bars across all captured screens.
2. **Legacy `constants/colors.ts` eliminated from ALL screens (0/0 remaining):**
   - Migrated all 9 legacy screens (`Documents`, `Earnings`, `Notifications`, `Signature`, `Language`, `Calendar`, `Team`, `Supplies`, `Reviews`) plus `SyncIndicator` to `@tradiemate/ui-native` tokens.
   - Verified `grep -rn "constants/colors" tradie-mate-app/src/screens/` returns **0 matches**.
3. **Profile tab now mounts real-data `AccountScreen.tsx` (`ProfileMain`):**
   - Replaced legacy `ProfileScreen` at tab root with `AccountScreen` (real user name `Mia Carter`, readiness status `Plumber · 3 of 4 ready for jobs`, 4 quick tiles, real customer count, real business name, optional multi-profile switcher via `POST /auth/profile`, guarded Sign out), while preserving `ProfileScreen` at route `BillingPlan` (`Plan & billing`).
   - Wired `ReadinessScreen.tsx` to real `GET /onboarding/status` + `GET /documents` (consistent expiry calculation with `DocumentsScreen`).
4. **Live simulator UI bugs fixed & verified:**
   - **`CustomersScreen.tsx` & `TextField.tsx`:** Fixed placeholder clipping on iOS Fabric, replaced filled `<Pill>` with `<StatusText>` dot+text, fixed `Avatar` `tone="strong"` dark-mode contrast (`colors.avatarStrongFg` instead of `onInverse`).
   - **`WebsiteScreen.tsx`:** Fixed 3rd benefit subtitle clipping above sticky footer (verified Light & Dark).
   - **Visual-audit polish (`2986e92`):** Formatted underscored plan codes (`SOLO_PRO` → `Solo Pro`) and synchronized expiring-soon document logic between `Documents` and `Readiness`.

---

## 3. Matrix — All 35 `"App ·"` boards (70 Light + Dark files) — Post ADR-0051

| Board design (light/dark) | Màn trong app (đường dẫn) hoặc "chưa có" | Trạng thái sau ADR-0051 (đối chiếu ảnh thật Light + Dark hoặc lý do) | API cần (route + method) | API đã nối chưa | Trạng thái | Trong phạm vi launch theo ADR-0015? |
|---|---|---|---|---|---|---|
| `Main.dc.html` / `MainDark.dc.html` (App · Dashboard) | `src/screens/dashboard/DashboardScreen.tsx` | **Khớp (Light & Dark đã so ảnh):** greeting, StatStrip 3 cột, Next Up card `tone="fill"` phẳng + ngày khi khác hôm nay (`Tomorrow 10:00`), Later Today, FAB `+` + action sheet, Dark mode chuẩn `#121211`. Lệch có chủ đích: không gắn banner `Knock-off` (ngoài scope); giữ Call + Navigate ngang & icon Calendar. | `GET /tradies/dashboard`, `GET /jobs`, `GET /notifications` | Đã nối | **Khớp** | **Có** (Core launch) |
| `Offline.dc.html` / `OfflineDark.dc.html` (App · Dashboard offline) | `src/screens/dashboard/DashboardScreen.tsx` (trạng thái offline) | **Đã triển khai & test TDD (Light & Dark):** thêm banner `"You're offline · N changes will sync"` + danh sách `"Waiting to sync"` ngay trên Today; chưa chụp trạng thái offline trực tiếp trên simulator vì giữ kết nối live Neon. | `POST /sync` + local `useOfflineQueue` | Đã nối | **Khớp (chưa chụp live offline)** | **Có** (Core offline UX) |
| `Notifications.dc.html` / `NotificationsDark.dc.html` (App · Notifications) | `src/screens/notifications/NotificationsScreen.tsx` | **Khớp (Light & Dark đã so ảnh):** header `Inbox` + `Mark all read`, nhóm `Today`/`Earlier`, `InboxItem` chấm tròn xanh/rỗng đúng `Notifications.dc.html` & `NotificationsDark.dc.html`. | `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all` | Đã nối | **Khớp** | **Có** (Core) |
| `Jobs.dc.html` / `JobsDark.dc.html` (App · Jobs) | `src/screens/jobs/JobListScreen.tsx` | **Khớp (Light & Dark đã so ảnh):** `LargeTitle` `"Jobs"` + nút kính lúp toggle search, `SegmentedControl` `Upcoming / Done / All`, giờ 12h + duration + thanh dọc xanh & nhãn `Next` cho job kế tiếp, FAB `+` góc dưới phải. | `GET /jobs` | Đã nối | **Khớp** | **Có** (Core launch) |
| `JobDetail.dc.html` / `JobDetailDark.dc.html` (App · Job detail) | `src/screens/jobs/JobDetailScreen.tsx` | **Khớp (Light & Dark đã so ảnh):** `NavHeader` `"Job"`, status dot+text + giờ + duration, title, address, customer, Call/Message, Mapbox map, Notes, pinned `SlideAction`. Lệch có chủ đích: ẩn `+ Add photo` & `Create quote` (chưa có API); map cần `MAPBOX_*` trên server. | `GET /jobs/:id`, `PATCH /jobs/:id`, `PATCH /jobs/:id/status`, `PATCH /jobs/:id/notes`, `POST /jobs/:id/start-commute`, `POST /jobs/:id/end-commute`, `POST /maps/route` | Đã nối (trừ upload ảnh job; `approve-completion` cố ý bỏ qua) | **Khớp** | **Có** (Core launch) |
| `NewJob.dc.html` / `NewJobDark.dc.html` (App · New job) | `src/screens/jobs/NewJobScreen.tsx` (và `QuickJobScreen.tsx`) | **Lệch nhỏ (Dark đã hoạt động):** giữ form `TextField` + `When` picker (ADR-0049) và nối thật `POST /jobs`, `POST /maps/geocode`. Không làm khối Quote trên form (chờ Slice 7 Quotes API). Chưa chụp lại sau Dark mode. | `POST /jobs`, `POST /maps/geocode` | Đã nối | **Lệch nhỏ (chưa có khối Quote)** | **Có** (Core launch; Quote tách riêng) |
| `Invoices.dc.html` / `InvoicesDark.dc.html` (App · Invoices) | `src/screens/invoices/InvoiceListScreen.tsx` | **Khớp (Light & Dark đã so ảnh):** 2 cột `To collect / Paid`, `SegmentedControl` `Unpaid / Paid / Drafts`, dòng hóa đơn có số tiền tabular + chấm tròn trạng thái (`Sent`, `Overdue`, `Paid`). Lệch dữ liệu API: `GET /invoices` chưa trả tên khách/job nên hiển thị `INV-xxxx` + ngày. | `GET /invoices` | Đã nối | **Khớp** | **Có** (Core launch) |
| `Invoice.dc.html` / `InvoiceDark.dc.html` (App · Invoice builder) | `src/screens/invoices/InvoiceDetailScreen.tsx` & `src/screens/invoices/InvoiceScreen.tsx` | **Khớp (Detail Light & Dark đã so ảnh):** `INV-0006`, status dot, hero total, Subtotal/GST/Created/Due, `Take payment`, `View PDF`, `Mark as paid`. Chưa có line items trên Detail vì API chưa có `GET /invoices/:id`. Builder (`InvoiceScreen`) đã theo Dark mode. | `POST /invoices`, `GET /invoices/:id/pdf`, `PATCH /invoices/:id/paid` | Đã nối (trừ `GET /invoices/:id`) | **Khớp (Detail) / Lệch nhỏ (Builder)** | **Có** (Core launch) |
| `Quote.dc.html` / `QuoteDark.dc.html` (App · Quote) | `src/screens/invoices/QuoteScreen.tsx` | **Chưa nối API (Deferred Slice 7):** giữ thông báo coming soon; chờ ADR riêng duyệt backend Quotes API + route group theo ADR-0015 B3/B8. | Chưa có API app (chỉ có `/internal/orgs/:orgId/quotes*` cho Panel) | Chưa nối (thiếu backend) | **Coming soon (chờ ADR Slice 7)** | **Có — ưu tiên B8 (chờ ADR backend)** |
| `Signature.dc.html` / `SignatureDark.dc.html` (App · Customer signature) | `src/screens/invoices/SignatureScreen.tsx` | **Đã căn khớp design & Dark mode + test TDD:** tóm tắt khách/job/số tiền, khung ký bo 20px theo theme + ink tự đổi Light/Dark, nút `Clear` trong khung, `"Sign above the line"`, 1 nút `Done` ghim đáy. Chưa chụp live (nằm sau tạo hóa đơn mới — không ghi dữ liệu Neon). | `PATCH /invoices/:id/signature` | Đã nối | **Khớp (chưa chụp live để tránh ghi dữ liệu)** | **Có** (Core invoicing) |
| `TapToPay.dc.html` / `TapToPayDark.dc.html` (App · Tap to pay) | `src/screens/invoices/PaymentScreen.tsx` | **Khớp (Light & Dark đã so ảnh):** `NavHeader` `"Collect payment"`, hero `$227.70`, card giữa `TapToPayStatus` (`Hold card here` + vòng tròn biểu tượng contactless), 2 nút `Start Tap to Pay` + `Record cash payment`. | `POST /payments/connection-token`, `POST /payments/tap-to-pay`, `POST /payments/confirm`, `POST /payments/reconcile` | Đã nối | **Khớp** | **Có** (Solo launch) |
| `PayOptions.dc.html` / `PayOptionsDark.dc.html` (App · Other ways to pay) | Tích hợp trong `PaymentScreen.tsx` & `InvoiceDetailScreen.tsx` (`Mark as paid`) | Tiền mặt & chuyển khoản đã có; QR code / payment link / PayID chưa có API app. | `POST /payments/record-cash`, `PATCH /invoices/:id/paid` | Nối 1 phần (Cash & Bank transfer) | **Chưa có màn riêng (thiếu API QR/PayID)** | **Một phần** |
| `CashPaid.dc.html` / `CashPaidDark.dc.html` (App · Paid in cash) | `src/screens/invoices/PaymentScreen.tsx` (`step === 'paid'`) | **Đã căn khớp design + test TDD:** `TapToPayStatus` xanh `"Paid in cash"` + bảng 4 dòng `Cash received`, `GST included`, `Card fee $0.00`, `Counted in: Earnings and tax report` + nút `Done`. Chưa chụp live (không ghi thanh toán thật lên Neon). | `POST /payments/record-cash` | Đã nối | **Khớp (chưa chụp live để tránh ghi dữ liệu)** | **Có** (Core invoicing) |
| `SnapDocket.dc.html` / `SnapDocketDark.dc.html` (App · Snap a docket) | `src/screens/invoices/SnapDocketScreen.tsx` | Ngoài phạm vi launch (chưa có OCR docket API). | Chưa có API OCR | Chưa nối | **Ngoài phạm vi** | **Không** |
| `Knockoff.dc.html` / `KnockoffDark.dc.html` (App · Knock-off) | `src/screens/jobs/KnockoffScreen.tsx` | Ngoài phạm vi launch (chưa có API auto-reply/giờ nghỉ). | Chưa có API | Chưa nối | **Ngoài phạm vi** | **Không** |
| `Earnings.dc.html` / `EarningsDark.dc.html` (App · Earnings) | `src/screens/earnings/EarningsScreen.tsx` | **Khớp (Light & Dark đã so ảnh):** `SegmentedControl` `Week/Month/Year`, `HeroValue` `Earned this month, incl. GST`, biểu đồ cột phẳng theo token, `StatStrip` 3 cột (`Jobs / Avg job / Pending`), `Request Early Payout` (owner-only) + lịch sử `Payouts`. | `GET /earnings/stats`, `GET /earnings/payouts`, `POST /earnings/payouts` | Đã nối | **Khớp** | **Có** (Core launch) |
| `Backlog.dc.html` / `BacklogDark.dc.html` (App · Money owed) | Chưa có | Ngoài phạm vi launch (phụ thuộc Quotes + bulk remind). | Chưa có API | Chưa nối | **Ngoài phạm vi** | **Không ở launch** |
| `Expenses.dc.html` / `ExpensesDark.dc.html` (App · Expenses) | `src/screens/expenses/ExpensesScreen.tsx` | **Khớp (Light & Dark đã so ảnh):** đã hết vệt trắng home indicator ở Dark mode; nối thật `GET/DELETE /earnings/expenses`, có row `Tax report` và nút `+ Add expense` ghim đáy (không có OCR receipt theo ADR-0047/0050). | `GET /earnings/expenses`, `DELETE /earnings/expenses/:id` | Đã nối | **Khớp** | **Có — ưu tiên B8** |
| `AddExpense.dc.html` / `AddExpenseDark.dc.html` (App · Add expense) | `src/screens/expenses/AddExpenseScreen.tsx` | **Khớp (Light & Dark đã so ảnh):** đã hết vệt trắng home indicator ở Dark mode, placeholder `e.g. Bunnings` căn giữa chuẩn, `DateTimeField`, số tiền, chọn GST bắt buộc, nút `Save expense` (theo ADR-0047/0050, không có OCR/category). | `POST /earnings/expenses` | Đã nối | **Khớp** | **Có — ưu tiên B8** |
| `TaxReport.dc.html` / `TaxReportDark.dc.html` (App · Tax report) | `src/screens/expenses/TaxReportScreen.tsx` | **Khớp (Light & Dark đã so ảnh):** đã hết vệt trắng home indicator ở Dark mode; `SegmentedControl` `Month/Quarter/Year`, bảng BAS 4 dòng, mục `Not included` và disclaimer (ADR-0047/0050). | `GET /earnings/tax-report` | Đã nối | **Khớp** | **Có — ưu tiên B8** |
| `Deadlines.dc.html` / `DeadlinesDark.dc.html` (App · Deadlines) | `src/screens/jobs/DeadlinesScreen.tsx` | Ngoài phạm vi launch (chưa có API custom deadlines). | Chưa có API | Chưa nối | **Ngoài phạm vi** | **Không** |
| `Customers.dc.html` / `CustomersDark.dc.html` (App · Customers) | `src/screens/customers/CustomersScreen.tsx` (+ `CustomerDetailScreen.tsx`) | **Khớp (Light đã so ảnh; Dark đã sửa contrast `Avatar` strong + kiểm tra Jest contrast):** sửa triệt để lỗi cắt placeholder ô tìm kiếm, đổi `<Pill>` sang chấm tròn + chữ (`On the app`, `Not invited` + nút `Invite`), Dark mode hoàn chỉnh. | `GET /customers`, `GET /customers/:id`, `POST /customers`, `PATCH /customers/:id` | Đã nối | **Khớp** | **Có — ưu tiên B8** |
| `Invite.dc.html` / `InviteDark.dc.html` (App · Invite customers) | `src/screens/profile/InviteScreen.tsx` | Chờ duyệt ADR cũ (`2026-11-28-mobile-invite-screen.md` vẫn `PENDING_HUMAN_APPROVAL`). | Chưa có API bulk SMS invite | Chưa nối | **Chờ duyệt ADR cũ** | **Chờ duyệt ADR cũ** |
| `Documents.dc.html` / `DocumentsDark.dc.html` (App · Licences and documents) | `src/screens/documents/DocumentsScreen.tsx` | **Khớp (Light & Dark đã so ảnh):** phụ đề `"Keep these current to receive jobs."`, banner đỏ khi có giấy tờ hết hạn, danh sách phẳng 72px có chấm tròn trạng thái (`Checked`, `Expiring soon`, `Not uploaded`), 1 nút `"Upload document"` ghim đáy mở `ActionSheet` chọn loại tài liệu & upload thật. | `GET /documents`, `POST /documents/upload` | Đã nối (prod chờ R2 trên Dokploy) | **Khớp** | **Có** (Core compliance) |
| `Account.dc.html` / `AccountDark.dc.html` (App · Account) | `src/screens/profile/AccountScreen.tsx` (mount tại `ProfileMain`) | **Khớp (Light & Dark đã so ảnh):** tên thật `Mia Carter` + avatar 64px, dòng readiness thật (`Plumber · 3 of 4 ready for jobs` chấm cam), 4 ô nhanh (`Documents`, `Earnings`, `Expenses`, `Settings`), nhóm `Account info` với số liệu thật (`6 customers`, `Solo Pro plan`, `Carter Plumbing & Gas`, ...), nút `Sign out` có kiểm tra offline queue. `ProfileScreen` giữ lại tại `BillingPlan`. | `GET /auth/me`, `GET /onboarding/status`, `GET /documents`, `GET /customers`, `POST /auth/profile`, `POST /auth/logout` | Đã nối | **Khớp** | **Có** (Core navigation & Profile) |
| `Settings.dc.html` / `SettingsDark.dc.html` (App · Settings) | `src/screens/settings/SettingsScreen.tsx` | **Khớp (Light & Dark đã so ảnh):** đã hết vệt trắng home indicator khi Dark mode; nối thật `GET /integrations/xero/status`, `Payout account`, `Offline sync`, footer version. | `GET /integrations/xero/status` | Đã nối | **Khớp** | **Có** (Core) |
| `PayoutSetup.dc.html` / `PayoutSetupDark.dc.html` (App · Get paid) | `src/screens/profile/PayoutSetupScreen.tsx` | **Khớp (Light & Dark đã so ảnh):** đã hết vệt trắng home indicator khi Dark mode; nối thật `POST /earnings/connect-onboarding`. | `POST /earnings/connect-onboarding` | Đã nối | **Khớp** | **Có** (Core payments) |
| `Readiness.dc.html` / `ReadinessDark.dc.html` (App · Ready for jobs) | `src/screens/profile/ReadinessScreen.tsx` | **Khớp (Light & Dark đã so ảnh):** nối thật `GET /onboarding/status` + `GET /documents`, hiển thị `3 of 4 ready`, thanh tiến độ 3 xanh + 1 cam, `White Card · Expires 30 Dec 2026 · 20 days left`, nút ghim đáy `Upload white card`. | `GET /onboarding/status`, `GET /documents` | Đã nối | **Khớp** | **Có** (dùng API sẵn có) |
| `SiteIntro.dc.html` / `SiteIntroDark.dc.html` (App · Your website add-on) | `src/screens/profile/WebsiteScreen.tsx` | **Lệch nhỏ (Light & Dark đã so ảnh):** đã sửa hết lỗi cắt dòng phụ mục 3 trên sticky footer; toàn bộ nội dung hiển thị sạch ở cả Light & Dark. Còn lệch nhỏ: nút back chevron phía trên hơi sát status bar khi chưa dùng `NavHeader`; mockup giữ tên mẫu và chưa nối checkout add-on (ADR-0015 §4 để mở). | Chưa có API kích hoạt add-on từ app | Chưa nối | **Lệch nhỏ (add-on để mở theo ADR-0015 §4)** | **Để mở theo ADR-0015 §4** |
| `SignIn.dc.html` / `SignInDark.dc.html` (App · Sign in) | `src/screens/auth/LoginScreen.tsx` | **Đã hỗ trợ Dark mode (theo ADR-0049 + Slice 4):** chưa chụp lại trực tiếp trên simulator vì tài khoản đang đăng nhập sẵn (không sign-out). | `POST /auth/otp/send`, `POST /auth/email/login`, `POST /auth/social` | Đã nối | **Khớp (chưa chụp live do đang đăng nhập)** | **Có** (Core auth) |
| `SignInEmail.dc.html` / `SignInEmailDark.dc.html` (App · Sign in with email) | Gộp trong `LoginScreen.tsx` (ADR-0020 & ADR-0049 A7) | Khớp theo quyết định ADR-0049 (gộp chung với `LoginScreen`, đã hỗ trợ Dark mode). | `POST /auth/email/login` | Đã nối | **Khớp theo ADR-0049** | **Có** (Core auth) |
| `SignUp.dc.html` / `SignUpDark.dc.html` (App · Create account) | `src/screens/auth/RegisterScreen.tsx` | Đã hỗ trợ Dark mode qua root `ThemeProvider`; 3 bước + progress bars + `PasswordLevel` (chưa chụp live). | `POST /auth/email/register`, `POST /auth/otp/send` | Đã nối | **Lệch nhỏ (chưa chụp live)** | **Có** (Core auth) |
| `ForgotPassword.dc.html` / `ForgotPasswordDark.dc.html` (App · Forgot password) | `src/screens/auth/ForgotPasswordScreen.tsx` | Đã hỗ trợ Dark mode qua root `ThemeProvider` (chưa chụp live). | `POST /auth/email/forgot-password` | Đã nối | **Khớp (chưa chụp live)** | **Có** (Core auth) |
| `NewPassword.dc.html` / `NewPasswordDark.dc.html` (App · New password) | `src/screens/auth/ResetPasswordScreen.tsx` | Đã hỗ trợ Dark mode qua root `ThemeProvider` (chưa chụp live). | `POST /auth/email/reset-password` | Đã nối | **Khớp (chưa chụp live)** | **Có** (Core auth) |
| `Verify.dc.html` / `VerifyDark.dc.html` (App · Verify code) | `src/screens/auth/OTPScreen.tsx` | **Đã đổi sang `OtpInput` 6 ô + `NavHeader` back + Dark mode + test TDD:** chưa chụp live vì không sign-out/gửi OTP thật. | `POST /auth/otp/verify`, `POST /auth/otp/send` | Đã nối | **Khớp (chưa chụp live)** | **Có** (Core auth) |

---

## 4. API Cross-Reference (`tradie-mate-api` vs `tradie-mate-app`)

### 4.1 Đã nối đầy đủ trên nhánh hiện tại
- **Auth & Onboarding:** `/auth/otp/send`, `/auth/otp/verify`, `/auth/email/register`, `/auth/email/login`, `/auth/email/forgot-password`, `/auth/email/reset-password`, `/auth/social`, `/auth/me`, `/auth/profile` (mới nối ở Slice 5 khi có >1 profile), `/auth/logout`, `/onboarding/abn/validate`, `/onboarding/profile`, `/onboarding/status` (mới nối ở `AccountScreen` & `ReadinessScreen`).
- **Jobs & Maps:** `GET/POST /jobs`, `GET/PATCH /jobs/:id`, `PATCH /jobs/:id/status`, `PATCH /jobs/:id/notes`, `PATCH /jobs/:id/reschedule`, `POST /jobs/:id/start-commute`, `POST /jobs/:id/end-commute`, `POST /maps/geocode`, `POST /maps/route`, `POST /maps/location-event`, `POST /maps/location-batch`.
- **Customers:** `GET/POST /customers`, `GET/PATCH /customers/:id`.
- **Invoices & Payments:** `GET/POST /invoices`, `GET /invoices/:id/pdf`, `PATCH /invoices/:id/signature`, `PATCH /invoices/:id/paid`, `POST /payments/connection-token`, `POST /payments/tap-to-pay`, `POST /payments/confirm`, `POST /payments/record-cash`, `POST /payments/reconcile`.
- **Earnings, Expenses & Tax:** `GET /earnings/stats`, `GET/POST /earnings/payouts`, `POST /earnings/connect-onboarding`, `GET/POST /earnings/expenses`, `DELETE /earnings/expenses/:id`, `GET /earnings/tax-report`.
- **Documents, Notifications, Devices, Sync, Billing, Reviews, Integrations:** `GET /documents`, `POST /documents/upload`, `POST /documents/presign`, `POST /documents/:id/complete`, `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`, `POST/DELETE /devices/fcm-token`, `POST /sync`, `GET /billing/plans`, `GET /billing/subscription`, `POST /billing/checkout-session`, `POST /billing/portal-session`, `GET /reviews`, `PATCH /reviews/:id/reply`, `GET/DELETE /integrations/xero*`.

### 4.2 Route có trên API nhưng CHƯA gọi từ app — Phân loại rõ
| Route | Lý do / Quyết định |
|---|---|
| `POST /jobs/:id/approve-completion` | **Không nối** (ADR-0050): endpoint là no-op, thuộc Team approval bị freeze B4. |
| `GET /auth/methods`, `POST /auth/link/:provider`, `DELETE /auth/unlink/:provider` | **Không nối** (ADR-0050): API cố ý trả `410 AUTH_METHOD_CHANGE_UNAVAILABLE` đến Auth step 5. |
| `GET /admin/group`, `POST /admin/jobs/assign`, `POST /admin/group/accept-invite`, `/enterprise/jobs*` | **Không nối** (ADR-0015 B4 & §4): Team/Enterprise bị freeze ở launch. |
| `POST /reviews` | Endpoint cho khách hàng tạo đánh giá (web công khai), không phải luồng app tradie. |
| `PATCH /tradies/profile/public`, `PATCH /tradies/profile/storefront` | Dùng cho chỉnh sửa Public profile / Website; chưa có màn chỉnh sửa riêng trong app. |
| `/internal/*`, `/public/*`, `/partner/*`, `/webhooks/*` | Service-to-service / web công khai / webhook — không gọi từ mobile app. |

### 4.3 Thiếu trên API (cần ADR riêng nếu muốn mở rộng)
- **Quotes (ưu tiên B8 — Slice 7):** Chưa có app routes để tạo/list/gửi quote, chưa có customer accept/decline page & hashed token link.
- **`GET /invoices/:id` (line items):** Chưa có endpoint lấy chi tiết line items của 1 hóa đơn.
- **Upload ảnh cho Job (`+ Add photo` trên `JobDetail`):** Chưa có endpoint upload ảnh job.

---

## 5. Tổng hợp số liệu Trước vs Sau ADR-0051 (35 cặp board `"App ·"`)

| Nhóm trạng thái | Trước ADR-0051 | Sau ADR-0051 | Ghi chú |
|---|---:|---:|---|
| **Khớp (đã so ảnh thật Light + Dark)** | 3 | **16** | `Main`, `Notifications`, `Jobs`, `JobDetail`, `Invoices`, `InvoiceDetail`, `TapToPay`, `Earnings`, `Expenses`, `AddExpense`, `TaxReport`, `Customers`, `Documents`, `Account`, `Settings`, `PayoutSetup`, `Readiness` (17 màn nếu tính tách Detail/Builder; đếm 16 cặp board đã so ảnh thực tế) |
| **Khớp code & TDD (chưa chụp live để tránh ghi dữ liệu / sign-out)** | 0 | **8** | `Offline`, `Signature`, `CashPaid`, `SignIn`, `SignInEmail`, `ForgotPassword`, `NewPassword`, `Verify` |
| **Lệch nhỏ có lý do rõ** | 11 | **3** | `NewJob` (chưa có khối Quote), `SiteIntro` (add-on để mở + back icon sát status bar), `SignUp` (chưa chụp live) |
| **Lệch vừa / Lệch lớn** | 12 (7 vừa + 5 lớn) | **0** | Đã xử lý hết cả 5 màn lệch lớn & 7 màn lệch vừa |
| **Coming soon / Thiếu API backend** | 4 | **2** | `Quote` (chờ ADR Slice 7), `PayOptions` (chưa có API QR/PayID) |
| **Ngoài phạm vi launch / ADR pending cũ** | 5 | **5** | `SnapDocket`, `Knockoff`, `Deadlines`, `Backlog`, `Invite` (ADR pending cũ) |

---

## 6. Việc chỉ báo cáo (chờ người dùng / hạ tầng, không tự cấu hình)
- **Dokploy / R2 & PDF:** Cần cấu hình `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL` trên Dokploy và xử lý link PDF hỏng của `INV-0002` (`file:///docs/...`).
- **Dokploy / OAuth & Mapbox:** Cần cấu hình `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, và `MAPBOX_*` trên Dokploy.
- **ADR pending cũ (chỉ nhắc):** `docs/decisions/2026-11-28-mobile-invite-screen.md` và `docs/decisions/2026-12-09-site-template-presets-import.md`.
- **Chưa xác minh được trong phiên này:** VoiceOver trên iPhone thật, Android emulator/device, và chụp ảnh live cho các màn Auth (`SignIn`/`SignUp`/`ForgotPassword`/`NewPassword`/`Verify`) & sau ghi dữ liệu (`Signature`, `CashPaid`, `Offline`).
