// Assumed average sell-price-to-unit-cost multiple, used to back into weekly unit
// volume from revenue/week + unitCost when no direct unit-sales figure is seeded.
const SELL_PRICE_MULTIPLE = 2.5;

const EXPEDITE_AIR_PREMIUM = 0.35;
const REROUTE_PREMIUM = 0.2;
const INVENTORY_CARRY_RATE = 0.08;
const SHUTDOWN_BUFFER_RATE = 0.05;
const WHATIF_HORIZON_WEEKS = 4;

// Default assumed length of a supplier-shutdown/lane-closure disruption, used
// by the what-if recommendation engine to size revenue-at-risk and safety
// stock coverage. Customizable per-scenario via params.disruptionDurationDays.
const DEFAULT_DISRUPTION_DURATION_DAYS = 14;

module.exports = {
  SELL_PRICE_MULTIPLE,
  EXPEDITE_AIR_PREMIUM,
  REROUTE_PREMIUM,
  INVENTORY_CARRY_RATE,
  SHUTDOWN_BUFFER_RATE,
  WHATIF_HORIZON_WEEKS,
  DEFAULT_DISRUPTION_DURATION_DAYS
};
