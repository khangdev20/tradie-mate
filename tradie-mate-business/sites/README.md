# tradie-mate-business/sites — Site đã publish (Astro, build tĩnh từng site)

Phục vụ tại `<slug>.<site domain>` và custom domain. Domain đăng ký **riêng** với app
(cô lập cookie/script).

Quyết định: **build tĩnh từng site** (không SSR đọc snapshot từ R2).

Luật freshness (spec): dữ liệu có thể đổi vì lý do pháp lý/tin cậy (giấy tờ, review,
availability) được làm mới bằng webhook từ core, cache tối đa **15 phút**. Khi badge
hết hạn, worker **rebuild** site để gỡ badge trong 15 phút.

Render section bằng `@tradiemate/site-sections` (không client JS) + `@tradiemate/site-schema`.

> Chưa dựng. Scaffold ở phase 0.
