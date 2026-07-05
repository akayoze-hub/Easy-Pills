// services/carousel.js
//
// Single source of truth for the pill-carousel rotation logic, shared by the
// app (to preview "Rotate 180° (C1→C3)" in dispense confirms) and mirrored by
// the ESP32 firmware (to drive the stepper motor).
//
// Physical model: 4 compartments evenly spaced around a circle, 90° apart.
//   C1 = 0°, C2 = 90°, C3 = 180°, C4 = 270°
// The carousel takes the SHORTEST path — it can turn either direction, so it
// never rotates more than 180°. e.g. C2→C1 is -90° (back), C1→C4 is -90° (back),
// C1→C3 is 180°. The device tracks which compartment is currently aligned to
// the dispense chute in Firestore at users/{uid}/device/info.currentCompartment.

export const SLOTS = ['C1', 'C2', 'C3', 'C4'];

/** Index of a slot in SLOTS, or -1 if unknown. */
export function slotIndex(slot) {
  return SLOTS.indexOf(slot);
}

/**
 * Shortest signed rotation (in degrees) from one slot to another.
 * Positive = one direction (CW), negative = the other (CCW). Always picks the
 * shorter way, so the result is always between -180 and +180.
 *
 * The ESP32 mirrors this: motorSteps = abs(deg) * STEPS_PER_DEGREE, with the
 * sign choosing the motor direction.
 */
export function rotationDelta(fromSlot, toSlot) {
  const from = slotIndex(fromSlot);
  const to   = slotIndex(toSlot);
  if (from < 0 || to < 0) return 0;
  let diff = to - from;          // -3 .. 3
  if (diff > 2)  diff -= 4;       // +3 → -1 (shorter the other way)
  if (diff < -2) diff += 4;       // -3 → +1
  return diff * 90;              // -180 .. 180
}

/** Human-readable rotation description for confirm dialogs. */
export function rotationLabel(fromSlot, toSlot) {
  if (!fromSlot) return '';
  const deg = rotationDelta(fromSlot, toSlot);
  if (deg === 0) return 'Already aligned';
  return `Rotate ${Math.abs(deg)}° ${deg > 0 ? 'CW' : 'CCW'} (${fromSlot}→${toSlot})`;
}
