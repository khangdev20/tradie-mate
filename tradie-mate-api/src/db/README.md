# Quy ước schema database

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

## Ngoại lệ và triển khai theo ADR-0011

- Với `audit_log` và `traffic_events`, khoá chính và khoá unique theo org gồm cả cột thời gian dùng để partition (`at` hoặc `occurred_at`). Migration tạo partition cho tháng hiện tại, hai tháng tiếp theo và một partition `default`. Job tạo partition sau này phải chuyển các dòng trùng khoảng thời gian ra khỏi `default` trước.
- `idempotency_keys.org_id` có thể null khi chưa xác định được org. Khi đó, `scope` phải chứa định danh account hoặc provider.
- FK của `payment_attempts` yêu cầu invoice và tài khoản thanh toán cùng org. Invoice có `org_id` null chưa thể nhận payment attempt.
- Business chỉ phục vụ các thợ đã có `organisations`. Panel sẽ mở cho thợ làm một mình sau khi backfill tạo org cá nhân.
- Chạy `npm run check:migrations` từ thư mục gốc để kiểm tra cả hai bộ migration trước khi chạy `drizzle-kit migrate`.
