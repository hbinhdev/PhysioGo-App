# 03 — Quy tắc Nghiệp vụ & Đặc tả Giao diện (Domain Rules & UI Specs)

---

## 1. Quy tắc Tìm kiếm & Lọc theo Bán kính (T-07)

1. **Điều kiện đủ hiển thị (Eligibility):**
   - `expert_profiles.verification_status = 'APPROVED'`
   - `users.status = 'ACTIVE'` (hoặc `SUSPENDED` nhưng đã hết hạn `suspendedUntil`)
   - Có ít nhất 1 gói trong `expert_service_packages` với `is_active = true` và có mức giá phù hợp:
     - Khi `serviceMode = 'HOME'`: `expert_profiles.accepts_home = true` AND `home_price_vnd IS NOT NULL`
     - Khi `serviceMode = 'CLINIC'`: `expert_profiles.accepts_clinic = true` AND `clinic_price_vnd IS NOT NULL`
2. **Thuật toán khoảng cách Haversine (Earth radius `R = 6371 km`):**
   - Bounding-box SQL pre-filter:
     - `deltaLat = maxSearchRadiusKm / 111.045` (với `maxSearchRadiusKm = 50` — trần của `max_radius_km` trong `UpdateAvailabilityDto`)
     - `deltaLng = maxSearchRadiusKm / (111.045 * cos(radians(clientLat)))`
   - Tính `distanceKm = haversine(clientLat, clientLng, baseLat, baseLng)`.
   - Khi `serviceMode = 'HOME'`: **chỉ giữ** chuyên gia thỏa `distanceKm <= expert_profiles.max_radius_km`.
   - Làm tròn hiển thị `distanceKm` đến 1 chữ số thập phân.
3. **Giá thấp nhất (`minPriceVnd`) & Phụ phí dự kiến (`estimatedTravelFeeVnd`):**
   - `minPriceVnd`: `MIN(home_price_vnd)` (nếu `HOME`) hoặc `MIN(clinic_price_vnd)` (nếu `CLINIC`) trên các gói thỏa điều kiện filter giá.
   - `estimatedTravelFeeVnd` (cho `HOME`): `calculateTravelFee(distanceKm, freeTravelRadiusKm, extraKmFeeVnd)` (chỉ để tham khảo; giá chính thức tính qua T-11).
4. **Sắp xếp & Phân trang:**
   - Hỗ trợ `DISTANCE`, `PRICE_ASC`, `PRICE_DESC`, `RATING_DESC` với tie-breaker cố định (`expert_profiles.id ASC`) để không bị lặp/sót item giữa các trang.

---

## 2. Công thức Tính giá, Phụ phí di chuyển & Tiền cọc (T-11)

Tất cả số tiền là **số nguyên VND**, làm tròn theo quy tắc chuẩn:
- `billableKm = max(0, distanceKm - freeTravelRadiusKm)`
- `travelFeeVnd`:
  - Nếu `serviceMode === 'CLINIC'`: `0`
  - Nếu `serviceMode === 'HOME'`: `roundToNearest1000(billableKm * extraKmFeeVnd)` *(nếu `billableKm > 0` làm tròn đến 1.000đ gần nhất; ví dụ `2.2 km * 15.000 = 33.000đ`)*
  - *(Kiểm tra bán kính: nếu `distanceKm > max_radius_km` → trả lỗi `400 OUT_OF_SERVICE_RADIUS`)*
- `discountVnd`: `0` ở MVP (hoặc validate từ voucher engine nếu mở rộng; đảm bảo `0 <= discountVnd <= servicePriceVnd`).
- `totalAmountVnd = servicePriceVnd + travelFeeVnd - discountVnd`
- `depositRequiredVnd = ceilToNearest1000(totalAmountVnd * depositRatePercent / 100)` (mặc định `depositRatePercent = 30` — lấy từ config/env, khớp T-35).
- `remainingAmountVnd = totalAmountVnd - depositRequiredVnd`.
- **Chiến lược Distance Matrix + Fallback:**
  - Cache kết quả Google Distance Matrix theo key `dist:{round3(lat1)}:{round3(lng1)}:{round3(lat2)}:{round3(lng2)}` TTL 6 giờ.
  - Timeout cứng `3000ms`. Lỗi/hết quota/chưa cấu hình key → fallback `haversine * 1.3`, gắn `distanceSource: 'HAVERSINE_FALLBACK'`.

---

## 3. Logic Phiếu Sàng lọc Y tế 30 giây & Cờ đỏ (T-10)

### 3.1. Dữ liệu đầu vào
- **Vùng đau (`painAreas`, chọn ≥ 1):**
  - `NECK_SHOULDER` (Cổ / Vai gáy)
  - `UPPER_BACK` (Lưng trên)
  - `LOWER_BACK` (Thắt lưng)
  - `HIP_PELVIS` (Hông / Xương chậu)
  - `KNEE` (Khớp gối)
  - `ANKLE_FOOT` (Cổ chân / Bàn chân)
  - `ELBOW_WRIST` (Khuỷu tay / Cổ tay)
  - `WHOLE_BODY` (Mỏi cơ toàn thân)
- **Thang điểm đau (`painScore`):** `1 → 10` (mô tả trực quan: `1–3` nhẹ, `4–6` vừa, `7–8` nhiều, `9–10` dữ dội).
- **Danh sách cờ đỏ y tế (`medicalFlags`):**
  1. `severeNumbnessOrWeakness` — Tê bì lan rộng hoặc yếu liệt tay/chân
  2. `recentTraumaOrFracture` — Chấn thương, tai nạn hoặc nghi gãy xương gần đây (< 4 tuần)
  3. `feverOrInfection` — Đang sốt cao, sưng nóng đỏ tại vùng đau
  4. `uncontrolledBloodPressure` — Huyết áp cao / bệnh tim mạch chưa kiểm soát
  5. `pregnancy` — Đang mang thai
  6. `bowelOrBladderLoss` — Mất kiểm soát tiểu tiện/đại tiện (hội chứng chùm đuôi ngựa)
  7. `bloodClotOrAnticoagulants` — Tiền sử huyết khối hoặc đang dùng thuốc chống đông máu

### 3.2. Ma trận quyết định an toàn
| Điều kiện | Hành động UI | Hành động Backend |
|---|---|---|
| Không có cờ đỏ & `painScore <= 8` | Cho phép tiếp tục mọi gói | Cho phép lưu & tạo booking |
| Không có cờ đỏ & `painScore >= 9` | Cảnh báo vàng khuyến nghị thăm khám bác sĩ, vẫn cho xem gói `GENTLE`/`STANDARD` | Ghi log `highPainAlert: true` cho KTV (T-27) |
| **Có ≥ 1 cờ đỏ** | **Khóa cứng (disable)** mọi gói có `requiresRedFlagClear === true` / `intensityLevel === 'HIGH_MANIPULATION'`; hiển thị banner đỏ khuyến nghị khám chuyên khoa; nếu đang chọn gói bị khóa → buộc đổi gói khác trước khi tiếp tục | Reject `422 RED_FLAG_BLOCKS_PACKAGE` nếu gửi kèm gói bị khóa |

---

## 4. State Machine & Trạng thái UI trên Lịch sử Đơn (T-13)

```mermaid
stateDiagram-v2
    [*] --> PENDING_PAYMENT
    PENDING_PAYMENT --> CONFIRMED : Webhook VietQR PAID (T-16)
    PENDING_PAYMENT --> EXPIRED : Quá 10p (T-15)
    PENDING_PAYMENT --> CANCELLED : Khách hủy
    CONFIRMED --> EXPERT_ON_THE_WAY : KTV bắt đầu đi (T-27)
    CONFIRMED --> CANCELLED : Hủy trước 4h hoàn cọc (T-18)
    EXPERT_ON_THE_WAY --> IN_PROGRESS : Check-in GPS (T-27)
    IN_PROGRESS --> COMPLETED : Check-out GPS (T-27)
    COMPLETED --> [*]
```

| Tab lịch sử (T-13) | Bao gồm trạng thái | CTA hiển thị |
|---|---|---|
| **Sắp tới** | `PENDING_PAYMENT`, `CONFIRMED`, `EXPERT_ON_THE_WAY`, `IN_PROGRESS` | Tiếp tục thanh toán (nếu pending), Theo dõi (placeholder tới T-21), Xem chi tiết |
| **Đã hoàn thành** | `COMPLETED` | Xem SOAP Note (nếu có), Đánh giá 1–5 sao (nếu chưa review), Đặt lại |
| **Đã hủy / Hết hạn** | `CANCELLED`, `EXPIRED` | Xem chi tiết hoàn cọc, Đặt lại chuyên gia |

---

## 5. Đặc tả Giao diện Mobile-First (Design Tokens: `#0F766E` Teal)

Tất cả màn hình kế thừa palette `#0F766E` (primary), `#F0FDFA` (soft), `#0F172A` (text primary), `#E2E8F0` (border) đồng bộ với `apps/mobile/src/theme/tokens.ts` và `apps/web/src/app/layout.tsx`:

1. **T-08 — Trang chủ & Danh sách chuyên gia (`/`):**
   - Switch nhanh hình thức **`Tại nhà`** / **`Tại phòng`**.
   - Khi chọn `Tại nhà`: Thanh chọn địa chỉ GPS / Autocomplete (hiện loading khi định vị, trạng thái denied permission kèm chọn quận/huyện fallback).
   - Quick filter chips: Chuyên môn (`Tất cả`, `VLTL / Nắn chỉnh`, `Giãn cơ`) + nút `Bộ lọc` mở bottom sheet (Giới tính `Nam`/`Nữ`/`Khác`, Quận/huyện phòng khám khi `CLINIC`, Khoảng giá, Sắp xếp).
   - Expert card hiển thị rõ **badge `Giãn cơ` vs `VLTL / Nắn chỉnh`**, badge xác thực, số năm KN, rating sao, khoảng cách, giá thấp nhất + dòng phụ phí dự kiến.
   - Đầy đủ 4 state: Loading Skeleton, Empty (kèm nút xóa bộ lọc), Error (kèm nút Thử lại), Loaded + Pagination/Load more.
2. **T-09 — Chi tiết Hồ sơ Chuyên gia (`/experts/[id]`):**
   - Header hồ sơ + avatar + verified badge + rating summary + giới thiệu.
   - Danh sách bằng cấp đã xác thực (chỉ tiêu đề + icon xác thực).
   - **Tách rõ 2 tab dịch vụ: `Tại nhà` / `Tại phòng`** (tự disable tab nếu chuyên gia không nhận mode đó).
   - Picker ngày + lưới khung giờ trống (nhấn rõ slot trống vs đã kín).
   - Sticky bottom CTA: "Chọn gói & Sàng lọc y tế".
3. **T-10 — Phiếu sàng lọc y tế 30 giây (`/booking/screening`):**
   - Progress stepper gọn (Bước 1/2: Sàng lọc → Bước 2/2: Xác nhận).
   - Multi-select chips vùng đau dễ bấm bằng 1 tay.
   - Slider / nút chọn thang đau 1–10 đổi màu theo mức độ.
   - Checklist cờ đỏ với mô tả dễ hiểu; cảnh báo đỏ tức thì & tự động khóa gói `Nắn chỉnh mạnh`.
   - Validate bắt buộc chọn ≥ 1 vùng đau & xác nhận đọc danh sách cờ đỏ trước khi sang T-12.
4. **T-12 — Màn hình Xác nhận đặt lịch & Tóm tắt đơn (`/booking/confirm`):**
   - Tóm tắt chuyên gia, gói dịch vụ, hình thức, địa chỉ, thời gian, tóm tắt vùng đau.
   - Bảng breakdown chi phí minh bạch (Giá gói, Phí di chuyển + ghi chú X km miễn phí đầu, Giảm giá, Tổng cộng, **Số tiền cọc cần thanh toán ngay**, Phần còn lại trả sau buổi tập).
   - Hộp điều khoản hủy/đổi lịch (hủy trước 4h hoàn 100% cọc).
   - Checkbox đồng ý điều khoản + Sticky Bottom Action Button tối ưu thao tác 1 tay (nếu chưa đăng nhập → mở login modal/redirect kèm lưu draft state để không mất dữ liệu vừa điền!).
5. **T-13 — Lịch sử buổi hẹn, SOAP Note & Đánh giá (`/bookings` & `/bookings/[id]`):**
   - 3 tabs: Sắp tới / Đã hoàn thành / Đã hủy.
   - Trang chi tiết hiển thị timeline trạng thái, breakdown giá, thẻ **SOAP Note** (Đánh giá cơ/khớp, Kỹ thuật đã làm, Bài tập tại nhà) với empty state thân thiện nếu KTV chưa cập nhật.
   - Modal/Form đánh giá 1–5 sao + tag nhanh ("Đúng giờ", "Kỹ thuật tốt", "Tư vấn kỹ") + nhận xét.
