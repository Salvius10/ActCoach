export function padNumber(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatSeconds(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  return `00:${padNumber(safe)}`;
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function formatScoreValue(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatDelta(delta: number): string {
  const rounded = Math.round(delta * 10) / 10;
  if (rounded === 0) return "±0";
  const abs = Math.abs(rounded);
  return `${rounded > 0 ? "+" : "\u2212"}${Number.isInteger(abs) ? abs : abs.toFixed(1)}`;
}

export function getVerdict(total: number): string {
  if (total >= 85) return "Outstanding delivery.";
  if (total >= 70) return "Strong finish.";
  if (total >= 50) return "Getting warmer.";
  return "Give it another take.";
}

export function toWavDataUrl(base64: string): string {
  return base64.startsWith("data:") ? base64 : `data:audio/wav;base64,${base64}`;
}

export function isResendableError(code: string, resendableCodes: Set<string>): boolean {
  return resendableCodes.has(code) || code.startsWith("HTTP_5");
}
