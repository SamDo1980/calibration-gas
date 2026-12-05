# Translation review — Calibration Gas (EN ↔ VI)

Scope: every string that is **new or changed** for the calibration gas page. Strings shared with Hyperion (checkout, payment, order summary, contact, footer) are unchanged and were reviewed in `hyperion-imo-signs/docs/translation-review-hyperion.md`.
Source: `src/lib/locale.js` (UI) and `data-source/calibration-gas.json` (product data).
`node scripts/check-translations.mjs` reports every `t()` string has a VI entry.
**Status: needs review by a Vietnamese speaker before launch (§8.1 rule 9).**

## UI strings (`src/lib/locale.js`)

| Area | EN | VI | Issue |
|---|---|---|---|
| Hero H1 line 1 | Certified calibration gas | Khí chuẩn có chứng nhận | — |
| Hero H1 line 2 | for accurate, reliable detectors. | cho máy đo khí chính xác, tin cậy. | no-break spaces in "chính xác" and "tin cậy" so the line wraps as "cho máy đo khí / chính xác, tin cậy." |
| Hero intro | Certified mixtures for bump testing, calibration and gas detector verification. | Hỗn hợp khí có chứng nhận để kiểm tra nhanh, hiệu chuẩn và kiểm định máy đo khí. | "kiểm tra nhanh" = bump test: please confirm |
| Hero facts | mixtures available · cylinder sizes · BS4 valve / supplied · 12 months / stability / expiry | hỗn hợp khí · dung tích bình · Van BS4 / đi kèm · 12 tháng / ổn định / hạn dùng | values uppercased by CSS |
| Hero CTA | Order | Đặt hàng | CTA, uppercased by CSS |
| Hero CTA | Download catalogue | Tải catalogue | shared |
| Feature eyebrow | GAS QUALITY | CHẤT LƯỢNG KHÍ | — |
| Feature H2 | Built for reliable calibration. | Hiệu chuẩn đáng tin cậy. | — |
| Feature intro | Certified gas mixtures for bump testing and calibrating fixed and portable gas detectors, onboard and onshore. | Hỗn hợp khí có chứng nhận để kiểm tra nhanh và hiệu chuẩn máy đo khí cố định, cầm tay, trên tàu và trên bờ. | "kiểm tra nhanh" for "bump test": please confirm the trade term |
| Feature card | Certificate of Analysis | Giấy chứng nhận phân tích | — |
| Feature card | Each cylinder comes with its certified gas composition. | Mỗi bình đi kèm thành phần khí đã được chứng nhận. | — |
| Feature card | Certified accuracy | Độ chính xác được chứng nhận | — |
| Feature card | Mixtures certified to ±2%, prepared within ±10% of target. | Hỗn hợp chứng nhận ±2%, pha chế trong ±10% giá trị mục tiêu. | — |
| Feature card | 12-month stability | Sử dụng trong 12 tháng | — |
| Feature card | Concentrations stay within specification for 12 months. | Nồng độ giữ đúng thông số trong 12 tháng. | — |
| Feature card | Ready-to-use cylinders | Bình sẵn sàng sử dụng | — |
| Feature card | Steel or aluminium cylinders from 3 L to 10 L, BS4 valve. | Bình thép hoặc nhôm từ 3 L đến 10 L, van BS4. | — |
| Feature image alt | Handyman calibration gas cylinders: 3 L and 10 L steel, 8 L aluminium | Bình khí chuẩn Handyman: bình thép 3 L và 10 L, bình nhôm 8 L | — |
| Configurator heading | ORDER | ĐẶT HÀNG | same key as the header nav link (glossary) |
| Step title | Choose a mixture | Chọn hỗn hợp khí | — |
| Step title | Choose cylinder size | Chọn dung tích bình | — |
| Step title | Cylinder basis | Hình thức bình | — |
| Unlock hint | Select a mixture first | Vui lòng chọn hỗn hợp khí trước | — |
| Size disabled tooltip | Not available for this mixture | Không có dung tích này cho hỗn hợp đã chọn | — |
| Filter (shown only if > 8 mixtures) | Filter these mixtures / Type a gas or product code / No matching mixtures. Try another gas or code. | Lọc hỗn hợp khí / Nhập tên khí hoặc mã sản phẩm / Không có hỗn hợp phù hợp. Vui lòng thử tên khí hoặc mã khác. | not visible with 5 mixtures |
| Product code label | Product code | Mã sản phẩm | glossary: SKU → mã sản phẩm |
| Edition values | Outright cylinder / Refillable cylinder | Outright cylinder / Refillable cylinder | Both kept in English on the VI page — approved by the business on 2026-09-25 |
| Skip link | Skip to order | Chuyển đến phần đặt hàng | — |

## Product data (`data-source/calibration-gas.json`)

| Area | EN | VI | Issue |
|---|---|---|---|
| Category (not shown: single category, step skipped) | Calibration gas | Khí chuẩn | — |
| Mixture | THF 0.5% · Octane 0.05% (also 1.0/0.1, 1.5/0.15) | THF 0,5% · Octane 0,05% … | VI uses decimal comma |
| Mixture | O₂ 18% · CO 100 ppm · H₂S 25 ppm · CH₄ 50% LEL · CO₂ 2,500 ppm | … CO₂ 2.500 ppm | VI thousands dot |
| Mixture | O₂ 20.9% · CO 500 ppm · H₂S 50 ppm · CH₄ 60% LEL · CO₂ 2.5% | O₂ 20,9% · … · CO₂ 2,5% | — |
| Mixture detail | Balance N₂ · 3 L or 10 L steel cylinder / 8 L aluminium cylinder | Nền N₂ · bình thép 3 L hoặc 10 L / bình nhôm 8 L | — |
| Product name | Calibration gas <mixture>, balance N₂ | Khí chuẩn <mixture>, nền N₂ | — |
| Cylinder | 3 L / 10 L carbon steel cylinder, 8 L aluminium cylinder | bình thép carbon 3 L / 10 L, bình nhôm 8 L | — |

## Added with the template update of 2026-10-03 (same strings as Hyperion)

| Area | EN | VI | Issue |
|---|---|---|---|
| Payment row | Card (Visa, Mastercard) | Thẻ quốc tế (Visa, Mastercard) | — |
| Payment row | PayPal | PayPal | shown on the EN (USD) page only |
| PayPal pop-up | Pay with PayPal / Continue to PayPal | Thanh toán qua PayPal / Tiếp tục đến PayPal | — |
| PayPal pop-up | You will finish the payment securely on PayPal. | Bạn sẽ hoàn tất thanh toán an toàn trên trang PayPal. | — |
| VAT checkbox | I need a VAT invoice | Tôi cần xuất hóa đơn VAT | — |
| VAT hint | Uses the details above. Company and tax code are required. | Hóa đơn dùng thông tin ở trên. Cần nhập tên công ty và mã số thuế. | — |
| VAT errors | Enter a valid tax code / Enter a valid tax code (10 or 13 digits) | Nhập mã số thuế hợp lệ / Nhập mã số thuế hợp lệ (10 hoặc 13 chữ số) | — |
| Footer label | Contact: | Liên hệ: | the five links are the same in both languages |

Deposit strings ("Deposit", "Pay in full", "Remaining balance" and related) and the old footer strings ("All rights reserved.") were removed.

## Gas mixture builder (2026-12-02) — needs review by a Vietnamese speaker

| Area | EN | VI | Issue |
|---|---|---|---|
| Step titles | Build your mixture / Review and add | Phối hỗn hợp khí / Kiểm tra và thêm vào đơn hàng | — |
| Labels | Start from a standard mixture · Gases in your mixture · Add a gas · Choose a gas… · Balance gas | Bắt đầu từ hỗn hợp tiêu chuẩn · Các khí trong hỗn hợp · Thêm khí · Chọn loại khí… · Khí nền | — |
| Balance gases | Nitrogen (N₂) · Argon (Ar) · Helium (He) · Hydrogen (H₂) · Other (write your own) | Nitơ (N₂) · Argon (Ar) · Heli (He) · Hydro (H₂) · Khác | — |
| Other balance | Your balance gas · e.g. Methane · Enter the balance gas you need. · The balance gas cannot also be one of the gases. | Khí nền của bạn · ví dụ: Metan · Vui lòng nhập khí nền bạn cần. · Khí nền không được trùng với một khí trong hỗn hợp. | — |
| Total line | Gases … · Balance … | Các khí … · Nền … | — |
| Errors | Add at least one gas. · Enter a concentration above 0. · Enter a value up to 100. · Enter a value up to 1,000,000 ppm. · The gases add up to more than 100%. Lower a concentration. · Max 10 gases per mixture. | Vui lòng thêm ít nhất một loại khí. · Vui lòng nhập nồng độ lớn hơn 0. · Vui lòng nhập giá trị tối đa 100. · Vui lòng nhập tối đa 1.000.000 ppm. · Tổng các khí vượt quá 100%. Vui lòng giảm nồng độ. · Tối đa 10 loại khí cho mỗi hỗn hợp. | — |
| Hint | % vol | % thể tích | — |
| Review card | Standard mixture · Custom mixture · Ref. · refillable | Hỗn hợp tiêu chuẩn · Hỗn hợp tùy chỉnh · Mã tham chiếu · nạp lại được | — |
| Custom tile | + Custom mixture · Choose your own gases and concentrations | + Hỗn hợp tùy chỉnh · Tự chọn loại khí và nồng độ | — |
| Tiles heading | Start from a standard mixture or build your own | Chọn hỗn hợp tiêu chuẩn hoặc tự phối | — |
| Toast | Standard mixture loaded. You can change it. | Đã chọn hỗn hợp tiêu chuẩn. Bạn có thể điều chỉnh. | — |
| Hero fact | gases to mix | loại khí để phối | — |
| Product name | Custom calibration gas <mix>, balance <gas> | Khí chuẩn tùy chỉnh <mix>, nền <khí> | — |
| Gas names (`src/data/custom-mix.js`) | Oxygen, Carbon monoxide, Carbon dioxide, Hydrogen sulfide, Methane, Propane, Isobutane, Pentane, Hydrogen, Sulfur dioxide, Nitric oxide, Nitrogen dioxide, Ammonia, Chlorine, Hydrogen cyanide, Isobutylene (PID), Tetrahydrofuran, n-Octane | Oxy, Cacbon monoxit, Cacbon dioxit, Hydro sunfua, Metan, Propan, Isobutan, Pentan, Hydro, Lưu huỳnh dioxit, Nitơ monoxit, Nitơ dioxit, Amoniac, Clo, Hydro xyanua, Isobutylen (PID), Tetrahydrofuran, n-Octan | please confirm the chemical names your customers expect |

## Page title and description (2026-12-02 — Vietnamese is now the default)

| Area | EN | VI | Issue |
|---|---|---|---|
| <title> | Calibration Gas for Gas Detectors | Handyman | Khí chuẩn cho thiết bị đo khí | Handyman | — |
| Meta description | Certified calibration gas by Handyman: THF/Octane and multi-gas mixtures in 3 L, 8 L and 10 L cylinders, with ±2% certified accuracy. Order online. | Khí chuẩn có chứng nhận của Handyman: tự phối hỗn hợp khí hoặc chọn hỗn hợp tiêu chuẩn, bình 3 L, 8 L và 10 L, độ chính xác ±2%. Đặt hàng trực tuyến. | VI mentions the mixture builder; EN text unchanged |
| Loading / no-JS / error | Loading the calibration gas catalogue… · Enable JavaScript… · The product catalogue could not be loaded… | Đang tải danh mục khí chuẩn… · Vui lòng bật JavaScript để chọn khí chuẩn và đặt hàng. · Không thể tải danh mục sản phẩm. Vui lòng tải lại trang. | — |

## Removed (Hyperion-only)
Sign, IMPA/ISSA, and product-search/lookup strings were removed from `locale.js`, because the page no longer has a search section or IMPA codes.
