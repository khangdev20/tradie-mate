# ADR-0006: Website builder và Business panel là service riêng, DB riêng, dùng chung auth và entitlement qua outbox

## Metadata
- **Ngày tạo:** 2026-11-28
- **Trạng thái:** `STATUS: APPROVED` <!-- Giá trị hợp lệ: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Phạm vi ảnh hưởng:** `tradie-mate-business/*` (mới), link gửi khách (SMS, email, PDF) trong `tradie-mate-api`, `packages/*` (thêm `site-schema`, `site-sections`, `contracts`, `auth`), `tradie-mate-api` (outbox, internal API), `tradie-mate-web` (profile miễn phí dùng chung section), root `package.json` (workspaces), CI
- **Spec liên quan:** `docs/specs/2026-11-28-business-website-and-panel.md` (mục Decisions so far, Architecture, Entitlement sync, Source code layout)

---

## 1. Context & Vấn đề cần giải quyết

Sản phẩm có thêm một phần trả phí:
- **Website add-on**: thợ có site riêng với template, các section dành cho thợ (bảng giá, bảo hành, before/after, suburb...) và tên miền riêng.
- **Business panel**: doanh nghiệp quản lý crew, khách, lịch, thanh toán, review, traffic, báo cáo.

Thiết kế nằm trên canvas, các board có tên `Site*.dc.html` trong thư mục `design/`.

Yêu cầu từ chủ sản phẩm:
- Website builder và panel là **service riêng, deploy riêng**, có **DB riêng**. Không để DB core phình to vì nội dung site, traffic và log.
- Được **dùng chung** một phần: đăng nhập (Better Auth), **entitlement** và thanh toán (Stripe), cùng một ít mã nguồn.
- Profile miễn phí hiện có vẫn giữ nguyên. Website là add-on bán thêm.

Các ràng buộc hiện có:
- Core là Fastify + Drizzle + Better Auth (`tradie-mate-api/src/config/auth.ts`).
- Schema core đã có `teams.ts`, `enterprise.ts`, `xero.ts`, `subscriptions.ts`.
- Monorepo dùng npm workspaces (`packages/*`, `tradie-mate-api`, `tradie-mate-web`).
- Đã có `packages/domain` (chứa `entitlements.ts`) và `packages/ui`.

Câu hỏi cần quyết:
1. Mã nguồn đặt ở đâu?
2. Hai DB tách nhau thì entitlement đồng bộ thế nào?
3. Dữ liệu nào thuộc bên nào?

---

## 2. Phương án đề xuất & Trade-offs

### Phương án A (Đề xuất): Thư mục `tradie-mate-business/` trong monorepo, deploy và DB riêng, đồng bộ entitlement một chiều qua outbox

**Mô tả kỹ thuật**

Cấu trúc mã nguồn:

```text
tradie-mate/
  tradie-mate-api/      Core API (Fastify), deploy riêng, DB core
  tradie-mate-app/      Mobile app (React Native)
  tradie-mate-web/      Landing, profile miễn phí, trang khách (Next.js)
  tradie-mate-business/             Website service, deploy riêng, DB riêng
    panel/              Next.js: panel + editor (chỉ UI), tại sites.<app domain>
    api/                API riêng của business (framework chốt ở ADR triển khai sau)
    sites/              Astro: site đã publish — build tĩnh từng site, tại <slug>.<site domain> + custom domain
    worker/             Job nền: DNS/SSL (Cloudflare for SaaS), nhận webhook từ core, gộp traffic, rebuild site khi có event
    db/                 Drizzle schema + migrations của DB business
  packages/             Thư viện dùng chung, không tự deploy
    domain/             (đã có) money, GST, kiểu entitlement
    ui/                 (đã có) design system web
    site-schema/        MỚI: zod schema cho site JSON và từng section
    site-sections/      MỚI: component React của section, render không kèm JS phía client
    contracts/          MỚI: kiểu event/webhook, ký HMAC, client gọi core API
    auth/               MỚI: kiểm tra session Better Auth phía business
```

Ai sở hữu dữ liệu nào:

| Business sở hữu | Core sở hữu |
| --- | --- |
| Site JSON, phiên bản, theme, ảnh tải lên cho site | User, session, organisation, member, role |
| Custom domain và trạng thái | Entitlement, Stripe subscription |
| Enquiry trước khi thành job | Job, khách, quote, hoá đơn, thanh toán, Xero |
| Traffic event và tổng theo ngày | Giấy phép và giấy tờ, ngày kiểm tra |
| Nhật ký publish của site | Review |

Các màn Customers, Schedule và Payments của panel **đọc từ core API**, không copy dữ liệu sang DB business.

Đồng bộ entitlement (một chiều, core là nguồn sự thật):
1. Stripe webhook chỉ bắn về core. Core cập nhật `entitlements` của organisation và tăng `version`.
2. **Outbox**: cùng transaction đó, core ghi event `entitlements.changed {org_id, flags, version}` vào bảng `outbox`. Worker của core gửi webhook ký HMAC sang `tradie-mate-business/worker`, retry với backoff đến khi nhận 200.
3. Business upsert `entitlements_cache` **chỉ khi `version` mới lớn hơn bản đang có**, nên idempotent và chịu được sự kiện đến sai thứ tự. Business không có đường nào khác để ghi bảng này.
4. **Kéo khi cần**: cache trống hoặc cũ hơn 1 giờ thì gọi `GET /internal/orgs/:id/entitlements`. Publish, kết nối domain và mời người vượt số ghế luôn hỏi lại core trước khi làm.
5. Core không trả lời và cache đã cũ: site đang chạy vẫn phục vụ, nhưng chặn publish mới và mời người mới.
6. **Đối soát mỗi đêm**: business gửi `{org_id, version}`, core trả lại các org bị lệch, business kéo lại các org đó.
7. Session chỉ mang `org_id` và `role`. Quyền theo gói luôn lấy từ cache.

Các sự kiện khác của core dùng chung outbox này: giấy tờ được kiểm tra hoặc hết hạn (gỡ badge trong tối đa 15 phút), thêm hoặc bớt member, review mới, xoá tài khoản. Mỗi loại event được định nghĩa một lần trong `packages/contracts`.

Link gửi khách trên domain của thợ:
- Mọi link gửi cho khách (theo dõi `/t/`, báo giá `/q/`, thanh toán `/pay/`, review `/r/`) dùng địa chỉ công khai của organisation. Có custom domain thì là `davesplumbing.com.au/t/…`, có add-on mà chưa có domain thì là `daves-plumbing.tradiemate.site/t/…`, chỉ có profile miễn phí thì là `tradiemate.site/daves-plumbing/t/…`.
- Dữ liệu (vị trí, ETA, quote, hoá đơn, thanh toán Stripe) vẫn do core xử lý. `tradie-mate-business/sites` chỉ vẽ trang trên domain của thợ, lấy dữ liệu từ internal API của core bằng token trong link, dùng logo và màu của site.
- Đây là luồng sự kiện duy nhất từ business sang core: `domain.activated` và `domain.removed`, gửi bằng webhook có ký HMAC. Core lưu địa chỉ công khai. Mọi chỗ tạo link (SMS, email, PDF hoá đơn, QR) gọi chung một hàm để lấy địa chỉ này.
- Apple Pay và Google Pay cần đăng ký từng domain với Stripe. Worker của business đăng ký khi domain active và gỡ khi domain bị gỡ.
- Token trong link ngẫu nhiên, không dùng số hoá đơn. Link theo dõi hết hạn khi job xong, link thanh toán hết hạn khi đã trả.
- Gỡ add-on hoặc domain: khi domain còn trỏ về chúng ta thì các đường dẫn này chuyển hướng về địa chỉ nền tảng. Nhắc nợ và tin nhắn sau đó luôn tạo link mới theo địa chỉ hiện tại.
- Tên người gửi SMS dạng chữ (tối đa 11 ký tự) là tuỳ chọn trong Settings. Khách không trả lời được tin này, nên tin luôn kèm số điện thoại của thợ.

Luật ranh giới:
- App chỉ import từ `packages/*`. `tradie-mate-business/*` và `tradie-mate-api` không import lẫn nhau. Chặn bằng ESLint `no-restricted-imports`.
- Package không import app.
- Mỗi bên có `DATABASE_URL` và R2 bucket riêng, DB ở region AU.
- Root `package.json` thêm `tradie-mate-business/*` vào `workspaces`.
- CI deploy theo đường dẫn: đổi `tradie-mate-business/**` chỉ deploy business. Đổi `packages/**` thì build cả hai, mỗi bên deploy riêng.

**Ưu điểm**
- DB core không phình. Business đổi schema và deploy không ảnh hưởng core.
- Dùng chung section giữa profile miễn phí, site trả phí và preview editor, nên ba nơi hiển thị giống nhau.
- Entitlement có đúng một nguồn sự thật. Outbox bảo đảm không mất sự kiện. Version bảo đảm không ghi đè bằng dữ liệu cũ.
- Nếu sau này có team riêng, tách `tradie-mate-business/` ra repo khác dễ, chỉ cần publish `packages/*`.

**Nhược điểm / Trade-offs**
- Thêm hạ tầng: bảng outbox, worker gửi webhook, internal API, job đối soát.
- Quyền có thể trễ vài giây sau khi thanh toán. Panel phải có trạng thái "Đang kích hoạt".
- Panel phụ thuộc core API cho dữ liệu job, khách và hoá đơn. Core chậm thì panel chậm.

**Rủi ro & Cách giảm thiểu**
- *Webhook mất hoặc lỗi kéo dài*: retry với backoff, đối soát mỗi đêm, kéo khi cache cũ.
- *Lộ internal API*: chỉ nhận request có ký HMAC hoặc service token, giới hạn theo mạng nội bộ, ghi log.
- *Hai bên lệch kiểu dữ liệu*: mọi payload là zod schema trong `packages/contracts`, có version cho từng loại event.
- *Badge giấy phép còn hiện sau khi hết hạn*: event `document.expired` cộng cache tối đa 15 phút. Có test end-to-end làm điều kiện qua gate của phase 1.

### Phương án B (Thay thế đã cân nhắc): Repo riêng cho website service ngay từ đầu
- **Lý do không chọn:** phải publish và quản lý version cho các package dùng chung ngay từ ngày đầu, chậm khi section và contracts còn thay đổi nhiều. Monorepo với ranh giới chặt cho cùng mức độc lập khi deploy. Có thể tách repo sau.

### Phương án C (Thay thế đã cân nhắc): Business đọc thẳng DB core, hoặc dùng chung một DB
- **Lý do không chọn:** đi ngược yêu cầu tách DB. Core không còn đổi schema tự do được. Một sự cố truy vấn ở business có thể làm chậm app thợ đang dùng ngoài công trình.

### Phương án D (Thay thế đã cân nhắc): Nhét entitlement vào JWT/session, hoặc business tự nghe Stripe webhook
- **Lý do không chọn:** với JWT, đổi gói giữa chừng thì token vẫn mang quyền cũ đến khi hết hạn. Với Stripe webhook, hai nơi cùng diễn giải một subscription nên dễ lệch nhau.

---

## 3. Pre-Decision Human Accessibility & UX Audit

`N/A — Backend/Infra only` cho phần cấu trúc và đồng bộ trong ADR này. Hai điểm chạm UI được xử lý như sau:
- **Trạng thái "Đang kích hoạt" sau khi mua add-on**: thông báo bằng chữ trong vùng `aria-live="polite"`, không chỉ dùng spinner hay màu. Khi xong thì đưa focus về nút "Edit site".
- **Khi core không trả lời và publish bị chặn**: nút Publish chuyển sang disabled kèm dòng chữ giải thích lý do và việc cần làm. Không chỉ làm mờ nút.

Accessibility của từng màn panel và editor sẽ có ADR UI riêng khi bắt đầu dựng giao diện.

---

## 4. Kế hoạch kiểm thử & Xác minh (Verification Plan)
- [ ] Unit test: upsert `entitlements_cache` bỏ qua event có `version` nhỏ hơn hoặc bằng bản đang có. Nhận cùng một event hai lần không đổi kết quả.
- [ ] Integration test core: cập nhật entitlement và ghi outbox nằm trong cùng transaction. Rollback thì không có event.
- [ ] Integration test: chữ ký HMAC sai thì webhook bị từ chối với 401.
- [ ] Test luồng mua: Stripe test mode, từ Checkout đến webhook core, outbox, business, rồi publish được mở khoá.
- [ ] Test giấy tờ hết hạn: badge biến khỏi site publish trong tối đa 15 phút.
- [ ] Test link khách: khi domain active, SMS theo dõi và thanh toán dùng `https://<custom domain>/t/…` và `/pay/…`. Khi domain bị gỡ, link cũ chuyển hướng về địa chỉ nền tảng. Apple Pay chạy trên custom domain.
- [ ] Test core không phản hồi: site vẫn phục vụ, publish và invite bị chặn kèm thông báo rõ ràng.
- [ ] ESLint chặn import chéo giữa `tradie-mate-business/*` và `tradie-mate-api`. CI chỉ deploy service có thay đổi.
- [ ] Type-check, lint và test cho mọi workspace bị ảnh hưởng.

---

## 5. Kết luận duyệt từ con người (Human Sign-off)
- **Quyết định:** `APPROVED`
- **Người duyệt:** `Khang Vo`
- **Ngày duyệt:** `2026-11-28`
- **Ghi chú / Điều kiện kèm theo:** Bốn câu hỏi còn mở đã được chốt:
  1. **Site publish:** build tĩnh từng site (static build per site). Không dùng SSR đọc snapshot. Luật badge 15 phút được bảo đảm bằng rebuild site khi nhận event `document.expired`/`document.checked`, với cache tối đa 15 phút ở tầng CDN.
  2. **API của business:** có `tradie-mate-business/api` **riêng**, tách khỏi `tradie-mate-business/panel`. Framework chưa chốt (Fastify như core, hay khác) — quyết định trong một ADR triển khai riêng khi dựng `tradie-mate-business/api`. `tradie-mate-business/panel` (Next.js) chỉ là UI, gọi `tradie-mate-business/api`.
  3. **Cách business kiểm tra session:** gọi **core session API** (không dùng JWT/JWKS tự verify). `packages/auth` bọc lời gọi này.
  4. **Custom hostname + SSL:** **Cloudflare** (Cloudflare for SaaS custom hostnames).

Cập nhật cấu trúc theo quyết định 2: thêm `tradie-mate-business/api/` bên cạnh `panel/`, `sites/`, `worker/`, `db/`.
