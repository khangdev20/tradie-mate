# ADR: Bộ UI component cho mobile app theo Claude Design (light + dark)

## Metadata
- **Ngày tạo:** 2026-11-28
- **Trạng thái:** `STATUS: APPROVED`
- **Phạm vi ảnh hưởng:** `tradie-mate-app` (cộng `design/design-rules.json`)
- **Spec liên quan:** N/A. Nguồn thiết kế: canvas Claude Design "TradieMate — App & Website Screens" (bản 1795784406-c850, 63 artboard), cùng `design/design-rules.json`.

---

## 1. Context & Vấn đề cần giải quyết
- Canvas thiết kế mới có khoảng 30 màn mobile (mỗi màn có bản light, phần lớn có thêm bản dark). App hiện chỉ có 7 component cơ bản trong `src/components/ui/` (AppButton, AppCard, EmptyState, FormField, IconButton, SlideToConfirm, StatusBadge). Các component này theo phong cách cũ: badge tô nền, viền 0.5px, icon MaterialCommunityIcons, không có dark mode.
- `src/constants/colors.ts` dùng `textMuted: #888888`. Trên nền `#FAFAF8` màu này chỉ đạt **3.39:1**, không đạt WCAG AA cho chữ thường. Design mới dùng `#605E58` (6.20:1).
- Người dùng yêu cầu: **dựng đủ UI component trước, chưa làm tính năng** (không nối API, không đổi luồng điều hướng hiện có).
- Ràng buộc:
  - React Native 0.85. Đã có sẵn `react-native-svg`, `reanimated` và `gesture-handler`, không cài thêm thư viện.
  - `packages/ui` là gói react-dom (web), mobile không dùng chung được.
  - Font Inter **chưa được bundle** vào app (không có trong `UIAppFonts` hay `assets/fonts`).

---

## 2. Phương án đề xuất & Trade-offs
### Phương án A (Chọn): Thư mục component mới `src/components/ds/` + theme provider light/dark
- **Mô tả kỹ thuật:**
  - `src/theme/`: `palette.ts` (light/dark sinh từ `design-rules.json` v2.2), `tokens.ts` (cỡ chữ, bo góc, khoảng cách, kích thước), `ThemeProvider` (theo `useColorScheme`, cho phép ép `light`/`dark`) và `useTheme()`. Giá trị mặc định của context là light, nên component vẫn chạy được khi không có provider (ví dụ trong test).
  - `src/components/ds/`: khoảng 40 component thuần giao diện, export qua `index.ts`. Mọi màu đều lấy từ `useTheme()`, không hard-code. Không component nào gọi API hay store.
  - `Icon`: bộ icon SVG nét mảnh 1.75, lấy path trực tiếp từ design, cộng thêm vài icon còn thiếu vẽ cùng phong cách.
  - `DesignCatalogScreen` (chỉ bật khi `__DEV__`): một màn hiển thị toàn bộ component, có nút chuyển light/dark, mở từ Profile. Dùng để duyệt giao diện trên máy thật.
  - `colors.ts` (bảng màu cũ): đổi `textMuted` sang `#605E58`, `textSubtle` sang `#686660` để màn hiện có đạt chuẩn tương phản. Các key còn lại giữ nguyên.
  - Component cũ trong `src/components/ui/` **giữ nguyên** và được đánh dấu deprecated. Mỗi màn sẽ chuyển sang component mới khi được làm lại theo design.
- **Ưu điểm:** không làm vỡ màn nào đang chạy; dark mode có sẵn ở tầng component; mỗi màn sau này chỉ cần ráp lại.
- **Nhược điểm / Trade-offs:** có hai bộ component cùng tồn tại trong một thời gian. Màn cũ chưa có dark mode vì vẫn dùng `Colors` tĩnh.
- **Rủi ro & Cách giảm thiểu:** dùng nhầm component cũ thì giảm bằng ghi chú `@deprecated` và barrel `ds/index.ts`. Thiếu font Inter thì component để font hệ thống (SF/Roboto) và một follow-up sẽ bundle Inter.

### Phương án B: Sửa trực tiếp các component trong `src/components/ui/`
- **Lý do không chọn:** API cũ (`variant: 'outline' | 'danger'`, `iconName` của MaterialCommunityIcons, badge tô nền) khác hẳn design. Sửa tại chỗ sẽ đổi giao diện của mọi màn hiện có cùng lúc khi chưa làm lại layout màn.

### Phương án C: Dùng thư viện UI bên ngoài (Tamagui, RN Paper…)
- **Lý do không chọn:** design rất tối giản và có quy tắc riêng (không đổ bóng, chấm trạng thái thay cho badge). Thư viện ngoài sẽ phải override gần hết, lại thêm phụ thuộc lớn.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Mọi phần tử tương tác dùng `Pressable` với `accessibilityRole` đúng nghĩa: `button`, `link`, `switch`, `checkbox`, `tab`/`tablist`, `adjustable` (SlideAction), `header` (tiêu đề màn).
- Trạng thái công bố qua `accessibilityState`: `selected` (segmented, chip, tab bar, chọn ngày), `checked` (Switch, SelectableRow), `expanded` (ExpandableOption), `disabled`/`busy` (Button đang tải).
- `IconButton` và `Fab` **bắt buộc** truyền `accessibilityLabel` (ràng buộc qua TypeScript). Icon trang trí thì ẩn khỏi screen reader.
- `Banner` tone danger dùng `accessibilityRole="alert"` cùng `accessibilityLiveRegion="polite"`. `OtpInput` đọc thành "Mã, đã nhập 4 trên 6 số". `BarChart` có `accessibilityLabel` tóm tắt số liệu và cột đang nổi bật.
- `SlideAction` hỗ trợ `accessibilityActions: activate`: người dùng VoiceOver/TalkBack nhấn đúp để xác nhận, không bắt buộc phải vuốt.
- `StatusText` luôn có chữ đi kèm chấm màu. Màu không bao giờ là kênh thông tin duy nhất.

### 3.2. Keyboard & Navigation
- Thứ tự focus theo thứ tự render (trên xuống, trái sang phải).
- `TextField`/`PhoneField` có nhãn hiển thị, nối với input qua `accessibilityLabel`. Khi focus có viền `cta` 1.5px để thấy rõ trạng thái (design gốc bỏ outline; mình bổ sung).
- `NumberPad` có nhãn cho phím xoá ("Delete"). Ô trống của bàn phím bị ẩn khỏi screen reader.
- Component này không có modal hay overlay nên chưa cần focus trap.

### 3.3. Visual, Cognitive & Motor
- **Tương phản (đo theo WCAG):**

  | Cặp màu | Tỉ lệ |
  |---|---|
  | muted `#605E58` / canvas `#FAFAF8` | 6.20 |
  | subtle `#686660` / fill `#F3F2EE` | 5.12 |
  | cta `#2E6B45` / canvas (chữ link) | 6.08 |
  | trắng / cta (nút chính) | 6.35 |
  | warnText `#8A5203` / warnTint `#FBF3E2` | 5.78 |
  | dangerText `#A32B2A` / dangerTint `#FCEBEB` | 6.21 |
  | ctaTintText `#1F3D2B` / ctaTint `#EAF1EC` | 10.39 |
  | darkMuted `#A3A19A` / darkFill `#242422` | 6.01 |
  | darkGreen `#6FBF8A` / darkCanvas | 8.48 |
  | darkDanger `#F08A87` / darkFill | 6.44 |

  Chấm trạng thái `warnDot #BA7517` (3.56) và `dangerDot #D94140` (4.20) là thành phần không phải chữ, đạt mức 3:1 và luôn có chữ đi kèm. Chấm `neutralDot #9A978E` (2.79) chỉ đi kèm chữ "To do", không mang nghĩa riêng.
- **Vùng chạm:** tối thiểu 44×44 cho mọi phần tử tương tác. Nút chính cao 56, nút trong card 52, Fab 56, phím số 60, SlideAction 64. Nút text dùng `hitSlop` để đủ 44.
- **Chữ:** nhỏ nhất 12px (nhãn tab), nội dung chính từ 14px trở lên. `allowFontScaling` để mặc định bật. Riêng số rất lớn (display 48) giới hạn `maxFontSizeMultiplier` 1.3 để không vỡ layout.
- **Giảm chuyển động:** Switch, ExpandableOption, SlideAction và hiệu ứng tap-to-pay đọc `AccessibilityInfo.isReduceMotionEnabled()`. Khi bật thì bỏ animation và chuyển trạng thái ngay.

---

## 4. Kế hoạch kiểm thử & Xác minh (Verification Plan)
- [x] `npm run type-check`, `npm run lint` (0 error), `npm test -- --runInBand`.
- [x] Unit test: render DesignCatalog ở cả light và dark; tương tác Switch, SegmentedControl, NumberPad/OtpInput, SelectableRow, ExpandableOption, SlideAction (accessibility action `activate`).
- [ ] Kiểm tra thủ công trên máy thật bằng VoiceOver/TalkBack qua DesignCatalog (chưa làm được trong phiên này).

### Follow-up (ngoài phạm vi ADR này)
- Bundle font Inter 400/500/600 cho iOS và Android.
- Chuyển `AppNavigator` sang 4 tab theo design, dùng `BottomTabBar` (thay đổi luồng điều hướng nên cần ADR riêng).
- Làm lại từng màn bằng `components/ds`, sau đó xoá `components/ui` cũ.

---

## 5. Kết luận duyệt từ con người (Human Sign-off)
- **Quyết định:** `APPROVED`
- **Người duyệt:** Khang Vo (chủ repo)
- **Ngày duyệt:** 2026-11-28
- **Ghi chú / Điều kiện kèm theo:** Người dùng yêu cầu triển khai ngay trong chat: "làm luôn nhé theo claude design tạo đủ ui component cho app trước nhé, update lại design rules nếu cần thiết". Phạm vi giới hạn ở UI component, chưa làm tính năng. ADR này lưu vết phương án; người dùng có thể xem lại và yêu cầu chỉnh.
