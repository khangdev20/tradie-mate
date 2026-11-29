# tradie-mate-business/db — Schema + migrations DB business (Drizzle)

DB **riêng** với core, region AU. `DATABASE_URL` riêng. Không nối vào DB core.

Bảng dự kiến (spec "Data each side owns" + Entitlement sync):
- `sites`, `site_versions`, `site_themes`, site image metadata
- `custom_domains` (trạng thái: pending/verifying/active/error)
- `enquiries` (trước khi thành job)
- `traffic_events` (raw, giữ 90 ngày) + `traffic_daily` (tổng theo ngày)
- `site_activity_log`
- `entitlements_cache` (read-only copy; chỉ worker ghi, upsert theo version)

Mọi bảng mang `org_id`, mọi query scope theo nó.

> Chưa dựng schema. Scaffold ở phase 0.
