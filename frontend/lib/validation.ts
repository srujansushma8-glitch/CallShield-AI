const OTP_SIX_DIGIT_RE = /(?<!\d)\d{6}(?!\d)/;
const LONG_NUMBER_RE = /(?:\d[\s-]*){12,}/;
const SIX_DIGIT_CODE_RE = /^\d{6}$/;

/**
 * Checks approval notes for 6-digit OTP codes or 12+ digit card/account sequences
 * before sending data to the backend.
 */
export function hasSensitiveNotePattern(note: string): string | null {
  if (OTP_SIX_DIGIT_RE.test(note)) {
    return "Do not include 6-digit OTP or verification codes in the note.";
  }
  if (LONG_NUMBER_RE.test(note)) {
    return "Do not include 12+ digit card or bank account numbers in the note.";
  }
  return null;
}

/**
 * Validates optional currency amount input for approval requests.
 */
export function validatePositiveAmount(rawAmount: string): string | null {
  const trimmed = rawAmount.trim();
  if (!trimmed) return null;
  const numeric = Number(trimmed);
  if (Number.isNaN(numeric) || numeric <= 0) {
    return "Amount must be a positive number.";
  }
  return null;
}

/**
 * Validates a 6-digit Proof-of-Person verification code.
 */
export function validateSixDigitCode(rawCode: string): string | null {
  if (!SIX_DIGIT_CODE_RE.test(rawCode.trim())) {
    return "Enter the 6-digit code read out by your family member.";
  }
  return null;
}
