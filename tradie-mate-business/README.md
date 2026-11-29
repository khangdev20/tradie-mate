# tradie-mate-business/ — TradieMate Business (website add-on + business panel)

Service riêng, deploy riêng, **DB riêng**. Dùng chung đăng nhập (Better Auth),
entitlement và thanh toán (Stripe) với core qua `packages/*`.

Quyết định kiến trúc: [`docs/decisions/2026-11-28-business-website-service-architecture.md`](../docs/decisions/2026-11-28-business-website-service-architecture.md) (APPROVED).
Spec: [`docs/specs/2026-11-28-business-website-and-panel.md`](../docs/specs/2026-11-28-business-website-and-panel.md).

## Thư mục

| Thư mục | Vai trò | Stack | Trạng thái |
| --- | --- | --- | --- |
| `panel/` | Business panel + editor (chỉ UI) | Next.js | Khung — cần ADR UI trước khi dựng màn |
| `api/`   | API riêng của business | **framework chưa chốt** — ADR triển khai riêng | Khung |
| `sites/` | Site đã publish, **build tĩnh từng site** | Astro | Khung |
| `worker/`| DNS/SSL (Cloudflare for SaaS), webhook core, gộp traffic, rebuild site | Node | Khung |
| `db/`    | Schema + migrations DB business | Drizzle | Khung |

## Ranh giới (enforce bằng ESLint `no-restricted-imports`)

- `tradie-mate-business/*` **không** import `tradie-mate-api` và ngược lại.
- Chỉ import dữ liệu dùng chung từ `packages/*`.
- `tradie-mate-business/*` có `DATABASE_URL` + R2 bucket **riêng**, region AU. Không nối vào DB core.

## Các quyết định đã chốt (28/11/2026)

1. Site publish: **build tĩnh từng site** (không SSR snapshot).
2. API: **có `tradie-mate-business/api` riêng**, framework quyết sau trong ADR riêng.
3. Session: business **gọi core session API** (không tự verify JWT).
4. Custom hostname + SSL: **Cloudflare** (Cloudflare for SaaS).

> Phase 0 chỉ là scaffold. Từng app (`panel`, `api`, `sites`, `worker`, `db`) được
> dựng ở phase sau, mỗi thay đổi UI/kiến trúc có ADR riêng theo AGENTS.md.
