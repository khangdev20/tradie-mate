# tradie-mate-business/worker — Job nền của business

Trách nhiệm:
- Nhận webhook ký HMAC từ core (`@tradiemate/contracts` events + signing), upsert
  `entitlements_cache` chỉ khi `version` lớn hơn (idempotent).
- Kiểm DNS + chứng chỉ SSL qua **Cloudflare for SaaS** custom hostnames.
- Gộp traffic event thành tổng theo ngày.
- **Rebuild site** khi có event `document.checked` / `document.expired` (gỡ/thêm badge
  trong tối đa 15 phút).
- Đối soát entitlement mỗi đêm với core.

> Chưa dựng. Scaffold ở phase 0.
