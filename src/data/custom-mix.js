// Gas mixture builder data: the gases a customer can mix, balance gases, cylinders and pricing.
// Edit this file to add a gas or change a price; the builder, cart and checkout read it from here.

// Common industrial calibration gases. `unit` is the default unit shown when the gas is added.
// Concentrations are entered in % vol or ppm only (% LEL was removed on 2026-12-02).
// Grouped as in the 2026-12-02 gas advice; the "Add a gas" list shows these groups (GAS_GROUPS).
// Very toxic / unstable gases (HCN, PH₃, ClO₂, N₂O) are not orderable online: see ON_REQUEST_GASES.
export const GAS_GROUPS = Object.freeze([
  { id: 'toxic', name_en: 'Toxic gases', name_vi: 'Khí độc' },
  { id: 'lel', name_en: 'Combustible / LEL', name_vi: 'Khí cháy / LEL' },
  { id: 'oxygen', name_en: 'Oxygen & CO₂', name_vi: 'Oxy & CO₂' },
  { id: 'voc', name_en: 'VOC / PID', name_vi: 'VOC / PID' },
  // Added 2026-12-03 for gas chromatography (natural gas, DGA) and refinery process analyzers.
  { id: 'olefin', name_en: 'Olefins / GC', name_vi: 'Olefin / GC' },
  { id: 'sulfur', name_en: 'Sulfur compounds', name_vi: 'Hợp chất lưu huỳnh' },
]);
export const GASES = Object.freeze([
  { id: 'co', formula: 'CO', name_en: 'Carbon monoxide', name_vi: 'Cacbon monoxit', unit: 'ppm', group: 'toxic' },
  { id: 'h2s', formula: 'H₂S', name_en: 'Hydrogen sulfide', name_vi: 'Hydro sunfua', unit: 'ppm', group: 'toxic' },
  { id: 'so2', formula: 'SO₂', name_en: 'Sulfur dioxide', name_vi: 'Lưu huỳnh dioxit', unit: 'ppm', group: 'toxic' },
  { id: 'nh3', formula: 'NH₃', name_en: 'Ammonia', name_vi: 'Amoniac', unit: 'ppm', group: 'toxic' },
  { id: 'cl2', formula: 'Cl₂', name_en: 'Chlorine', name_vi: 'Clo', unit: 'ppm', group: 'toxic' },
  { id: 'no2', formula: 'NO₂', name_en: 'Nitrogen dioxide', name_vi: 'Nitơ dioxit', unit: 'ppm', group: 'toxic' },
  { id: 'no', formula: 'NO', name_en: 'Nitric oxide', name_vi: 'Nitơ monoxit', unit: 'ppm', group: 'toxic' },
  { id: 'ch4', formula: 'CH₄', name_en: 'Methane', name_vi: 'Metan', unit: '%', group: 'lel' },
  { id: 'c3h8', formula: 'C₃H₈', name_en: 'Propane', name_vi: 'Propan', unit: '%', group: 'lel' },
  { id: 'c4h10', formula: 'C₄H₁₀', name_en: 'n-Butane', name_vi: 'n-Butan', unit: '%', group: 'lel' },
  { id: 'ic4h10', formula: 'i-C₄H₁₀', name_en: 'Isobutane', name_vi: 'Isobutan', unit: '%', group: 'lel' },
  { id: 'c2h6', formula: 'C₂H₆', name_en: 'Ethane', name_vi: 'Etan', unit: '%', group: 'lel' },
  { id: 'c5h12', formula: 'C₅H₁₂', name_en: 'Pentane', name_vi: 'Pentan', unit: '%', group: 'lel' },
  { id: 'ic5h12', formula: 'i-C₅H₁₂', name_en: 'Isopentane', name_vi: 'Isopentan', unit: '%', group: 'lel' },
  { id: 'h2', formula: 'H₂', name_en: 'Hydrogen', name_vi: 'Hydro', unit: 'ppm', group: 'lel' },
  { id: 'o2', formula: 'O₂', name_en: 'Oxygen', name_vi: 'Oxy', unit: '%', group: 'oxygen' },
  { id: 'co2', formula: 'CO₂', name_en: 'Carbon dioxide', name_vi: 'Cacbon dioxit', unit: '%', group: 'oxygen' },
  { id: 'c4h8', formula: 'C₄H₈', name_en: 'Isobutylene (PID)', name_vi: 'Isobutylen (PID)', unit: 'ppm', group: 'voc' },
  { id: 'c6h6', formula: 'C₆H₆', name_en: 'Benzene', name_vi: 'Benzen', unit: 'ppm', group: 'voc' },
  { id: 'c7h8', formula: 'C₇H₈', name_en: 'Toluene', name_vi: 'Toluen', unit: 'ppm', group: 'voc' },
  { id: 'c8h10', formula: 'C₈H₁₀', name_en: 'Xylene', name_vi: 'Xylen', unit: 'ppm', group: 'voc' },
  { id: 'c6h14', formula: 'C₆H₁₄', name_en: 'n-Hexane', name_vi: 'n-Hexan', unit: 'ppm', group: 'voc' },
  { id: 'thf', formula: 'THF', name_en: 'Tetrahydrofuran', name_vi: 'Tetrahydrofuran', unit: '%', group: 'voc' },
  { id: 'octane', formula: 'Octane', name_en: 'n-Octane', name_vi: 'n-Octan', unit: '%', group: 'voc' },
  { id: 'c2h4', formula: 'C₂H₄', name_en: 'Ethylene', name_vi: 'Etylen', unit: 'ppm', group: 'olefin' },
  { id: 'c2h2', formula: 'C₂H₂', name_en: 'Acetylene', name_vi: 'Axetylen', unit: 'ppm', group: 'olefin' },
  { id: 'c3h6', formula: 'C₃H₆', name_en: 'Propylene', name_vi: 'Propylen', unit: '%', group: 'olefin' },
  { id: 'c4h6', formula: '1,3-C₄H₆', name_en: '1,3-Butadiene', name_vi: '1,3-Butadien', unit: 'ppm', group: 'olefin' },
  { id: '1c4h8', formula: '1-C₄H₈', name_en: '1-Butene', name_vi: '1-Buten', unit: 'ppm', group: 'olefin' },
  { id: 'cos', formula: 'COS', name_en: 'Carbonyl sulfide', name_vi: 'Cacbonyl sunfua', unit: 'ppm', group: 'sulfur' },
  { id: 'ch3sh', formula: 'CH₃SH', name_en: 'Methyl mercaptan', name_vi: 'Metyl mercaptan', unit: 'ppm', group: 'sulfur' },
  { id: 'c2h5sh', formula: 'C₂H₅SH', name_en: 'Ethyl mercaptan', name_vi: 'Etyl mercaptan', unit: 'ppm', group: 'sulfur' },
  { id: 'dms', formula: 'DMS', name_en: 'Dimethyl sulfide', name_vi: 'Dimetyl sunfua', unit: 'ppm', group: 'sulfur' },
]);
// Shown as "on request — contact sales"; never orderable online (high toxicity / stability checks).
export const ON_REQUEST_GASES = Object.freeze(['HCN', 'PH₃', 'AsH₃', 'ClO₂', 'N₂O']);

// Balance gas = whatever fills the mixture up to 100%. `gas` links a balance to the same gas in GASES, so it
// cannot be picked as both. 'other' lets the customer type the balance gas they need (BALANCE_OTHER).
export const BALANCE_GASES = Object.freeze([
  { id: 'n2', formula: 'N₂', name_en: 'Nitrogen (N₂)', name_vi: 'Nitơ (N₂)' },
  // Air / zero air: the usual balance for % LEL and PID/VOC gases (2026-12-02 advice).
  { id: 'air', formula: 'Air', formula_vi: 'không khí', name_en: 'Air', name_vi: 'Không khí' },
  { id: 'zero-air', formula: 'Zero air', formula_vi: 'không khí zero', name_en: 'Zero air', name_vi: 'Không khí zero' },
  { id: 'ar', formula: 'Ar', name_en: 'Argon (Ar)', name_vi: 'Argon (Ar)' },
  { id: 'he', formula: 'He', name_en: 'Helium (He)', name_vi: 'Heli (He)' },
  { id: 'h2', formula: 'H₂', name_en: 'Hydrogen (H₂)', name_vi: 'Hydro (H₂)', gas: 'h2' },
]);
export const BALANCE_OTHER = 'other';
export const BALANCE_TEXT_MAX = 60;

// Every cylinder is refillable. Sizes from 2026-12-03: 8 L and 10 L aluminium, 40 L carbon steel.
export const CYLINDERS = Object.freeze([
  { size: '8 L', name_en: '8 L aluminium cylinder', name_vi: 'bình nhôm 8 L', material_en: 'Aluminium', material_vi: 'Nhôm' },
  { size: '10 L', name_en: '10 L aluminium cylinder', name_vi: 'bình nhôm 10 L', material_en: 'Aluminium', material_vi: 'Nhôm' },
  { size: '40 L', name_en: '40 L carbon steel cylinder', name_vi: 'bình thép carbon 40 L', material_en: 'Carbon steel', material_vi: 'Thép carbon' },
]);

export const MAX_GASES = 10;

// Price per cylinder, whatever the mixture (2026-12-03). These are the FINAL prices shown to customers:
// the site's −10% (lib/pricing.js) is NOT applied to them. 8 L = the old 23.3.4.1.3286 shown price.
// USD = VND ÷ USD_RATE_VND, rounded to whole dollars (estimate, like the old SKUs).
export const CUSTOM_PRICING = Object.freeze({
  finalPrices: true,
  cylinderVND: Object.freeze({ '8 L': 26_460_000, '10 L': 42_500_000, '40 L': 48_500_000 }),
  USD_RATE_VND: 26_000,
});

// No standard mixtures since 2026-12-03 (all catalogue SKUs archived): customers build every mixture.
// Kept as an empty map so the "start from a standard mixture" code stays ready if SKUs come back.
export const PRESETS = Object.freeze({});

// Suggested-mixture tiles were removed on 2026-12-03 (customers build every mixture). Kept empty so the tile code stays ready.
export const STARTERS = Object.freeze([]);
