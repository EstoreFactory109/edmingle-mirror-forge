import { COUNTRY_CODES, countryByCode, flagEmoji } from '@/lib/countryCodes';

/**
 * Country-code dropdown + digit-capped number input.
 *
 * Shared by every phone entry point on the funnel (the contact question, the
 * checkout "your details" edit, and the returning-visitor OTP card) so the
 * dial-code list and the digit-count rule live in exactly one place.
 */
export interface PhoneFieldProps {
  countryCode: string;
  /** National digits only, never including the dial code. */
  phone: string;
  onCountryChange: (code: string, clampedPhone: string) => void;
  onPhoneChange: (digits: string) => void;
  label?: string;
  placeholder?: string;
  autoFocus?: boolean;
}

export default function PhoneField({
  countryCode, phone, onCountryChange, onPhoneChange,
  label = 'WhatsApp number', placeholder = '98765 43210', autoFocus = false,
}: PhoneFieldProps) {
  const country = countryByCode(countryCode);

  return (
    <label>
      <span className="p101-field-label">{label}</span>
      <span className="p101-phone-wrap">
        <select
          className="p101-phone-country"
          aria-label="Country code"
          value={countryCode}
          onChange={(e) => {
            const next = countryByCode(e.target.value);
            // A number typed under one country's dial code is meaningless
            // under another's, and a leftover digit past the new max would
            // silently pass validation for the wrong country — so it is
            // truncated, not carried over.
            onCountryChange(next.code, phone.slice(0, next.digits));
          }}
        >
          {COUNTRY_CODES.map((c) => (
            <option key={c.iso} value={c.code}>
              {flagEmoji(c.iso)} +{c.code}
            </option>
          ))}
        </select>
        <input
          type="tel" inputMode="numeric" maxLength={country.digits} autoComplete="tel-national"
          autoFocus={autoFocus}
          value={phone}
          onChange={(e) => onPhoneChange(e.target.value.replace(/\D/g, '').slice(0, country.digits))}
          placeholder={placeholder} className="p101-phone-input"
        />
      </span>
    </label>
  );
}
