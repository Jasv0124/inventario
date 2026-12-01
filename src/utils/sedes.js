export const SEDES = [
  { value: 'galapa', label: 'Galapa' },
  { value: 'arenosa', label: 'Arenosa' },
  { value: 'itagui', label: 'Itagui' },
  { value: 'cartagena', label: 'Cartagena' },
  { value: 'ka', label: 'K.A' },
];

export const DEFAULT_SEDE = 'galapa';

const EMAIL_SEDE_MAP = {
  'lauracant@gmail.com': 'galapa',
  'itagui@rg.com': 'itagui',
  'cartagena@rg.com': 'cartagena',
  'ka_galapa@rg.com': 'ka',
};

const EMAIL_SEDES_MAP = {
  'lauracant@gmail.com': ['galapa', 'arenosa'],
};

// Sede que funciona como bodega central: su usuario tiene el stock de todos los
// productos/EPP, los sube, les suma existencias y los despacha a los CD
// (incluida ella misma). Cada despacho descuenta de este stock.
export const SEDE_BODEGA_CENTRAL = 'cartagena';

export function isBodegaCentral(sede) {
  return sede === SEDE_BODEGA_CENTRAL;
}

export function normalizeEmail(email = '') {
  return email.trim().toLowerCase();
}

export function getFallbackSedeByEmail(email) {
  return EMAIL_SEDE_MAP[normalizeEmail(email)] || '';
}

export function getAllowedSedesByEmail(email) {
  return EMAIL_SEDES_MAP[normalizeEmail(email)] || [];
}

export function getSedeLabel(sede) {
  return SEDES.find(item => item.value === sede)?.label || sede || 'Sin sede';
}

export function buildUserDisplayName(nombre, sede) {
  return `${nombre.trim()} [sede:${sede}]`;
}

export function getCleanDisplayName(displayName = '') {
  return displayName.replace(/\s*\[sede:[^\]]+\]\s*$/i, '').trim();
}

export function getSedeFromDisplayName(displayName = '') {
  const match = displayName.match(/\[sede:([^\]]+)\]\s*$/i);
  return match?.[1] || '';
}
