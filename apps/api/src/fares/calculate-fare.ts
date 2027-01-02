const PAISA_PER_TAKA = 100;

/**
 * Full fare x chargeable distance / full chargeable distance.
 *
 * Rounding rule: always up to the next whole Taka. A full fare is a whole
 * number of Taka, so the whole route costs exactly the full fare, and even the
 * shortest journey is never free.
 *
 * This formula is a project assumption, so the results are sample fares.
 */
export function calculateFare(
  fullFarePaisa: number,
  km: number,
  fullKm: number,
): number {
  if (!(km > 0 && km <= fullKm)) {
    throw new RangeError(`${km} km is not part of a ${fullKm} km route`);
  }
  // Multiplying first keeps every step before the division a whole number.
  const taka = Math.ceil((fullFarePaisa * km) / (fullKm * PAISA_PER_TAKA));
  return taka * PAISA_PER_TAKA;
}
