# tradie-mate-business/api — API riêng của business

Framework **chưa chốt** (Fastify như core, hay khác) — quyết trong một ADR triển khai
riêng khi bắt đầu dựng.

Trách nhiệm:
- Phục vụ panel: enquiries, site JSON/versions, custom domain, traffic roll-ups.
- Đọc từ core qua `@tradiemate/contracts` core client (jobs, khách, hoá đơn, entitlements).
- Kiểm session qua core session API, bọc trong `@tradiemate/auth`.
- Mọi query scope theo `org_id`.

> Chưa dựng. Scaffold ở phase 0.
