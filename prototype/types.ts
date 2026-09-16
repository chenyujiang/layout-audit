// PROTOTYPE — throwaway. Answers ticket #7: what are the right thresholds,
// and does the measure/judge split hold up against real pages?

export type RuleId =
  | 'horizontal-overflow'
  | 'viewport-clipping'
  | 'text-clipping'
  | 'tap-target-size'
  | 'image-distortion'
  | 'font-too-small'
  | 'collapsed-whitespace';

export type DeviceId = 'desktop' | 'tablet-portrait' | 'tablet-landscape' | 'phone';
export type Engine = 'chromium' | 'webkit';
export type Severity = 'error' | 'warning' | 'info';

/** One element, measured in the browser. Plain data: no DOM references. */
export type ElementMeasurement = {
  i: number;
  parent: number;
  sel: string;
  label: string;
  tag: string;
  /** viewport coordinates */
  rect: { x: number; y: number; w: number; h: number };
  scrollW: number;
  scrollH: number;
  clientW: number;
  clientH: number;
  fontSize: number;
  overflowX: string;
  overflowY: string;
  display: string;
  visibility: string;
  opacity: number;
  position: string;
  /** has a direct, non-whitespace text child node */
  hasText: boolean;
  textLen: number;
  interactive: boolean;
  /** an <a>/<button> sitting inside a run of prose, rather than a standalone control */
  inlineInText: boolean;
  childCount: number;
  descendantTextLen: number;
  img: { natW: number; natH: number; complete: boolean; broken: boolean; src: string } | null;
};

export type PageSnapshot = {
  url: string;
  title: string;
  device: DeviceId;
  engine: Engine;
  authMode: 'anonymous' | 'authenticated';
  capturedAt: string;
  viewport: { w: number; h: number };
  doc: { scrollW: number; clientW: number; scrollH: number; clientH: number };
  degraded: boolean;
  readiness: { gatedAt: number | null; quiescedAt: number | null };
  elements: ElementMeasurement[];
};

export type Finding = {
  id: string;
  rule: RuleId;
  severity: Severity;
  url: string;
  device: DeviceId;
  engine: Engine;
  authMode: 'anonymous' | 'authenticated';
  selector: string;
  label: string;
  boundingBox: { x: number; y: number; width: number; height: number };
  details: Record<string, number | string>;
  message: string;
  degraded: boolean;
};

export type Thresholds = {
  overflowTolerancePx: number;
  clippingTolerancePx: number;
  minClippedWidthPx: number;
  textClippingTolerancePx: number;
  minTapTargetPx: number;
  imageAspectTolerance: number;
  minFontSizePx: number;
  collapsedMinDescendantTextLen: number;
};

export type IgnoreEntry = {
  rule?: RuleId;
  urlPattern?: string;
  selector?: string;
  reason: string;
};
