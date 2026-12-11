// Reportes en Excel compartidos por el panel del admin y el de los operadores,
// para que ambos descarguen el inventario y el historial con el mismo formato.
import { getSedeLabel } from './sedes';

// Una fila por cada género y talla; los productos sin tallas van en una sola fila.
export function filasInventario(productos) {
  const filas = [];
  productos.forEach(p => {
    if (!p.tallas || Object.keys(p.tallas).length === 0) {
      filas.push({
        Producto: p.nombre || 'Sin nombre',
        Sede: getSedeLabel(p.sede),
        Género: 'N/A',
        Talla: 'N/A',
        Cantidad: p.cantidad || 0,
      });
      return;
    }

    Object.keys(p.tallas || {}).forEach(genero => {
      Object.keys(p.tallas[genero] || {}).forEach(talla => {
        filas.push({
          Producto: p.nombre,
          Sede: getSedeLabel(p.sede),
          Género: genero,
          Talla: talla,
          Cantidad: p.tallas[genero][talla].cantidad,
        });
      });
    });
  });
  return filas;
}

// Los registros del historial, del más reciente al más antiguo, con la fecha legible.
export function filasHistorial(registros) {
  return [...registros]
    .sort((a, b) => fechaEnMs(b.fecha) - fechaEnMs(a.fecha))
    .map(h => ({
      ...h,
      fecha: h.fecha?.toDate ? h.fecha.toDate().toLocaleString() : 'N/A',
    }));
}

export async function descargarExcel(filas, hoja, nombreArchivo) {
  const XLSX = await import('xlsx');
  const ws = XLSX.utils.json_to_sheet(filas);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, hoja);
  XLSX.writeFile(wb, nombreArchivo);
}

function fechaEnMs(fecha) {
  if (!fecha) return 0;
  if (typeof fecha.toDate === 'function') return fecha.toDate().getTime();
  if (fecha.seconds) return fecha.seconds * 1000;
  const date = new Date(fecha);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}
