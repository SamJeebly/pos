const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const PHONE_CHARS_REGEX = /^[+]?[\d\s\-()]+$/;
const CODE_REGEX = /^[A-Za-z0-9_-]+$/;
const VEHICLE_REGEX = /^[A-Za-z0-9\s-]+$/;

/**
 * Strips any non-phone characters so users cannot type emails/letters in phone fields.
 */
export function sanitizePhoneInput(value) {
  return String(value || '')
    .replace(/[^0-9+\-\s()]/g, '')
    .slice(0, 20);
}

export function validateText(value, label, { required = false, min = 0, max = 150 } = {}) {
  const str = String(value ?? '');
  const trimmed = str.trim();
  if (required && !trimmed) return `${label} is required.`;
  if (!trimmed) return '';
  if (min && trimmed.length < min) return `${label} must be at least ${min} characters.`;
  if (max && trimmed.length > max) return `${label} cannot exceed ${max} characters.`;
  return '';
}

export function validateEmail(value, { required = false } = {}) {
  const trimmed = String(value ?? '').trim();
  if (required && !trimmed) return 'Email address is required.';
  if (!trimmed) return '';
  if (trimmed.length > 150) return 'Email cannot exceed 150 characters.';
  if (!EMAIL_REGEX.test(trimmed) || trimmed.includes('..')) {
    return 'Enter a valid email address (e.g. name@company.com).';
  }
  return '';
}

export function validatePhone(value, { required = false } = {}) {
  const trimmed = String(value ?? '').trim();
  if (required && !trimmed) return 'Phone number is required.';
  if (!trimmed) return '';
  if (!PHONE_CHARS_REGEX.test(trimmed)) {
    return 'Phone can only contain digits, +, -, spaces, or parentheses.';
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return 'Phone must contain 7–15 digits.';
  }
  return '';
}

export function validateCode(value, label = 'Code') {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.length < 2) return `${label} must be at least 2 characters.`;
  if (trimmed.length > 30) return `${label} cannot exceed 30 characters.`;
  if (!CODE_REGEX.test(trimmed)) {
    return `${label} can only contain letters, numbers, hyphens, or underscores.`;
  }
  return '';
}

export function validateVehicleNumber(value) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.length < 3) return 'Vehicle number must be at least 3 characters.';
  if (trimmed.length > 25) return 'Vehicle number cannot exceed 25 characters.';
  if (!VEHICLE_REGEX.test(trimmed)) {
    return 'Enter a valid vehicle number (letters, numbers, hyphens).';
  }
  return '';
}

export function validatePassword(value, { required = true, label = 'Password' } = {}) {
  const str = String(value ?? '');
  if (required && !str) return `${label} is required.`;
  if (!str) return '';
  if (str.length < 6) return `${label} must be at least 6 characters.`;
  if (str.length > 64) return `${label} cannot exceed 64 characters.`;
  return '';
}

export function getInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return parts.length === 1
    ? parts[0].slice(0, 2).toUpperCase()
    : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatRiderCategory(cat) {
  if (cat === 'OUTLET_LINKED') return 'Outlet-Linked';
  if (cat === 'OPEN') return 'Open (Company-Wide)';
  return cat || '—';
}
