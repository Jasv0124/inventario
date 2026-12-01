// Utilidades compartidas para productos con tallas por género.
// Estructura: producto.tallas = { [genero]: { [talla]: { cantidad } } }

export function getVariantes(producto) {
  return Object.entries(producto?.tallas || {}).flatMap(([genero, tallas]) => (
    Object.entries(tallas || {}).map(([talla, data]) => ({
      genero,
      talla,
      cantidad: data?.cantidad || 0
    }))
  ));
}

export function getVariantKey(genero, talla) {
  return `${genero}::${talla}`;
}

export function getNormalizedVariantKey(genero, talla) {
  return getVariantKey(genero.trim().toLocaleLowerCase(), talla.trim().toLocaleLowerCase());
}

export function cloneTallas(tallas) {
  return Object.fromEntries(Object.entries(tallas || {}).map(([genero, variantes]) => [
    genero,
    Object.fromEntries(Object.entries(variantes || {}).map(([talla, data]) => [talla, { ...(data || {}) }]))
  ]));
}

export function formatProductDate(value) {
  if (!value) return 'Fecha no disponible';
  const date = value?.toDate ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Fecha no disponible';
  return date.toLocaleString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}
