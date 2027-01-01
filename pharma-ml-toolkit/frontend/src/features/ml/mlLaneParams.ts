/**
 * Shared parameter-spec contract for the ML specialist lanes' numeric
 * controls (the part23 Stage D §6.3 SuggestedValueInput contract).
 * Bounds, suggestions, and defaults mirror each backend route schema;
 * label/explanation text localizes through each lane's dictionary branch.
 */
export type ParamSpec<K extends string, B extends object> = {
  readonly key: K;
  // (part27 Phase 6, r512-r522) the label/explanation prose rides the
  // live locale through the lane's own dictionary branch (the
  // ``mlSplitCV`` precedent): each field names its two branch keys,
  // and the render site resolves them through the lane binding. The
  // machine contract below (bounds, suggestions, defaults) stays
  // page-local exactly as it shipped.
  readonly labelKey: keyof B;
  readonly explanationKey: keyof B;
  /** Suggested starting values — every one inside the mirrored range. */
  readonly suggestions: readonly number[];
  readonly step: number;
  /** The backend schema's own inclusive bounds (omitted = none declared). */
  readonly min?: number;
  readonly max?: number;
  readonly integer?: boolean;
  /** The schema's own default, surfaced on the hint line and in the list. */
  readonly defaultValue: number;
};
