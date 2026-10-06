import { useId, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { COUNTRY_CODES, flagEmoji, type CountryCode } from '@/lib/countryCodes';

/**
 * Dial-code picker: one box with an arrow. The arrow opens the list; typing in
 * the box filters it (by code, country name or ISO letters); Enter or a click
 * picks. Starts empty on purpose — the country must be chosen, never assumed.
 */
export interface CountryCodeComboboxProps {
  /** Dial code without "+", or '' when nothing is picked yet. */
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  className?: string;
}

const label = (c: CountryCode) => `${flagEmoji(c.iso)} +${c.code}`;

function matches(c: CountryCode, query: string): boolean {
  const q = query.trim().toLowerCase().replace(/^\+/, '');
  if (!q) return true;
  return c.code.startsWith(q) || c.name.toLowerCase().includes(q) || c.iso.toLowerCase() === q;
}

export default function CountryCodeCombobox({ value, onChange, disabled, className = '' }: CountryCodeComboboxProps) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  // While focused the box holds what she types; the current pick shows as the placeholder.
  const [focused, setFocused] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const selected = COUNTRY_CODES.find((c) => c.code === value);
  const options = useMemo(() => COUNTRY_CODES.filter((c) => matches(c, query)), [query]);

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  const pick = (c: CountryCode) => {
    onChange(c.code);
    close();
  };

  const openList = () => {
    if (disabled) return;
    setOpen(true);
    setActive(Math.max(0, options.findIndex((c) => c.code === value)));
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return openList();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (options.length ? (i + step + options.length) % options.length : 0));
    } else if (e.key === 'Enter') {
      // Never let Enter in the picker submit the form.
      e.preventDefault();
      if (open && options[active]) pick(options[active]);
    } else if (e.key === 'Escape') {
      close();
    }
  };

  return (
    <div className={`relative shrink-0 ${className}`}>
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label="Country code"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && options[active] ? `${listId}-${options[active].iso}` : undefined}
        autoComplete="off"
        disabled={disabled}
        placeholder={selected ? label(selected) : 'Code'}
        value={focused ? query : selected ? label(selected) : ''}
        onFocus={() => { setFocused(true); setQuery(''); }}
        onClick={openList}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          // A typed query that leaves exactly one country is taken as the pick.
          if (query && options.length === 1) onChange(options[0].code);
          setFocused(false);
          close();
        }}
        className={`h-11 w-full rounded-md border border-gray-200 bg-white pl-3 pr-8 text-sm text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pregnancy101-primary disabled:cursor-not-allowed disabled:opacity-50 ${selected ? 'placeholder:text-gray-900' : 'placeholder:text-gray-400'}`}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label="Show country codes"
        disabled={disabled}
        // mousedown, not click, so the input keeps focus and does not blur-close.
        onMouseDown={(e) => {
          e.preventDefault();
          if (open) return close();
          inputRef.current?.focus();
          openList();
        }}
        className="absolute inset-y-0 right-0 flex w-8 items-center justify-center text-gray-500 disabled:opacity-50"
      >
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 top-full z-50 mt-1 max-h-60 w-60 overflow-auto rounded-md border border-gray-200 bg-white py-1 text-sm shadow-lg"
        >
          {options.length === 0 && <li className="px-3 py-2 text-gray-400">No matching country</li>}
          {options.map((c, i) => (
            <li
              key={c.iso}
              id={`${listId}-${c.iso}`}
              role="option"
              aria-selected={c.code === value}
              onMouseDown={(e) => { e.preventDefault(); pick(c); }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-2 px-3 py-2 ${i === active ? 'bg-pregnancy101-light' : ''} ${c.code === value ? 'font-semibold' : ''}`}
            >
              <span>{flagEmoji(c.iso)}</span>
              <span className="w-12 text-gray-900">+{c.code}</span>
              <span className="truncate text-gray-500">{c.name}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
