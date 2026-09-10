// Shared profile-completion logic used by the student portal reminder popup.
//
// Signup now only collects the essentials (name, email, WhatsApp, password); the
// remaining details are completed from the profile page. This computes how far
// along that is so we can nudge students to finish — completing the profile is a
// key part of our marketing/engagement strategy.

export interface ProfileCompletionInput {
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  phone?: string | null;
  pregnancy_stage?: string | null;
  trimester?: string | null;
  due_date?: string | null;
  current_pregnancy_week?: number | string | null;
  address?: string | null;
  pincode?: string | null;
  work_profession?: string | null;
}

export interface ProfileCompletionResult {
  /** 0–100, rounded. */
  percent: number;
  /** Human-readable labels of the fields still missing. */
  missing: string[];
  /** Number of completed fields out of total. */
  completed: number;
  total: number;
  isComplete: boolean;
}

const hasValue = (value: unknown): boolean => {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number') return !Number.isNaN(value);
  return true;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Google sign-ups have no phone number, so the server stores a generated UUID as
 * a placeholder (phone is required + unique in the schema). Treat such a value as
 * "not set" so the UI shows an empty field and completion flags it as missing.
 */
export const isPlaceholderPhone = (phone?: string | null): boolean =>
  !!phone && UUID_RE.test(phone.trim());

/** Real, user-provided phone (i.e. not blank and not the UUID placeholder). */
export const hasRealPhone = (phone?: string | null): boolean =>
  hasValue(phone) && !isPlaceholderPhone(phone);

/**
 * Funnel accounts are created from a phone number alone, so they carry a
 * synthetic address on a reserved .invalid domain. It is not deliverable and
 * must never be shown to the user or counted as a completed field — the same
 * problem isPlaceholderPhone exists to solve for Google signups.
 */
const PLACEHOLDER_EMAIL_RE = /@funnel\.[a-z0-9.-]+\.invalid$/i;

export const isPlaceholderEmail = (email?: string | null): boolean =>
  !!email && PLACEHOLDER_EMAIL_RE.test(email.trim());

export const hasRealEmail = (email?: string | null): boolean =>
  hasValue(email) && !isPlaceholderEmail(email);

/**
 * Compute profile completion. `medical_conditions` is intentionally excluded —
 * it is genuinely optional ("if any"), so requiring it would make 100% unreachable
 * for students with no conditions.
 */
export const computeProfileCompletion = (
  profile: ProfileCompletionInput | null | undefined,
): ProfileCompletionResult => {
  const p = profile ?? {};

  // Base fields every student should have (name/contact come from signup; the
  // rest are completed from the profile page).
  const fields: Array<{ label: string; value: unknown }> = [
    { label: 'First name', value: p.first_name },
    { label: 'Last name', value: p.last_name },
    { label: 'Email', value: hasRealEmail(p.email) ? p.email : '' },
    // Use the real-phone check so the Google placeholder UUID counts as missing.
    { label: 'WhatsApp number', value: hasRealPhone(p.phone) ? p.phone : '' },
    { label: 'Pregnancy stage', value: p.pregnancy_stage },
    { label: 'Address', value: p.address },
    { label: 'Pincode', value: p.pincode },
    { label: 'Work profession', value: p.work_profession },
  ];

  // Pregnancy-specific fields only count when the stage is "Pregnant".
  if (p.pregnancy_stage === 'Pregnant') {
    fields.push(
      { label: 'Trimester', value: p.trimester },
      { label: 'Expected due date', value: p.due_date },
      { label: 'Current pregnancy week', value: p.current_pregnancy_week },
    );
  }

  const total = fields.length;
  const missing = fields.filter((f) => !hasValue(f.value)).map((f) => f.label);
  const completed = total - missing.length;
  const percent = total === 0 ? 100 : Math.round((completed / total) * 100);

  return { percent, missing, completed, total, isComplete: missing.length === 0 };
};
