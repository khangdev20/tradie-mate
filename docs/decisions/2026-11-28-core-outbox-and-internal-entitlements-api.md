# ADR-0007: Core thêm bảng outbox, worker gửi webhook ký HMAC, và internal API đọc entitlement cho business service

## Metadata
- **Ngày tạo:** 2026-11-28
- **Trạng thái:** `STATUS: APPROVED` <!-- Giá trị hợp lệ: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Phạm vi ảnh hưởng:** `tradie-mate-api` (schema `outbox` mới, service outbox, queue `outbox-dispatch` trong `src/queues/worker.ts`, route `/internal/orgs/:id/entitlements`, chỗ `upsertTradieSubscription` + các điểm phát event), `packages/contracts` (dùng lại event + HMAC đã có), một migration Drizzle mới. **Không chạm** `tradie-mate-business/*` (bên nhận đã có khung từ ADR-0006), `tradie-mate-web`, `tradie-mate-app`.
- **Spec liên quan:** `docs/specs/2026-11-28-business-website-and-panel.md` (mục Entitlement sync) và `docs/decisions/2026-11-28-business-website-service-architecture.md` (ADR-0006, APPROVED) — ADR này triển khai **phía core** của cơ chế đã chốt ở ADR-0006.

---

## 1. Context & Vấn đề cần giải quyết

ADR-0006 đã chốt: website/business service là service riêng, DB riêng, và đồng bộ entitlement **một chiều** từ core qua **outbox + webhook ký HMAC**, cộng một **internal API** để business kéo entitlement khi cache trống/cũ. ADR-0006 mới dựng khung bên nhận (`packages/contracts`, `tradie-mate-business/worker`, `entitlements_cache`). ADR này làm **phía gửi trong core**.

Hiện trạng core liên quan:
- Entitlement gắn theo **`tradieId`** (`src/services/entitlement.service.ts`, bảng `tradie_subscriptions`, `plan_entitlements`, `entitlement_overrides`). **Core chưa có `org_id` thống nhất.** Tầng tổ chức hiện có là `tradie_groups` (`src/db/schema/teams.ts`): một `tradieGroups.id` + owner là một tradie.
- Stripe webhook vào ở `src/routes/webhooks/stripe.ts` và `stripe-billing.ts`, gọi `upsertTradieSubscription()` (`src/services/billing-webhook.service.ts`). Hàm này cập nhật `tradie_subscriptions` **ngoài transaction**.
- Đã có mẫu **inbox** cho webhook đến (`src/services/webhook-inbox.service.ts`, bảng `raw_webhooks`) và một bộ ký/kiểm HMAC (`WebhookSignatureVerifier`). `packages/contracts` cũng đã có `signPayload`/`verifySignature` và zod event.
- Worker nền là BullMQ một tiến trình (`src/queues/worker.ts`), đăng ký repeatable job bằng `upsertJobScheduler` (đã có `licence-schedule`, `webhook-replay`).
- Migration qua `drizzle-kit`, dùng `DIRECT_DATABASE_URL`.

Vấn đề cần quyết:
1. `org_id` trong event `entitlements.changed {org_id}` ánh xạ vào gì của core?
2. Ghi outbox **trong cùng transaction** với thay đổi dữ liệu ở đâu, khi `upsertTradieSubscription` đang chạy ngoài transaction?
3. Worker gửi webhook, retry và bảo đảm "đến trễ được, mất thì không" như thế nào?
4. Internal API bảo vệ ra sao?

---

## 2. Phương án đề xuất & Trade-offs

### Phương án A (Đề xuất): Bảng `outbox` ghi cùng transaction, queue `outbox-dispatch` gửi webhook ký HMAC có backoff, internal API bảo vệ bằng service token + HMAC

**Mô tả kỹ thuật**

**(a) `org_id` = `tradie_groups.id`, với "solo = group ngầm".**
Core thống nhất khái niệm tổ chức quanh `tradie_groups`. Mỗi tradie khi cần (mua add-on/Business) có đúng một `tradie_groups` sở hữu bởi chính họ; solo một mình vẫn là một group một thành viên. `org_id` trong mọi event = `tradie_groups.id`. Entitlement vẫn tính theo `tradieId` của owner ở phase này (không đổi `entitlement.service.ts`); hàm `resolveOrgEntitlements(orgId)` map owner → `getEffectiveEntitlements(ownerTradieId)` rồi phẳng hoá thành `flags`. Khi Business per-seat xuất hiện, chỉ `resolveOrgEntitlements` đổi, event contract giữ nguyên.
> Không tạo bảng `organisations` mới ở ADR này để tránh refactor lớn xuyên core. Ghi rõ đây là bước đệm; bảng org đầy đủ là một ADR riêng nếu/khi Business per-seat cần.

**(b) Bảng `outbox` (migration Drizzle mới), ghi trong cùng transaction.**

```ts
// src/db/schema/outbox.ts
export const outboxStatusEnum = pgEnum('outbox_status', ['pending', 'sent', 'failed'])

export const outbox = pgTable('outbox', {
  id:          uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  orgId:       uuid('org_id').notNull(),
  type:        varchar('type', { length: 80 }).notNull(),   // khớp EVENT_TYPES trong @tradiemate/contracts
  version:     integer('version').notNull(),                // monotonic theo org
  payload:     jsonb('payload').notNull(),                  // CoreEvent đã validate bằng zod
  status:      outboxStatusEnum('status').default('pending').notNull(),
  attempts:    integer('attempts').default(0).notNull(),
  lastError:   text('last_error'),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).default(sql`now()`).notNull(),
  createdAt:   timestamp('created_at', { withTimezone: true }).default(sql`now()`).notNull(),
  sentAt:      timestamp('sent_at', { withTimezone: true }),
}, (t) => [
  index('outbox_dispatch_idx').on(t.status, t.nextAttemptAt),
  unique('outbox_org_version_type_idx').on(t.orgId, t.version, t.type),
])
```

- Một bảng `org_versions (org_id pk, version int)` giữ version monotonic theo org. `OutboxService.emit(tx, {orgId, type, payloadBuilder})` tăng version trong cùng `tx` rồi chèn outbox.
- `upsertTradieSubscription` được bọc trong `db.transaction(async (tx) => { ...cập nhật tradie_subscriptions...; await OutboxService.emit(tx, {orgId, type:'entitlements.changed', ...}) })`. Rollback transaction thì không có event — "mất thì không, đến trễ được".
- Các điểm phát event khác dùng chung `OutboxService.emit`: `document.checked`/`document.expired` (worker OCR + licence-schedule), `member.added`/`member.removed` (teams), `review.added` (reviews), `account.deleted` (xoá tài khoản). ADR này **chỉ bắt buộc** nối `entitlements.changed`; các event còn lại nối dần theo phase, nhưng `OutboxService` và schema phải sẵn cho tất cả.

**(c) Queue `outbox-dispatch` trong `src/queues/worker.ts`.**
- Thêm một repeatable job (như `webhook-replay`), chu kỳ ~10s: lấy batch `status='pending' AND next_attempt_at <= now()` theo `createdAt`, với mỗi row:
  - Dựng body JSON, ký bằng `signPayload(body, OUTBOX_WEBHOOK_SECRET)` (`@tradiemate/contracts`), POST tới `BUSINESS_WEBHOOK_URL` kèm header `X-TradieMate-Signature`.
  - 2xx → `status='sent', sentAt=now()`. Lỗi → `attempts++`, `nextAttemptAt = now() + backoff(attempts)` (ví dụ 10s,30s,2m,10m,1h, trần 6h), `lastError`. Không có trần số lần (giữ `pending`) để "không mất"; sau N lần log cảnh báo nhưng vẫn retry.
- Đối soát mỗi đêm (phía business gọi sang) dùng cùng dữ liệu `org_versions`; ADR này cung cấp endpoint đọc, logic đối soát nằm ở business worker (ADR-0006).

**(d) Internal API `GET /internal/orgs/:id/entitlements`.**
- Plugin Fastify mới, prefix `/internal`, **không** dùng middleware auth người dùng. Bảo vệ hai lớp:
  1. Header `Authorization: Bearer <INTERNAL_SERVICE_TOKEN>` so khớp hằng-thời-gian.
  2. (Tuỳ chọn bật qua env) chỉ cho IP/CIDR nội bộ.
- Trả `{ orgId, version, flags }` từ `resolveOrgEntitlements(orgId)` + `org_versions.version`. 404 nếu org không tồn tại. Rate-limit cơ bản.
- Thêm env bắt buộc (Zod ở `src/config/env.ts`): `OUTBOX_WEBHOOK_SECRET` (>=32 ký tự), `BUSINESS_WEBHOOK_URL` (url), `INTERNAL_SERVICE_TOKEN` (>=32 ký tự). Thêm vào `.env.example`.

**Ưu điểm**
- Atomic: thay đổi dữ liệu và event nằm một transaction → không bao giờ lệch.
- Dùng lại hạ tầng sẵn có: BullMQ repeatable, mẫu inbox, HMAC trong `packages/contracts`. Ít bề mặt mới.
- Không refactor entitlement core; `org_id` là bước đệm rõ ràng, contract ổn định cho business.
- Idempotent + version monotonic ở cả hai phía: gửi lại/đến sai thứ tự đều vô hại.

**Nhược điểm / Trade-offs**
- `org_id = group id` là tạm; Business per-seat sau này cần ADR bảng org thật.
- Polling queue 10s thêm tải DB nhỏ; chấp nhận được, có index `(status, next_attempt_at)`.
- Bọc `upsertTradieSubscription` trong transaction đổi chữ ký gọi (truyền `tx`); phải sửa 4 call site ở hai route Stripe.

**Rủi ro & Cách giảm thiểu**
- *Internal API lộ entitlement*: service token + so khớp hằng thời gian + IP allowlist tuỳ chọn + rate-limit + log. Không trả PII, chỉ flags.
- *Webhook gửi mãi không thành công*: backoff có trần, giữ `pending` để không mất, cảnh báo sau N lần, đối soát đêm bắt phần lệch.
- *Version đua nhau*: tăng version trong cùng transaction + unique `(org_id, version, type)` chặn trùng.
- *Secret cấu hình sai*: Zod validate env lúc khởi động, process thoát nếu thiếu/sai (đúng mẫu `env.ts` hiện có).

### Phương án B (Thay thế đã cân nhắc): Business tự nghe Stripe webhook, bỏ outbox
- **Lý do không chọn:** ADR-0006 đã loại — hai nơi cùng diễn giải một subscription dễ lệch; core mất vai trò nguồn sự thật duy nhất.

### Phương án C (Thay thế đã cân nhắc): Tạo bảng `organisations` đầy đủ ngay bây giờ
- **Lý do không chọn:** refactor xuyên suốt entitlement/teams/subscriptions, rủi ro cao, ngoài phạm vi "thêm outbox + internal API". Dùng `tradie_groups.id` làm `org_id` cho cùng kết quả ở phase này, để dành bảng org cho ADR riêng khi per-seat cần.

### Phương án D (Thay thế đã cân nhắc): Gọi webhook business ngay trong request Stripe (không queue)
- **Lý do không chọn:** request Stripe sẽ phụ thuộc business sống/chết; chậm hoặc lỗi mạng làm hỏng xử lý billing. Outbox + queue tách hai mối lo.

---

## 3. Pre-Decision Human Accessibility & UX Audit

`N/A — Backend/Infra only`. ADR này chỉ thêm schema, service, queue và một internal API; không có giao diện hay tương tác người dùng. Điểm chạm UI của luồng mua add-on ("Đang kích hoạt") đã được xử lý trong ADR-0006 mục 3, không lặp lại ở đây.

---

## 4. Kế hoạch kiểm thử & Xác minh (Verification Plan)
- [ ] Unit: `OutboxService.emit` tăng version đúng, chèn payload hợp lệ zod (`@tradiemate/contracts`).
- [ ] Integration: cập nhật subscription + ghi outbox trong **cùng transaction**; ép lỗi giữa chừng → rollback → không có outbox row (atomicity).
- [ ] Integration: queue `outbox-dispatch` gửi, nhận 2xx → `sent`; nhận 5xx → `attempts++`, `next_attempt_at` lùi theo backoff; không mất row.
- [ ] Integration: `GET /internal/orgs/:id/entitlements` — thiếu/sai token → 401; token đúng → `{orgId, version, flags}`; org không có → 404.
- [ ] Idempotency: cùng (org, version, type) không chèn trùng (unique constraint).
- [ ] `npm run type-check` và `npm test` (vitest) ở `tradie-mate-api` xanh. Build `@tradiemate/contracts` trước để resolve types.
- [ ] Migration chạy sạch: `npm run db:migrate` với `DIRECT_DATABASE_URL`; kiểm `outbox` + `org_versions` tạo đúng.
- [ ] `.env.example` cập nhật ba biến mới; `env.ts` Zod chặn khi thiếu.

---

## 5. Kết luận duyệt từ con người (Human Sign-off)
- **Quyết định:** `APPROVED`
- **Người duyệt:** `Khang Vo`
- **Ngày duyệt:** `2026-11-28`
- **Ghi chú / Điều kiện kèm theo:** Đã chốt khi duyệt:
  1. **Dùng `tradie_groups.id` làm `org_id`** (bước đệm, Phương án A). Bảng `organisations` thật để dành ADR riêng khi Business per-seat cần.
  2. Phase này **chỉ nối event `entitlements.changed`**; các event khác (`document.*`, `member.*`, `review.added`, `account.deleted`) nối sau nhưng `OutboxService` + schema sẵn cho tất cả.
  3. Bảo vệ internal API bằng **service token + HMAC** (bắt buộc), IP allowlist tuỳ chọn qua env.
