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

// Sedes cuyos operadores pueden subir productos/EPP desde su propia cuenta
// (además de entregar), sin tener que entrar como administrador.
//   'todas'  → pueden subir a cualquier sede (CD)
//   'propia' → solo pueden subir a su propia sede
const PERMISOS_CARGA_DE_PRODUCTOS = {
  cartagena: 'todas',
};

export function canUploadProducts(sede) {
  return Boolean(PERMISOS_CARGA_DE_PRODUCTOS[sede]);
}

export function canUploadToAllSedes(sede) {
  return PERMISOS_CARGA_DE_PRODUCTOS[sede] === 'todas';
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
