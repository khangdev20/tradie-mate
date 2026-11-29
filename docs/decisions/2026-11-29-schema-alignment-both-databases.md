# ADR-0010: Align và tạo table schema cho cả hai database (expand only, chưa đổi code đọc/ghi)

## Metadata
- **Ngày tạo:** 2026-11-29
- **Trạng thái:** `STATUS: APPROVED` <!-- Giá trị hợp lệ: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Phạm vi ảnh hưởng:** `tradie-mate-api` (chỉ `src/db/schema/*` và một migration mới), `tradie-mate-business/db` (chỉ `src/schema/*` và một migration mới). **Không** chạm route, service, worker, panel, app.
- **Spec liên quan:** `docs/specs/2026-11-29-database-schema-review.md`
- **Phụ thuộc:** ADR-0006, ADR-0007, ADR-0009 (đều APPROVED)

---

## 1. Context & Vấn đề cần giải quyết

Bản schema review (`docs/specs/2026-11-29-database-schema-review.md`) chỉ ra hai database đang lệch nhau:

- **Business DB** khoá mọi dòng theo `org_id`, có composite key `(org_id, site_id)`, có check, enum chữ thường. Nhưng vẫn thiếu cột cho các màn đã thiết kế, và chưa có bảng nào chứa dữ liệu thật.
- **Core DB** khoá theo `tradie_id`, không có profile hay org cho thợ làm một mình, không có quotes, expenses, time entries, ledger tiền, audit log hay idempotency key. Enum viết hoa, có cột `text` thay cho số.

Spec đề xuất 10 bước migration (C1–C7, B1–B3). Mỗi bước gồm cả đổi schema lẫn backfill, chuyển code đọc và dọn dẹp. ADR này **chỉ làm phần đầu tiên của tất cả các bước: phần "expand"**. Tạo đủ bảng và cột mới cho cả hai bên, theo cùng một bộ quy ước, sao cho:

1. Hai bên thống nhất tên, kiểu và khoá **trước khi** viết bất kỳ route nào dùng tới chúng.
2. Code hiện tại vẫn chạy y nguyên: không cột cũ nào bị đổi kiểu, xoá hay thành `not null`.
3. Các ADR sau (backfill, chuyển đọc, payment flow, insights) chỉ còn việc dùng bảng có sẵn. Không ADR nào phải tự thiết kế schema riêng nữa.

**Không nằm trong ADR này:** backfill dữ liệu; tạo org cá nhân cho từng thợ; chuyển query sang `org_id`; RLS; partition các bảng cũ (`location_pings`, `analytics_events`, `raw_webhooks`, `outbox`); đổi enum viết hoa của bảng cũ; sửa luồng thanh toán (Stripe connected account, ledger); xoá cột cũ. Mỗi việc này cần ADR riêng.

---

## 2. Phương án đề xuất & Trade-offs

### Phương án A (Đề xuất): Một ADR, hai migration expand-only, một bộ quy ước chung

#### 2.1. Quy ước chung cho cả hai database

Ghi vào `tradie-mate-api/src/db/README.md` và `tradie-mate-business/db/README.md` (cùng nội dung):

| Mục | Quy ước |
|---|---|
| Khoá chính | `uuid`. Bảng thường: `gen_random_uuid()`. Bảng lớn chỉ ghi thêm (`audit_log`, `payment_ledger`, `traffic_events`): UUID v7 sinh ở app để insert theo thứ tự |
| Tenant | Mọi bảng mới có `org_id uuid not null` và `unique (org_id, id)`. Bảng con tham chiếu cha bằng composite FK `(org_id, parent_id)` |
| Người làm | Cột ai làm dùng `profile_id`, không bao giờ dùng account id |
| Enum | Chữ thường. Dùng `pgEnum` khi tập giá trị cố định; dùng `text` + `check` khi tập giá trị sẽ thêm dần (`provider`, `method`, `source`) |
| Chữ | `text` + `check` độ dài/định dạng, không dùng `varchar(n)`. Số điện thoại lưu dạng E.164 |
| Tiền | `integer` cents cho một khoản; `bigint` cho tổng. Có `currency text not null default 'AUD'` cạnh số tiền có thể ra ngoài Úc |
| Thời gian | `timestamptz` cho thời điểm. `date` theo múi giờ của org cho ngày |
| JSON | Chỉ `jsonb` |
| `updated_at` | Trigger `set_updated_at()` dùng chung, không dựa vào `$onUpdate` của Drizzle |
| Tên | `<table>_<cols>_idx`, `<table>_<cols>_key`, `<table>_<col>_check`, `<table>_<target>_fk` |
| Giữa hai DB | `org_id` của business = `organisations.id` của core. Không có FK xuyên DB; dữ liệu đi qua outbox/event như ADR-0007 |

#### 2.2. Core: migration `0008_schema_alignment_expand.sql` (App API)

**Đổi tên org (chốt open question 1).** Đổi `tradie_groups` thành `organisations` ngay trong migration này. Đồng thời tạo một view `tradie_groups` đơn giản (Postgres tự cho ghi qua view loại này) để giữ trong một release, phòng có SQL thô nào còn dùng tên cũ. Trong Drizzle, `pgTable('organisations', …)` vẫn export dưới tên `tradieGroups` làm alias, nên không route nào phải sửa. View sẽ bị xoá ở ADR chuyển đọc.

**Cột mới trên bảng cũ.** Tất cả đều cho phép null hoặc có default, nên code cũ không bị ảnh hưởng.

| Bảng | Thêm |
|---|---|
| `organisations` | `kind` (`personal`, `business`), `timezone text default 'Australia/Brisbane'`, `abn`, `gst_registered boolean default false`, `seat_limit integer` (cột text `max_members` giữ nguyên tới bước contract) |
| `customers`, `jobs`, `invoices`, `reviews`, `payouts`, `payment_events`, `notifications`, `earnings_summaries`, `parts_library_items` | `org_id uuid null` + index `(org_id, created_at)` hoặc theo query chính của bảng, + `unique (org_id, id)` (null không vi phạm unique, nên thêm ngay được) |
| `jobs` | `assigned_profile_id`, `job_type_id`, `quoted_minutes`, `callback_of_job_id` |
| `invoices` | `gst_registered_at_issue boolean`, `locked_at timestamptz` |
| `invoice_items` | `gst_cents`, `gst_free boolean default false`, `cost_cents`, `kind` (`labour`, `material`, `call_out`) |
| `reviews` | FK `job_id` → `jobs` thêm dạng `not valid` (chưa kiểm dòng cũ), `check (rating between 1 and 5) not valid`, `source` |
| `raw_webhooks` | `attempts_count integer default 0`, `unique (provider, event_id)`. **Điều kiện:** chạy query đếm trùng trước; còn dòng trùng thì tách phần unique sang ADR payment |

**Bảng mới.** Tất cả đều rỗng; chưa có code nào đọc hay ghi.

| Nhóm | Bảng | Cột chính |
|---|---|---|
| Profile | `profiles` | `org_id`, `account_id` (→ `tradies.id`), `role` (`owner`, `manager`, `tradie`), `display_name`, `phone`, `cost_rate_cents`, `status` (`invited`, `active`, `removed`), `removed_at`. Unique `(org_id, account_id)`, `(org_id, id)` |
| | `profile_document_shares` | `org_id`, `profile_id`, `document_id` (→ `trade_documents`) |
| | `account_busy_times` | `account_id`, `starts_at`, `ends_at`, `source_org_id` (không chứa chi tiết job) |
| Quotes | `quotes`, `quote_items`, `quote_events` | `status`, `total_cents`, `gst_cents`, `valid_until`, `link_token` unique; event `kind`, `at`, `reason` |
| Công việc | `job_types` | `org_id`, `name`, `repeat_every_days`. Unique `(org_id, name)` |
| | `job_time_entries` | `org_id`, `job_id`, `profile_id`, `kind` (`driving`, `on_site`), `started_at`, `ended_at` |
| | `job_media` | `org_id`, `job_id`, `file_key`, `kind` (`before`, `after`, `receipt`), `show_on_site` |
| | `service_reminders` | `org_id`, `customer_id`, `job_type_id`, `due_on`, `sent_at`, `booked_job_id` |
| Tiền vào/ra | `expenses` | `org_id`, `supplier`, `amount_cents`, `gst_cents`, `spent_on date`, `job_id`, `receipt_file` |
| | `payment_provider_accounts` | `org_id`, `provider` (text + check: `stripe`), `external_account_id`, `status`, `capabilities text[]`, `is_default`. Unique `(provider, external_account_id)`, `(org_id, id)` |
| | `payment_attempts` | `org_id`, `invoice_id`, `provider_account_id`, `provider`, `external_id`, `amount_cents`, `currency`, `method`, `status`, `request_id`. Composite FK tới `invoices (org_id, id)` và `payment_provider_accounts (org_id, id)`. Unique `(provider, external_id)`. Partial unique `(invoice_id) where status in ('created','processing')` |
| | `payment_ledger` | `org_id`, `kind` (`charge`, `refund`, `dispute`, `dispute_won`, `cash`, `adjustment`), `amount_cents` có dấu, `gst_cents`, `fee_cents`, `currency`, `provider`, `external_id`, `attempt_id`, `invoice_id`, `recorded_by_profile_id`, `request_id`, `provider_data jsonb`. Unique `(provider, external_id)`. Không cấp quyền update/delete |
| | `invoice_revisions` | `org_id`, `invoice_id`, `revision`, `snapshot jsonb`, `business_name`, `abn`, `gst_registered`, `sent_at`. Unique `(invoice_id, revision)` |
| | `reconciliation_issues` | `org_id`, `provider`, `external_id`, `kind`, `detail jsonb`, `raised_at`, `resolved_at`, `resolved_by_profile_id` |
| Mua bán của TradieMate | `purchases` | `org_id`, `kind` (`template`), `item_id`, `amount_cents`, `gst_cents`, `provider`, `external_id`, `refunded_at` |
| | `org_subscriptions` | `org_id` unique, `plan`, `seats`, `provider`, `external_id`, `status`, `current_period_end` |
| Audit | `audit_log` | `at`, `org_id`, `account_id`, `profile_id`, `action`, `entity`, `entity_id`, `changes jsonb`, `request_id`, `source`, `ip_hash`. Partition theo tháng trên `at`, tạo trước 3 tháng. Chỉ cấp quyền insert/select |
| | `idempotency_keys` | `scope`, `key`, `request_hash`, `status`, `response jsonb`, `created_at`, `expires_at`. Unique `(scope, key)` |

Kèm theo: function `set_updated_at()` gắn vào mọi bảng mới có `updated_at`; trigger chặn update/delete trên `audit_log` và `payment_ledger`. **Chưa** gắn trigger chặn trạng thái đi lùi trên `invoices`, vì code hiện tại có thể đang chuyển ngược; việc đó để ADR payment.

#### 2.3. Business: migration `0001_schema_alignment.sql` (Business API)

Business DB chưa có dữ liệu thật (ADR-0009), nên ở đây được sửa thẳng, không cần làm qua các bước expand/contract.

| Bảng | Thay đổi |
|---|---|
| `sites` | Bỏ `unique(org_id)` (một site mỗi org vẫn giữ như luật trong app). Thêm `check` cho slug (chữ thường, 3–63 ký tự, chữ/số/gạch ngang), `draft_revision integer default 0`, trạng thái `suspended`, `archived` |
| `site_versions` | Trạng thái build: `queued`, `building`, `succeeded`, `failed`. Thêm `queued_at`, `built_at`, `published_at`, `published_by_profile_id` |
| `site_assets` | `kind` thành enum (`photo`, `logo`, `document`). Thêm `alt_text`, `content_type`, `sha256` (unique theo site), `deleted_at` |
| `custom_domains` | `check (hostname = lower(hostname))`. Thêm `verification_token`, `last_checked_at`, `verified_at`, `error_code`, `ssl_status`, `apple_pay_registered_at`, `is_primary`, trạng thái `removed`. Unique hostname chỉ tính trên domain còn hoạt động |
| `enquiries` | Trạng thái thành enum (`new`, `replied`, `quoted`, `booked`, `closed`, `spam`). Thêm `email`, `preferred_time`, `source`, `page_path`, `customer_id`, `replied_at`, `closed_reason`, `redacted_at`. Index `(org_id, status, created_at desc)` |
| `traffic_daily` | Thêm `page_views`, `unique_visitors`, `quote_requests`, `bookings`, `paid_online_cents`. `source` thành text + check có giá trị `other`. `day` hiểu là ngày theo giờ địa phương của org |
| `event_inbox` | Thêm `received_at`, `applied_at`, `error` |
| `templates` | Thêm `price_cents`, `currency`, tier `premium`, `preset_version`, `sort_order`. `trades` đổi từ jsonb sang `text[]`, có index GIN |
| Bảng mới | `site_slugs`, `enquiry_photos`, `domain_checks`, `traffic_events` (partition theo tháng), `org_daily_facts` (khoá `(org_id, day, job_type_id)`), `digest_sends`, `audit_log`, `idempotency_keys` (cùng định nghĩa với core). `site_activity_log` là view đọc từ `audit_log` |
| Chung | `set_updated_at()` trên mọi bảng; bỏ `$onUpdate` trong `columns.ts` |

**Ưu điểm**
- Một lần review cho toàn bộ tên, kiểu và khoá của cả hai bên. Các ADR sau không còn phải tranh luận lại schema.
- Không rủi ro cho người dùng hiện tại: core chỉ được thêm, không có gì bị đổi nghĩa.
- Panel và API business viết được type và contract ngay từ bảng thật.

**Nhược điểm / Trade-offs**
- Nhiều bảng core sẽ rỗng một thời gian. Nếu thiết kế sai thì vẫn sửa được thoải mái tới khi có code đầu tiên ghi vào, nhưng phải nhớ là chúng chưa được dùng.
- Migration core lớn: khoảng 20 bảng mới và cột mới trên 10 bảng.
- Đổi tên `tradie_groups` kèm view tạm thời tạo thêm một thứ phải dọn sau.

**Rủi ro & Cách giảm thiểu**

| Rủi ro | Giảm thiểu |
|---|---|
| Migration khoá bảng lớn | Index tạo `concurrently` (tách khỏi transaction); FK/check thêm dạng `not valid`; không backfill |
| `unique (provider, event_id)` lỗi do dữ liệu trùng | Đếm trùng trước; nếu còn trùng thì bỏ phần này khỏi migration |
| Code cũ đọc tên `tradie_groups` qua SQL thô | View tạm thời; grep `tradie_groups` trong toàn repo trước khi merge |
| Bảng rỗng bị hiểu là "đã xong tính năng" | Mỗi bảng có comment `-- ADR-0010: expand only, no reader yet` |

### Phương án B (Thay thế đã cân nhắc): Mỗi bước C1–C7 / B1–B3 tự tạo bảng khi tới lượt
- **Lý do không chọn:** mỗi ADR sẽ tự quyết schema riêng, dễ lệch quy ước giữa hai bên. Chính chuyện lệch quy ước này là thứ bản review đã phải chỉ ra. Tách expand ra trước còn giúp code panel và app viết song song được.

### Phương án C (Thay thế đã cân nhắc): Làm luôn backfill và chuyển đọc trong cùng ADR
- **Lý do không chọn:** đụng dữ liệu thật và mọi route core cùng lúc, rủi ro cao và khó duyệt. Yêu cầu lần này chỉ là align và tạo schema.

---

## 3. Pre-Decision Human Accessibility & UX Audit

`N/A — Backend/Infra only`: ADR chỉ thêm bảng và cột. Không màn hình, route hay hành vi người dùng nào thay đổi.

---

## 4. Kế hoạch kiểm thử & Xác minh (Verification Plan)
- [ ] `drizzle-kit generate` ở cả hai workspace ra đúng một migration mới; sửa tay chỉ cho partition, trigger, view và `concurrently`.
- [ ] Chạy migration trên database rỗng ở cả hai bên, rồi `drizzle-kit check` không báo lệch.
- [ ] Chạy migration core trên bản sao staging: số dòng mọi bảng cũ không đổi; thời gian migrate được ghi lại.
- [ ] `tradie-mate-api`: `npm run type-check` và `npm test` pass **mà không sửa test nào**. Đây là bằng chứng code cũ không bị ảnh hưởng.
- [ ] `tradie-mate-business`: type-check, test của `db`, `api`, `worker` pass.
- [ ] Kiểm tra bằng SQL: insert `payment_attempts` với `provider_account_id` thuộc org khác bị FK từ chối; insert hai attempt `created` cho cùng một invoice bị từ chối; update/delete `audit_log` bị từ chối.
- [ ] Grep `tradie_groups` trong repo: chỉ còn trong schema alias và migration.

---

## 5. Kết luận duyệt từ con người (Human Sign-off)
- **Quyết định:** `APPROVED`
- **Người duyệt:** Khang Vo
- **Ngày duyệt:** 2026-11-29
- **Ghi chú / Điều kiện kèm theo:** Duyệt theo 3 đề xuất mặc định:
  1. Đổi tên `tradie_groups` thành `organisations`, kèm view tạm thời; điều kiện: migration này **không** đổi tên cột nào của bảng (view chỉ ghi được khi cột giữ nguyên).
  2. Giữ `tradies` làm bảng account, không đổi tên ở bước này.
  3. Role của profile là `owner`, `manager`, `tradie`; bước backfill (ADR sau) map từ `OWNER`, `ADMIN`, `MEMBER`.
- **Việc dời sang ADR sau (ghi nhận khi duyệt):** thứ tự xoá/ẩn danh dữ liệu khi sự kiện `account.deleted` tới (account nhiều profile ở nhiều org: job cũ của org khác phải giữ, ẩn danh, không xoá theo account) — thuộc ADR xoá dữ liệu, không nằm trong expand-only này.
