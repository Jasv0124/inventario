// Centros de distribución (CD)
export const SEDES = [
  { value: 'galapa', label: 'Galapa' },
  { value: 'arenosa', label: 'Arenosa' },
  { value: 'itagui', label: 'Itagui' },
  { value: 'girardota', label: 'Girardota' },
  { value: 'cartagena', label: 'Cartagena' },
  { value: 'santa_marta', label: 'Santa Marta' },
  // 'ka' era el único K.A (cuenta ka_galapa@rg.com). Conserva su clave para no
  // perder su inventario ni su historial; ahora se muestra como K.A BAQ.
  { value: 'ka', label: 'K.A BAQ' },
  { value: 'ka_ctg', label: 'K.A CTG' },
];

// Bodega central: ubicación propia (no es un CD). Su usuario tiene el stock de
// todos los productos/EPP, los sube, les suma existencias y los despacha a los
// CD. Cada despacho se descuenta de este stock y se suma al CD que lo recibe.
export const SEDE_BODEGA_CENTRAL = 'bodega_central';
export const BODEGA_CENTRAL = { value: SEDE_BODEGA_CENTRAL, label: 'Bodega central' };

// Todas las ubicaciones con inventario: la bodega central y los CD
export const UBICACIONES = [BODEGA_CENTRAL, ...SEDES];

export function isBodegaCentral(sede) {
  return sede === SEDE_BODEGA_CENTRAL;
}

// Cuentas ya creadas que se asignan a una sede por correo. Tiene prioridad
// sobre la sede guardada en la cuenta; sirve para mover una cuenta existente
// (por ejemplo, a la bodega central) sin tener que crearla de nuevo.
const EMAIL_SEDE_FORZADA = {
  'aux.administrativa@distribucionesrg.com': SEDE_BODEGA_CENTRAL, // Sharon
};

export function getForcedSedeByEmail(email) {
  return EMAIL_SEDE_FORZADA[normalizeEmail(email)] || '';
}

export const DEFAULT_SEDE = 'galapa';

const EMAIL_SEDE_MAP = {
  'lauracant@gmail.com': 'galapa',
  'itagui@rg.com': 'itagui',
  'cartagena@rg.com': 'cartagena',
  'ka_galapa@rg.com': 'ka',
  'girardota@rg.com': 'girardota',
  'santamarta@rg.com': 'santa_marta',
  'ka_cartagena@rg.com': 'ka_ctg',
};

const EMAIL_SEDES_MAP = {
  'lauracant@gmail.com': ['galapa', 'arenosa'],
};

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
  return UBICACIONES.find(item => item.value === sede)?.label || sede || 'Sin sede';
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
