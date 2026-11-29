# ADR-0011: Sửa ADR-0010 trước khi chạy: an toàn migration, partition, phạm vi code business và bản nháp chưa duyệt

## Metadata
- **Ngày tạo:** 2026-11-29
- **Trạng thái:** `STATUS: APPROVED` <!-- Giá trị hợp lệ: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Phạm vi ảnh hưởng:** `tradie-mate-api` (`src/db/schema/*`, migration `0008`), `tradie-mate-business/db` (schema, seed, migration `0001`), `tradie-mate-business/worker`, `tradie-mate-business/api` (test), `tradie-mate-business/panel` (type), `scripts/` (một script kiểm tra migration)
- **Spec liên quan:** `docs/specs/2026-11-29-database-schema-review.md`
- **Sửa đổi cho:** ADR-0010 (`2026-11-29-schema-alignment-both-databases.md`). Duyệt hai ADR cùng lúc; chỗ nào hai bản nói khác nhau thì theo ADR này.

---

## 1. Context & Vấn đề cần giải quyết

Rà lại ADR-0010 với repo thì thấy 7 chỗ chưa đúng, cộng một việc về quy trình:

**Quy trình.** Code schema đã được viết **trước khi** ADR-0010 được duyệt. Tất cả còn nằm trong working tree, chưa commit và chưa generate migration:

| Workspace | File |
|---|---|
| `tradie-mate-api/src/db/schema` | Sửa: `customers`, `financials`, `index`, `invoices`, `jobs`, `notifications`, `outbox`, `parts`, `reviews`, `teams`, `webhooks`. Mới: `audit`, `job-operations`, `job-types`, `org-payments`, `profiles`, `quotes` |
| `tradie-mate-business/db/src` | Sửa: `schema/columns`, `custom-domains`, `enquiries`, `event-inbox`, `site-assets`, `sites`, `templates`, `traffic-daily`, `seed/templates` |

Phần lớn bản nháp khớp với ADR-0010. Vài chỗ đi xa hơn ADR, ví dụ check ABN 11 số trên `organisations`. Cũng có chỗ vá tạm: `mapToDriverValue` đổi `'live'` thành `'succeeded'` cho `site_versions`.

**7 chỗ ADR-0010 sai hoặc thiếu:**

1. Đổi tên `tradie_groups` qua `drizzle-kit generate` có thể sinh ra `DROP TABLE` nếu chọn nhầm trong câu hỏi đổi tên của drizzle-kit.
2. View tương thích `tradie_groups` là thừa: grep không thấy SQL thô nào dùng tên cũ, chỉ có comment và tên constraint.
3. `CREATE INDEX CONCURRENTLY` không chạy được, vì `drizzle-kit migrate` bọc migration trong transaction.
4. Với bảng partition, Postgres bắt PK và mọi unique phải chứa cột partition, trái với quy ước `unique (org_id, id)`. Thêm nữa, "tạo trước 3 tháng" mà không có job tạo tiếp thì sau 3 tháng mọi insert sẽ lỗi.
5. Câu "không chạm code" sai với phía business: worker, seed, test và type ở panel vẫn dùng `'live'` cho build status.
6. ADR-0010 tả sai FK composite. Vì `payment_attempts.org_id` là `not null`, FK `(org_id, invoice_id)` → `invoices (org_id, id)` **được kiểm tra đầy đủ**. Hệ quả: invoice chưa có `org_id` thì không tạo được attempt nào. Như vậy là an toàn, vì chưa có code nào ghi vào bảng này trước khi backfill.
7. Bỏ `$onUpdate` khỏi `columns.ts` mà trigger chưa có trong cùng migration thì `updated_at` sẽ không còn được cập nhật.

Ngoài ra còn một phụ thuộc chưa ghi: thợ làm một mình chưa có org cho tới bước backfill. Business service vì vậy chưa nhận họ được.

---

## 2. Phương án đề xuất & Trade-offs

### Phương án A (Đề xuất): Giữ bản nháp, sửa theo 9 quyết định dưới đây, rồi mới generate migration

| # | Quyết định | Áp dụng thế nào |
|---|---|---|
| D1 | **Bản nháp chưa duyệt** | Chuyển toàn bộ thay đổi trong working tree sang nhánh `schema/adr-0010-0011`, không commit lên nhánh chính. Chưa chạy `drizzle-kit generate` cho tới khi hai ADR được duyệt. Sau khi duyệt, review bản nháp theo bảng ở mục 2.1 |
| D2 | **Chặn migration phá dữ liệu** | Thêm `scripts/check-migration-safety.mjs`, chạy trong CI trên mọi file `drizzle/*.sql` mới. Script fail khi gặp `DROP TABLE`, `DROP COLUMN`, `ALTER COLUMN … TYPE`, `SET NOT NULL`, trừ dòng có comment `-- allow: ADR-xxxx`. Với `0008`, kiểm thêm là có `ALTER TABLE "tradie_groups" RENAME TO "organisations"` |
| D3 | **Bỏ view `tradie_groups`** | Chỉ giữ alias `export const tradieGroups = organisations` trong Drizzle. Tên constraint cũ (`tradie_groups_owner_id_tradies_id_fk`, …) giữ nguyên để migration không phải drop rồi tạo lại |
| D4 | **Index trên bảng cũ** | Trước khi migrate, đếm số dòng các bảng được thêm index trên production. Dưới 1 triệu dòng thì dùng `CREATE INDEX` thường trong migration. Từ 1 triệu dòng trở lên thì index đó chuyển sang `drizzle/post/0008_indexes.sql`, chạy riêng bằng `psql` ngoài transaction, có `IF NOT EXISTS` để chạy lại được. FK và check trên bảng cũ vẫn thêm dạng `not valid` |
| D5 | **Bảng partition** (`audit_log` ở cả hai DB, `traffic_events` ở business) | Được miễn quy ước `unique (org_id, id)`; PK là `(id, at)` và unique là `(org_id, id, at)`, như bản nháp đang làm. Migration viết SQL tay: `partition by range (at)`, tạo partition tháng hiện tại và 2 tháng tới, **cộng một partition `default`** để insert không bao giờ lỗi. Function `ensure_monthly_partitions(table, months_ahead)` nằm trong migration. Job gọi function này hằng tháng thuộc ADR đầu tiên ghi vào bảng; ADR đó phải chuyển dòng đang nằm trong `default` về đúng partition |
| D6 | **Code business được sửa trong phạm vi này** | Worker ghi `'succeeded'` thay `'live'` cho build status. Bỏ `mapToDriverValue` và kiểu union `\| 'live'` trong `sites.ts`. Sửa seed `templates.ts` và test `publish.test.ts` theo cột mới (`trades` dạng `text[]`, `price_cents`, `preset_version`). Type ở panel giữ nguyên, vì `sites.status` vẫn có `live`. Migration đổi enum bằng `ALTER TYPE site_build_status RENAME VALUE 'live' TO 'succeeded'`, nên các dòng sẵn có trên staging đổi theo mà không phải update |
| D7 | **Sửa mô tả FK** | Thay câu trong ADR-0010: FK composite của `payment_attempts` được kiểm tra đầy đủ ngay; invoice chưa có `org_id` thì không nhận attempt. Thêm test SQL cho đúng hành vi này |
| D8 | **`updated_at`** | Function `set_updated_at()` và trigger cho mọi bảng có `updated_at` (cũ và mới, ở cả hai DB) nằm **cùng migration** với việc bỏ `$onUpdate` |
| D9 | **Phụ thuộc org của thợ làm một mình** | Ghi rõ: tới khi ADR backfill tạo org cá nhân cho mọi thợ, business chỉ phục vụ thợ đã có `tradie_groups`/`organisations`. Panel chưa mở cho thợ làm một mình |

#### 2.1. Review bản nháp sau khi duyệt

| Mục trong bản nháp | Xử lý |
|---|---|
| Check ABN `^[0-9]{11}$` trên `organisations` | Giữ: lưu ABN dạng 11 chữ số, app tự bỏ dấu cách trước khi lưu. Thêm `not valid` để không kiểm lại dòng cũ |
| `mapToDriverValue` cho `'live'` | Bỏ (D6) |
| `audit_log` PK `(id, at)` | Giữ (D5) |
| `payment_attempts` / `payment_provider_accounts` chỉ cho `provider = 'stripe'` | Giữ; thêm provider mới bằng migration sửa check, như spec đã ghi |
| `idempotency_keys` có `org_id not null` | Đổi thành cho phép null: offline sync và webhook có thể chưa biết org. Scope lúc đó phải chứa account hoặc provider |
| Mọi thứ khác | So từng bảng với bảng trong ADR-0010 mục 2.2 và 2.3. Chỗ nào lệch thì sửa theo ADR hoặc ghi vào phần sign-off |

**Ưu điểm**
- Không bỏ phí phần nháp đã khớp phần lớn với ADR-0010.
- Thêm một chốt chặn tự động (D2), nên lần sau không migration nào xoá được bảng hay cột mà không ai biết.
- Bảng partition không thể làm hỏng việc ghi, kể cả khi job tạo partition chưa có.

**Nhược điểm / Trade-offs**
- Phạm vi lớn hơn ADR-0010 một chút: có thêm sửa code business (D6) và một script CI (D2).
- Dòng rơi vào partition `default` phải chuyển về sau; khi bảng còn ít dòng thì việc này rẻ.
- Hai ADR phải đọc cùng nhau.

**Rủi ro & Cách giảm thiểu**

| Rủi ro | Giảm thiểu |
|---|---|
| Ai đó chạy `drizzle-kit push` lên DB dùng chung | Chỉ cho `push` với DB local; staging và production chỉ chạy `migrate`, và chỉ sau khi D2 pass |
| Đếm dòng ở D4 sai thời điểm | Đếm lại ngay trước khi migrate production; ghi số vào PR |
| Staging business có `build_status = 'live'` chưa xử lý | `RENAME VALUE` đổi luôn các dòng đó; test lại bằng `select distinct build_status` |

### Phương án B (Thay thế đã cân nhắc): Xoá bản nháp, viết lại từ đầu sau khi duyệt
- **Lý do không chọn:** bản nháp khớp phần lớn với ADR và đã xử lý đúng chỗ khó (PK partition, FK composite). Viết lại chỉ tốn thời gian mà không giảm rủi ro.

### Phương án C (Thay thế đã cân nhắc): Sửa thẳng nội dung ADR-0010
- **Lý do không chọn:** yêu cầu là ghi các sửa đổi thành ADR riêng, để giữ lịch sử vì sao ADR-0010 bị sửa.

---

## 3. Pre-Decision Human Accessibility & UX Audit

`N/A — Backend/Infra only`: chỉ thay đổi schema, migration, seed, test và một giá trị trạng thái nội bộ của worker. Không màn hình nào đổi; type ở panel giữ nguyên.

---

## 4. Kế hoạch kiểm thử & Xác minh (Verification Plan)
- [ ] `git status` trên nhánh chính sạch; bản nháp nằm trên nhánh `schema/adr-0010-0011`.
- [ ] `scripts/check-migration-safety.mjs` fail khi đưa vào một file thử có `DROP TABLE`, pass với `0008` và `0001` thật.
- [ ] `0008` có `RENAME TO "organisations"` và không có `DROP` nào.
- [ ] Đếm dòng ở D4 ghi trong PR; mỗi index nằm đúng chỗ (migration hay `post/`).
- [ ] Insert vào `audit_log` với `at` ngoài các tháng đã tạo vẫn thành công (rơi vào `default`).
- [ ] Insert `payment_attempts` cho invoice chưa có `org_id` bị FK từ chối; insert với provider account của org khác cũng bị từ chối.
- [ ] Update một dòng bất kỳ ở cả hai DB thì `updated_at` thay đổi.
- [ ] Sau migrate staging, `select distinct build_status from site_versions` không còn `live`.
- [ ] `tradie-mate-api`: `npm run type-check`, `npm test` pass mà không sửa test. `tradie-mate-business`: type-check và test của `db`, `api`, `worker` pass.

---

## 5. Kết luận duyệt từ con người (Human Sign-off)
- **Quyết định:** `APPROVED`
- **Người duyệt:** Khang Vo
- **Ngày duyệt:** 2026-11-29
- **Ghi chú / Điều kiện kèm theo:** Duyệt theo 3 mặc định:
  1. Đồng ý tách phần schema sang nhánh `schema/adr-0010-0011` (D1). Chỉ đưa các file thuộc ADR-0010/0011 vào nhánh (schema, migration, meta, README, seed/test business, script CI), **không** gom các thay đổi ngoài phạm vi đang lẫn trong working tree của nhánh `dev` (web, panel, app, packages/ui).
  2. Ngưỡng 1 triệu dòng tách index (D4): chấp nhận. DB hiện là dev/mới, mọi bảng dưới ngưỡng nên dùng `CREATE INDEX` thường trong migration; `CONCURRENTLY` phải bỏ khỏi file migration chạy qua `drizzle-kit migrate`.
  3. Chấp nhận phạm vi sửa code business ở D6.
- **Ghi nhận thực tế khi duyệt:** migration `0008`/`0001` đã được generate và chạy ở phiên trước (ADR-0010). Vì vậy việc của ADR-0011 là **sửa migration đã có** cho khớp D1–D9, cụ thể còn phải làm: bỏ `CONCURRENTLY` (C3/D4), bỏ view `tradie_groups` (D3), dọn `mapToDriverValue`/`| 'live'` trong `sites.ts` + worker ghi `'succeeded'` (D6), thêm `scripts/check-migration-safety.mjs` (D2), bảo đảm partition `default` cho `audit_log`/`traffic_events` (D5). D8 (trigger `set_updated_at`) đã có sẵn.
