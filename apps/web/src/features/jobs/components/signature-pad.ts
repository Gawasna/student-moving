export interface SignaturePoint {
  x: number;
  y: number;
}

export class SignaturePadController {
  private strokes: SignaturePoint[][] = [];
  private activeStroke: SignaturePoint[] | null = null;

  beginStroke(point: SignaturePoint): void {
    this.activeStroke = [point];
    this.strokes.push(this.activeStroke);
  }

  appendPoint(point: SignaturePoint): SignaturePoint | null {
    if (!this.activeStroke) return null;
    const prev = this.activeStroke[this.activeStroke.length - 1] ?? null;
    this.activeStroke.push(point);
    return prev;
  }

  endStroke(): void {
    this.activeStroke = null;
  }

  clear(): void {
    this.strokes = [];
    this.activeStroke = null;
  }

  hasStrokes(): boolean {
    return this.strokes.some((stroke) => stroke.length > 0);
  }

  getStrokes(): ReadonlyArray<ReadonlyArray<SignaturePoint>> {
    return this.strokes;
  }
}
