# Hand-off — Calibration Gas landing page

Built from the Hyperion reference (`Downloads/hyperion-imo-signs`) following `docs/landing-page-template.md`.

**Run locally:** start `calibration-gas` from `.claude/launch.json`. The page opens in Vietnamese; add `?lang=en` for English. It uses the bundled node at `Documents/leadpage/IMO-Signs/imo-safety-signs/.tools/…/node.exe tools/serve.mjs . 8095`. Then open http://localhost:8095 (Vietnamese: `?lang=vi`).
**Rebuild product data:** edit `data-source/calibration-gas.json`, then run `node scripts/build-calibration-gas-data.mjs`.
**Translation check:** `node scripts/check-translations.mjs`.

## Changes requested by the business
- **No Product search / lookup section** and no `PRODUCT LOOKUP` nav link. The shop section starts at the configurator. Search components and styles were deleted.
- **No IMPA codes.** Order rows show the product code; the purchase card shows the cylinder.
- All **8 SKUs** from `Calibration Gas.xlsx` are on sale.

## Order flow (current, 2026-12-04)
Follows template §16. Horizontal step bar **Dung tích → Hỗn hợp → Kiểm tra → Giao hàng → Thanh toán**; one step on screen, Back / Next on every step, no automatic jumps.
1. **Cylinder size:** 8 L aluminium, 10 L aluminium or 40 L carbon steel; no prices on the cards.
2. **Mixture:** up to 10 gases, total ≤ 100%, balance gas N₂ / air / zero air / Ar / He / H₂. Two-colour proportion bar with legend; one advisory block "Trước khi chọn cấu hình".
3. **Review:** product name, cylinder, unit price, quantity, `THÊM VÀO GIỎ HÀNG`. Shows ✓ once the cart has an item.
4. **Shipping & invoice** (VAT invoice optional). 5. **Payment:** ZaloPay Gateway only.

## Domestic storefront: Viettel Post + ZaloPay/PayPal — 2026-12-15
- **Vietnam only, VND only.** `language` is fixed to `vi` (`?lang=en` is ignored, EN button removed from the header); the country field is hidden and always Vietnam; phone numbers are validated as Vietnamese numbers.
- **Shipping fee = Viettel Post.** `POST /api/shipping-quote` (`functions/api/shipping-quote.js`, `functions/_lib/shipping.js`) calls Viettel Post "Tính cước sử dụng địa chỉ chi tiết" (`/v2/order/getPriceNlp`, `NATIONAL_TYPE: 1`) with the address string `"<address>, <province>"`. The checkout store (`checkout-store.js`) asks for the fee once the contact details are complete; payment stays locked until it is known. The amount charged = goods + fee. `create-order` recomputes the fee and rejects (409) if it differs from what the customer saw.
- **Payment: ZaloPay (VND) and PayPal.** PayPal cannot charge VND, so the server charges USD = VND total ÷ `USD_VND_RATE` (default 26,000); the page says so in the PayPal window. New routes: `/api/paypal/return`, `/api/webhook/paypal`.
- **Orders:** `orders.shipping_fee_vnd`, `shipping_carrier` added (run `migrations/0002-shipping-viettelpost.sql` on an existing database **before** deploying); `order_total_vnd` now includes shipping; Odoo gets a "Phí vận chuyển Viettel Post" line and the note.
- **Needs your input before go-live:**
  1. Secrets `VTP_TOKEN` (Login → ownerconnect, valid 1 year), `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`; `PAYPAL_ENV = "live"` when approved.
  2. `wrangler.toml`: `VTP_SENDER_ADDRESS` (warehouse) and `VTP_ORDER_SERVICE` (service code of the account). Until set, shipping cannot be quoted and nobody can pay.
  3. **Parcel weights are ESTIMATES** (`CYLINDER_SHIPPING_GRAMS` in `functions/_lib/shipping.js`: 8 L 7 kg, 10 L 9 kg, 40 L 60 kg). Replace with real weighed values.
  4. Confirm with Viettel Post that **compressed-gas cylinders** can be carried on the account's service.
- **Waybills are made by hand (business decision, 2026-12-21).** Only the fee is quoted and charged to the customer. The automatic booking below is OFF unless `VTP_AUTO_BOOK = "true"`.
- **Automatic booking (when switched on): the waybill is created after payment** (`bookShipment` in `functions/_lib/shipping.js`, called from `functions/_lib/order-success.js` via `POST /v2/order/createOrderNlp`, `ORDER_PAYMENT: 1` = no COD, `CHECK_UNIQUE`). Result is saved on the order (`shipping_status` BOOKED/FAILED, `shipping_tracking`, `shipping_error`) and the tracking number goes to the Odoo note and the Sheet. If booking fails, the order is still paid: Odoo gets "CHƯA TẠO ĐƯỢC VẬN ĐƠN" and sales book the parcel by hand. Needs `VTP_SENDER_NAME` and `VTP_SENDER_PHONE` in `wrangler.toml`; run `migrations/0003-shipment-booking.sql` before deploying; add two columns (tracking, status) to the Google Sheet and redeploy the Apps Script. Addresses are capped at 150 bytes (~100 Vietnamese characters), checked on the form and on the server. The delivery-time field (`KPI_HT`) is stored but not shown, and the customer is not emailed the tracking number yet.
- **Tested locally** with a mock API: quote → total, payment locked while loading/error, PayPal request carries `expectedShippingFee`, reload keeps a pending attempt. Not tested against the real Viettel Post, ZaloPay or PayPal.

## VAT and Odoo invoicing (2026-12-23)
- Page prices exclude VAT; checkout adds 10% on goods (src/lib/pricing.js). The shipping fee gets no extra VAT.
- After payment: sales order (company ODOO_COMPANY_ID) -> confirm -> invoice -> post -> register payment (ODOO_JOURNAL_ZALOPAY / ODOO_JOURNAL_PAYPAL). Result or error is stored in D1 table odoo_sync. No automatic retry. Tested against a fake Odoo only.

## Customer picks the Viettel Post service (2026-12-22)
- `VTP_SERVICES` in `wrangler.toml` lists the codes offered; the cheapest is preselected. The server re-quotes the chosen code, and the order stores `shipping_carrier = viettelpost:<code>` (also written to the Odoo note).

## Recent changes — 2026-12-04
- **Wording spec applied** (header `CHỌN CẤU HÌNH` / `CẦN HỖ TRỢ?`, SEO H1, hero description, cart/checkout labels). English labels come from an `en` override map in `src/lib/locale.js`.
- **Hero highlights:** `30+ loại khí · Hỗn hợp tùy chỉnh` on one line; the count comes from `GASES` (rounded down to tens). `XEM CATALOGUE` opens the PDF in a new tab.
- **Wizard:** `src/components/purchase-stepper.js` (bar + one-step view + Back/Next); step cards and badges removed; checkout steps 4–5 have no card.
- **Payment:** only `ZaloPay Gateway` listed (`order-completion.js` METHODS); other methods remain in the checkout code.
- **Fonts:** Inter + Oswald (Brand Guideline v1.1) on the site, via Google Fonts in `index.html`.
- **Removed:** "Đã chọn được cấu hình?" banner (only the one-line sales link above the footer stays), loading text "Đang tải danh mục…".
- **Catalogue:** no separating lines, borders or white panels; hero heading wraps; PDFs rebuilt (EN + VI, one page each).

## Recent changes — 2026-12-03

### No standard mixtures — price by cylinder
- **All 8 catalogue SKUs archived** in `data-source/calibration-gas.json` (`archived: true`, kept for the record; 23.3.4.1.77, .76 and .3287 on request, the rest because there are no standard mixtures any more). The generator skips archived SKUs, so `products.json` / `families.json` are now empty.
- **Customers build every mixture.** Sizes: **8 L aluminium 26,460,000 ₫ · 10 L aluminium 42,500,000 ₫ · 40 L carbon steel 48,500,000 ₫** — one price per cylinder whatever the gases. These are **final shown prices** (the −10% is not applied; `CUSTOM_PRICING.finalPrices`). USD = VND ÷ 26,000 (estimate): $1,018 / $1,635 / $1,865.
- **Limits per cylinder:** up to **10 gases** (hard cap in code; the add list disables at 10) and **total ≤ 100%** (error blocks the order above 100%). Shown live in the builder as "n/10 loại khí · tổng tối đa 100% mỗi bình" and as a red rule bar in the catalogue.
- **No product codes shown** (step 3 and order rows) until real codes exist.
- `PRESETS` and `STARTERS` are empty: no standard or suggested-mixture tiles; the tile row is hidden and customers start from "Thêm khí".
- **GC / refinery gases added (33 in total):** isopentane; new group **Olefin / GC** (ethylene, acetylene, propylene, 1,3-butadiene, 1-butene); new group **Hợp chất lưu huỳnh** (COS, methyl mercaptan, ethyl mercaptan, DMS). AsH₃ (arsine) added to the on-request list. Catalogue gas grid now 3 columns × 2 rows.
- Hero: sizes fact "8 · 10 · 40 L"; the gas card shows a fixed example mixture. Meta description, image alt and the guidance line updated.
- Catalogue: the SKU table is replaced by **"Bảng giá theo bình — mọi hỗn hợp"** (3 rows). PDFs rebuilt, one A4 page each.

## Recent changes — 2026-12-02

### Gas mixture options (from the 2026-12-02 gas advice)
- **Balance gases:** N₂, **Không khí (Air)**, **Không khí zero (Zero air)**, Ar, He, H₂. "Khác / Other" was removed (custom balance gases go through Contact Sales).
- **Gases (23):** grouped in the "Thêm khí" list as Khí độc · Khí cháy / LEL · Oxy & CO₂ · VOC / PID. Added n-butane, ethane, benzene, toluene, xylene, n-hexane. **HCN removed** from online ordering.
- **On request (contact sales):** HCN, PH₃, ClO₂, N₂O (`ON_REQUEST_GASES`). O₃ not offered (cannot be bottled).
- **Starter tiles** (custom mixtures, any size; ⚠ typical values, sales to confirm): 4-gas detector CH₄ 2.5% · O₂ 18% · CO 100 ppm · H₂S 25 ppm / N₂; LEL CH₄ 2.5% / Air; PID isobutylene 100 ppm / Air (`STARTERS`).
- **Guidance** under the builder: choose concentrations by detector model / range / sensor; on-request gases; other sizes (1–34 L), valves, ISO 17025 / 17034 / NIST certificates → contact sales.
- **Step 3 note on custom mixtures:** feasibility is confirmed before filling; **100% refund if it cannot be made** (business commitment — confirm with management).
- **Catalogue:** gases grouped, on-request/options note added; hero 4 mm shorter so it stays one A4 page.
- Placeholder price per gas also applies to the new gases (`CUSTOM_PRICING.gasVND`).

### Catalogue restyled to match handyman.vn
- **Catalogue only** — the landing page keeps its navy/ocean theme.
- Hull red **#9E160D** (hero overlay, accents, prices), ink #212529, **Oswald** for headings/labels (Google Fonts), square corners, light-grey (#CED4DA) contacts footer. Layout unchanged; the 5-fact strip was removed.
- Overrides sit at the end of `catalogue/catalogue.css`. PDFs rebuilt, one A4 page each.

### Footer redesign (cleaner)
- **Layout:** two columns instead of two stacked rows. Left: company name, tax code, Bộ Công Thương badge. Right: "Liên hệ / Contact" heading over the five links in a 2-column grid, ending on the CONTACT SALES edge.
- **Sizes:** links 16px with 20px icons (were 18 / 24px); name 16px / 600; tax 14px; badge 44px.
- **Phones:** one centred column with a thin divider before the contacts; links wrap (no overflow at 360px).
- **Files:** `src/components/footer.js`, `src/styles/footer.css`, `catalogue/catalogue.css` (print sizes). Catalogue PDFs rebuilt, still one A4 page each.
- **Checked:** 1440, 1280, 1024, 768, 390 and 360px, EN and VI. Template §10 updated.
- **Catalogue:** keeps the **contacts only** ("Liên hệ / Contact" + five links in one row); the company name, tax code and badge are on the site footer only. PDFs rebuilt, one A4 page each.

### Footer legal row (required)
- **Why:** third-party payment method providers (card, PayPal, ZaloPay, bank transfer) check every website for the operating company's details before approving the merchant account. The legal row is therefore now **required on every product site**, and the template (§10 and its §15 checklist item) was updated to say so.
- **What it shows**, under the five contact links:
  - **Công ty Cổ phần Đầu tư Thương mại Dịch vụ và Tư vấn Đỗ Lê Vũ** — the legal name, kept in Vietnamese on both pages
  - **Mã số thuế / Tax code: 0307940363**
  - the **"Đã thông báo Bộ Công Thương"** badge, linking to https://online.gov.vn/Home/WebDetails/143205 (new tab)
- **Data:** `src/data/corporate.js` (`legal_name`, `tax_code`, `moit_href`) and `assets/badges/bo-cong-thuong-da-thong-bao.png`.
- **Layout:** the badge's right edge lines up with the contact links and CONTACT SALES; on phones the row is stacked and centred.
- **Checked:** at 1440, 768 and 390px, EN and VI.

### Catalogue (PDF) — rebuilt from the site
- **How it's made:** the supplied PDF is replaced by a one-page A4 catalogue generated from `catalogue/catalogue.html`. It uses the landing page's theme and reads the site's own data:
  - standard mixtures with the −10% prices
  - the 18 gases, balance gases and refillable cylinders of the mixture builder
  - the contact links from the site footer (no legal block)
- **Files:** English `assets/calibration-gas-catalogue-en.pdf` and Vietnamese (new) `assets/calibration-gas-catalogue-vi.pdf`. Each is 1 page, about 2.9 MB.
- **Links:** the VI page links the VI PDF, the EN page the EN PDF (`src/lib/product-profile.js`).
- **Rebuild** after any price, gas or contact change: `node scripts/build-catalogue.mjs` (uses the installed Chrome or Edge).
- Custom-mix prices are not printed while they are placeholders.

### "Why Handyman" story section (template §1.2)
- **What it is:** `src/components/why-handyman.js` and `src/styles/feature-section.css`, copied from HandyPad's "Why HandyPad". It **replaces** the "Hiệu chuẩn đáng tin cậy" feature section, since a page has one or the other.
- **Sentences:**
  - "Thành phần, nồng độ và dung tích linh hoạt, van BS4." / "Flexible composition, concentration and size, BS4 valve."
  - "Sử dụng ổn định trong 12 tháng." / "Stable for 12 months of use."
  - "Nạp đầy lại bình đơn giản." / "Easy cylinder refills."
- **One flowing paragraph** (no line break before sentence 3), at the business's request. S1 + S2 are longer than one line at 1200px, so the template's 2-line rule is not met — accepted.
- **Photos:** in `src/assets/products/calibration-gas/why/`, resized to JPEG/PNG ≤ 1600px. Photos 2 and 8 were swapped so that no photo is trimmed more than 2% (rule ≤ 15%).
  - Set 1: pressure gauge · Handyman cylinder range · regulator
  - Set 2: detector calibration · detector alarm · cylinder kit
  - Set 3: cylinders cut-out · cylinder group · gas manifold
- **Still needed:**
  - **9 slogan pictures** (lettering on white, 1440 × 1080). Until then the tiles show photos only.
  - **Photo 6** (Air Liquide / Calgaz text) and **photo 7** (MESA-branded cylinders) are stand-ins to replace.
  - Photos 3, 4 and 5 are small (576–715px wide), and `cylinders-cutout.png` is 576 KB (over the 350 KB target).
- **Tests:**
  - **Passed:** 1 (same heights, 16px gaps, container edges), 2 (crops ≤ 2%), 4 (S3 glides through 27 positions in about 1.7s), 6 (autoplay 1→2→3→1, 3s each), 7 (hover pauses, resumes after 3s), 8 (650px drag, nearest sentence lights), 11 (no page errors, all photos load, no horizontal scroll).
  - **Partly checked:** 5 (gradient on hover confirmed, but autoplay moved during the check) and 10 (reduced motion is ignored in the code by design, but not emulated).
  - **Not testable yet:** 9 (no slogans).
  - **Not met:** 3, because of the sentence length.
  - The preview pane runs animation frames at 1 fps when off screen, so 4, 6 and 7 ran in a test frame that stubs animation frames and the visibility observer.

### Hero text
- **Heading:** "BÌNH KHÍ CHUẨN" / "CALIBRATION GAS CYLINDERS"
- **Body:** "Bình khí dành cho kiểm tra và hiệu chuẩn thiết bị đo khí. Linh hoạt theo thành phần, nồng độ và dung tích; bình có thể nạp đầy lại." / "Cylinders for bump testing and calibrating gas detectors. Flexible in composition, concentration and size; refillable when needed."
- The body is capped at 480px so it never runs over the cylinders in the photo.

### Mixture builder
- **Step 1** has a sixth tile, "+ Custom mixture", next to the 5 standard mixtures.
- **% LEL was removed:** gases are entered in % or ppm only, and methane in the standard mixtures is now shown in % vol (CH₄ 2.5% / 3%).
- **Balance gas options:** Nitrogen, Argon, Helium, Hydrogen and **Khác / Other** (free text, required when chosen). Synthetic air was removed.
- **Note:** typed "Other" names are not checked against the gases in the mix.

### Open questions
- **Page title:** `index.html` has "Bình khí hiệu chuẩn cho thiết bị kỹ thuật có thể nạp đầy lại | Handyman", but `src/main.js` sets "Khí chuẩn cho thiết bị đo khí | Handyman" after load. Choose one.


## Default language: Vietnamese — 2026-12-02
- The page opens in **Vietnamese** with prices in ₫. English (with US$ prices and PayPal) is at `?lang=en` or via the EN button. Any other or missing `lang` value falls back to Vietnamese.
  - **This deviates from template §8**, where English is the default; it was a business decision for this product.
  - The language rule is one line in `src/lib/locale.js`.
- `index.html` is now in Vietnamese (`<html lang="vi">`, title, meta description, loading message, skip link, no-JavaScript notice), so search engines and the first paint show Vietnamese. On the English page, `src/main.js` swaps in the English title and description.
  - VI title: "Khí chuẩn cho thiết bị đo khí | Handyman" (40 characters).
  - VI description: 149 characters.
- Shared links to the English page must include `?lang=en`.

## Gas mixture builder — 2026-12-02
The ORDER section is now a mixture builder (`src/components/mix-builder.js`), replacing the fixed "Choose a mixture" list. Steps: **1 Build your mixture → 2 Choose cylinder size → 3 Review and add → 4 Contact & Shipping → 5 Payment.**

- **Gases:** 18 common industrial calibration gases (O₂, CO, CO₂, H₂S, CH₄, propane, isobutane, pentane, H₂, SO₂, NO, NO₂, NH₃, Cl₂, HCN, isobutylene, THF, octane). Each is entered in % vol or ppm (% LEL was removed on 2026-12-02 at your request). Up to 10 gases per mixture.
- **100% limit:** every entry is converted to % vol. If the gases add up to more than 100%, an error shows and the later steps lock. The remainder is the balance gas, shown on a bar under the rows.
- **Balance gas** (fills the mix up to 100%): Nitrogen (N₂), Argon (Ar), Helium (He), Hydrogen (H₂), or **Other (write your own)**.
  - "Other" shows a text box (max 60 characters). It must be filled in before step 2 unlocks; if it is left empty, "Enter the balance gas you need." appears.
  - The typed name goes into the product name, the total line and the order recipe (`balance: "other"`, `balanceText`).
  - A balance gas cannot also be in the mix: Hydrogen balance with H₂ added shows an error and locks step 2. Typed "Other" names are free text and are not checked against the gases — sales should check them.
  - Synthetic air was removed on request (2026-12-02).
  - The balance gas does not change the price in the placeholder pricing.
- **Methane in the standard mixtures** is now shown in % vol: "CH₄ 50% LEL" → "CH₄ 2.5%", "CH₄ 60% LEL" → "CH₄ 3%" (at 100% LEL = 5% vol). The two multi-gas product names were updated to match; the spreadsheet's original names are kept in the data.
- **Standard mixtures:** the 5 catalogue mixtures are quick-start buttons. Ordered unchanged in one of their catalogue sizes, they are the real SKU, with its product code and spreadsheet price. Any change makes it a custom mixture with a reference such as `CUSTOM-AE918F`.
- **Custom mixture tile:** a sixth tile, "+ Custom mixture" (dashed border), sits beside the 5 standard ones. Clicking it clears the gases and puts the cursor on "Add a gas". It is highlighted while chosen, or whenever the gases match no standard mixture.
- **All cylinders are refillable:** the Outright/Refillable step is gone, and the 6 THF/Octane SKUs are now "Refillable cylinder" at unchanged prices. Any mixture can go in 3 L steel, 8 L aluminium or 10 L steel.
- **Order and checkout:** custom mixtures go into the order like any product. They are kept across reloads (browser storage `calibration-gas.custom-mixes.v1`), and each order line sends its recipe to checkout as `customMix` (gases, values, units, balance gas, size).
- **⚠ Custom mixture prices are PLACEHOLDERS.** List price = cylinder (3 L 50.000.000 ₫ · 8 L 14.400.000 ₫ · 10 L 43.000.000 ₫) + 3.000.000 ₫ per gas, then −10% like every product. USD = VND ÷ 26,000. These values were picked so a standard mixture rebuilt by hand costs the same as its SKU. **Replace them with your real prices** in `src/data/custom-mix.js` (`CUSTOM_PRICING`: one price per cylinder and one per gas), then set `confirmed: true`.
- The gas list, units and presets are all in `src/data/custom-mix.js`; adding a gas means adding one line there.
- The hero's first fact now reads "18 gases to mix".
- The old fixed-mixture selector files (`product-configurator.js`, `edition-purchase.js`, `configurator-step.js`, `size-matrix.js`, `src/configurator/`) are no longer used by this page but are kept because they are shared template code.

Tested in the preview (EN and VI, 1440px and 390px, no console errors):
- A preset resolves to its SKU (23.3.4.1.3286, US$1,017.90).
- Editing it gives a custom reference.
- O₂ 99% → "more than 100%" error and locked steps; 0 → "above 0" error.
- A from-scratch SO₂ 25 ppm + C₃H₈ 50% LEL (before % LEL was removed) in synthetic air, 10 L, is added to the order, survives a reload, shows translated in VI, and carries `customMix` in the order payload.
- Exactly one locked-step hint shows at a time.

## Template update — 2026-10-03
The site was brought in line with the template dated 2026-10-03 (changes first made on HandyPad). The code was ported from the Hyperion reference by a three-way merge of its 16 changed files, so the checkout, footer and summary code stays identical to Hyperion apart from our storage keys and the locked-step fix.

| Change | Result on this site |
|---|---|
| Pricing (§12.2) | Every price is list price × 0.9, applied once in `src/main.js` (`PRICE_FACTOR = 0.9`). `products.json` keeps the spreadsheet list prices. Checked for all 8 SKUs: 50.400.000 ₫ · 44.100.000 ₫ · 31.500.000 ₫ · 26.460.000 ₫. |
| No deposit (§1.1, §12.2) | The Deposit / Pay in full choice is removed. "Amount due now" is the full order total. |
| Payment step (§12.3) | Method rows with app icons (`assets/pay/`): Card · PayPal (English/USD page only) · ZaloPay · Bank Transfer, then one `PAY` button that opens the method's pop-up. Payment is still in simulation mode (`src/checkout/config.js`). |
| VAT invoice (§12.1) | Checkbox under Shipping address. When ticked, Company and Tax code are required (Vietnam: 10 or 13 digits). The tax code is kept if the box is unticked and ticked again, and survives a reload. |
| Footer (§10) | One ocean band with five links: info@dlvcorp.com · Handyman.vn · Facebook · WhatsApp · Zalo, with a "Contact:" label from 1024px up. The brand line, tax code, address and copyright line are gone. |
| Zalo link (§1.1) | CONTACT SALES → Zalo opens `zalo.me/84347099905` (the sales phone number), not the Zalo OA. |
| Order Summary (§6.5.1) | The product list keeps one height while the totals area changes. Measured with 4 products at 768, 1024, 1280 and 1440px: same list height with the VAT box ticked and unticked, and the card stays on screen. Hyperion's `--summary-chrome` values (320 / 350px) fit our longer product names, so they are unchanged. |
| Favicons and meta (HandyPad, 1 Oct — not in the template text) | The Handyman favicon set from HandyPad is in `assets/ico/` and linked from `index.html` (phone, tablet, browser-tab and Windows-tile sizes, plus a web manifest named "Handyman Calibration Gas"). The manifest icon paths were made relative, because HandyPad's copy points at the site root. The hero photo is preloaded, and the meta description now ends with "Order online." (147 characters). The old single `favicon.png` is no longer linked. |
| Template file | `docs/landing-page-template.md` is now the 3 Oct version, with our locked-step defect notes (§9.5, §15, Appendix A) kept. |

**Not applied:** the Story section (§1.2) — the business chose to keep the current feature section. The specs catalogue build (§12.4) — this product's catalogue is a supplied PDF, see item 1 below.

## Needs your input or review
| # | Item | Detail |
|---|---|---|
| 1 | **Catalogue PDF** | ✅ Rebuilt from the site on 2026-12-02 (EN + VI, one A4 page each, −10% prices, current contacts and legal footer) — see "Recent changes". |
| 2 | **USD list prices are ESTIMATES** | USD list = VND ÷ 26,000, rounded: 56M → US$2,154 · 49M → US$1,885 · 35M → US$1,346 · 29.4M → US$1,131. The site shows them × 0.9 (US$1,938.60 · US$1,696.50 · US$1,211.40 · US$1,017.90). Replace the list prices in `data-source/calibration-gas.json`, then run `node scripts/build-calibration-gas-data.mjs`. |
| 3 | **Deposit** | ✅ Resolved on 2026-10-03: there is no deposit any more; orders are paid in full (template §12.2). |
| 4 | **Spreadsheet check** | 23.3.4.1.79 (10 L, THF 1.0%) says "Content of gas: 12.00 liters", but the other 10 L rows say 40.00. It is kept as supplied in the source data; it is not shown on the page. |
| 5 | **Spreadsheet check** | The 3 L cylinders are priced above the 10 L ones (56M vs 49M VND), and 3 L THF 1.5% is 35M while the other two 3 L cylinders are 56M. Please confirm. |
| 6 | **Vietnamese copy** | Needs review by a Vietnamese speaker: `docs/translation-review-calibration-gas.md`. |

## Deviations from the template
- **Hero:** built to match the approved mockup (2026-09-25):
  - Eyebrow "CALIBRATION GAS **BY HANDYMAN**".
  - Three-line headline "Certified calibration gas / for accurate, reliable / detectors."
  - One-line intro, then ORDER → and DOWNLOAD CATALOGUE ↓ buttons.
  - A facts strip: **5** mixtures available · **3 · 8 · 10 L** cylinder sizes · **BS4 VALVE** supplied · **12 MONTHS** stability / expiry. The first two are computed from the product data.
  - A gas card, top right, showing 23.3.4.1.3286 (O₂ 20.9%, CO 500 ppm, H₂S 50 ppm, CH₄ 3%, CO₂ 2.5%), read from the product data.
  - The intro paragraph, the facts strip and the gas card deliberately break template §1.1 ("no paragraph text, no statistics") because the business asked for this design.
- **Hero photo:** wide version with the accurate handyman.vn logo, supplied 2026-09-28. It is saved as `src/assets/products/calibration-gas/hero.webp` (2000 × 674, about 3 : 1, 223 KB; cylinders at 51.6–74.25% of the width) under the §3.3 navy overlay. It has Handyman logos on the cylinders and **no faded edges**.
  - It is below the template's 2400px width, so a larger export would look sharper on very wide screens.
  - **Facts** sit in one glass panel as a 2 × 2 grid (icon, bold value, one-line label).
  - **Gas card** is a compact glass panel (184px wide, 16px text, 42% navy tint with background blur). It sits inside the content column, so its right edge equals the header's CONTACT SALES edge, and it stays 16px clear of the cylinders. It shows from 1280px up.
  - **Photo placement (≥ 1280px):** the photo is zoomed and positioned in CSS (`.hero-backdrop-photo`) so the cylinders end 8px left of the card and the photo still covers the whole hero. Zoom is 0.91 up to about 1700px and rises to 1.13 at 1920px.
  - **Below 1280px:** the photo covers the hero, positioned so the cylinders stay right of the copy.
  - **Measured** at 360–1920px, EN and VI: the photo covers the hero at every width, and no text, facts panel or gas card overlaps a cylinder.
    - The VI headline is capped at 500px and "chính xác" / "tin cậy" are joined with no-break spaces, so it reads "Khí chuẩn có chứng nhận / cho máy đo khí / chính xác, tin cậy."
    - On tablets (768–1023px) the photo is positioned at 35%, so the cylinders clear the intro; 2–4 of the 5 cylinders are fully visible there.
  - If the photo file is ever removed, the hero falls back to the navy motif with the cylinder photo on a light panel.
- **Configurator heading** is "ORDER" / "ĐẶT HÀNG" (was "FIND YOUR CALIBRATION GAS"), at your request.
- **One photo for every SKU and the feature visual:** only `HANDYMAN.8L.CALIBRATIONGAS.webp` exists (1920×1920 on white, 86 KB). The feature visual is shown in a white card because the photo has no transparency.
- **Inherited from Hyperion (still open in Appendix A):**
  - The feature section and configurator still use some `clamp()` / non-token font sizes. The new hero uses 40 / 28 / 14px only.
  - Theme backgrounds are still 1.7–2.6 MB PNGs, not WebP.

## Small template fixes made here (worth porting back to Hyperion)
- `src/components/country-select.js`, `region-select.js`: Enter now picks the only remaining match. Before, typing "viet" + Enter did nothing unless ↓ was pressed first, which contradicts spec §12.1 test 8.
- `src/configurator/progressive-flow.js`: the design step is hidden before a concept is chosen when no concept in the category has more than one design.
- `src/components/product-configurator.js`: picture cards only when the options have different images.
- `src/configurator/size-options.js`: sorts one-number sizes like "8 L".
- **Locked-step hint cards** (`src/lib/locked-steps.js`, `marine-theme.css`): several grey "next step" cards could show at once. The "next locked" step is now set in JavaScript, so exactly one card shows. This is recorded as a known defect in the template (§9.5, §15, Appendix A).

## Checklist (§15) — results
- ✅ Section order is header → hero (dark) → feature (light) → shop (light) → footer (dark). No dark sections are adjacent.
- ✅ Images come only from `src/assets/products/calibration-gas/`. The hero photo is missing (see above).
- ✅ Only the 3 breakpoints are used, and every `max-width` ends in `.98`.
- ✅ Every `t()` string has a VI entry. `?lang=vi` shows VND prices (e.g. 29.400.000 ₫).
- ✅ Footer: five contact links plus the required legal row (company name, tax code, Bộ Công Thương badge), right-aligned to the CONTACT SALES edge (§10, updated 2026-12-02).
- ✅ Hero H1 lines don't wrap at 1024, 1280 or 1440px in EN or VI.
- ✅ No horizontal scroll at 390, 768, 1024 or 1440px.
- ✅ Full order flow tested with real clicks and keyboard in both branches:
  - THF 1.0% + 10 L → 23.3.4.1.79 at US$1,885.
  - Multi-gas O₂ 20.9% + 8 L → 23.3.4.1.3286 at US$1,131.
  - Contact & Shipping by keyboard (Vietnam → Huế) unlocks Payment automatically, with no Continue button.
- ✅ No "IMPA", "ISSA", "lookup" or Hyperion/sign wording in the EN or VI page text.
- ✅ `scrollIntoView` appears only inside the dropdown lists (exempt).
- ⚠️ Screenshots: the hero at 1440px and 390px was checked visually. Screenshots of lower sections could not be captured in this session (the preview pane didn't render them), so layout below the hero was checked by measurement only. Please look over the feature and shop sections at 1440px and 390px.
- ⚠️ Not re-run: the §11.1 glide timing test and the full 10-case §12.1 province suite. That code is unchanged from Hyperion apart from the Enter fix.
