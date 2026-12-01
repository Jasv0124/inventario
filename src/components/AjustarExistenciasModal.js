import React, { useEffect, useState } from 'react';
import { collection, doc, getDocs, orderBy, query, runTransaction } from 'firebase/firestore';
import { Clock3, Loader2, PackagePlus, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { auth, db } from '../firebase';
import { DEFAULT_SEDE, getSedeLabel } from '../utils/sedes';
import { cloneTallas, formatProductDate, getNormalizedVariantKey, getVariantKey, getVariantes } from '../utils/productos';
import { Alert, Badge, Field, Modal } from './ui';

const ERRORES_CONOCIDOS = [
  'El producto ya no existe',
  'Una de las tallas nuevas ya existe',
  'El ajuste no puede dejar existencias negativas',
];

/**
 * Modal para ajustar las existencias de un producto y ver su historial de ajustes.
 * - `soloSumar`: solo permite agregar unidades (uso de la bodega central).
 *   Sin él, también permite restar (uso del administrador).
 */
function AjustarExistenciasModal({ producto, onClose, onSaved, soloSumar = false }) {
  const variantes = getVariantes(producto);
  const [cantidadesAgregar, setCantidadesAgregar] = useState(() => (
    variantes.length === 0
      ? { general: '' }
      : Object.fromEntries(variantes.map(variante => [getVariantKey(variante.genero, variante.talla), '']))
  ));
  const [nuevasVariantes, setNuevasVariantes] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);
  const [historialExistencias, setHistorialExistencias] = useState([]);
  const [loadingHistorial, setLoadingHistorial] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const cargarHistorial = async () => {
      try {
        setLoadingHistorial(true);
        const snapshot = await getDocs(query(
          collection(db, 'productos', producto.id, 'historialExistencias'),
          orderBy('fecha', 'desc')
        ));
        if (!cancelled) setHistorialExistencias(snapshot.docs.map(item => ({ id: item.id, ...item.data() })));
      } catch (e) {
        console.error(e);
        if (!cancelled) setHistorialExistencias([]);
      } finally {
        if (!cancelled) setLoadingHistorial(false);
      }
    };
    cargarHistorial();
    return () => { cancelled = true; };
  }, [producto.id]);

  const guardarExistencias = async () => {
    const cantidades = Object.fromEntries(
      Object.entries(cantidadesAgregar).map(([key, value]) => [key, Number.parseInt(value, 10) || 0])
    );
    const totalAgregar = Object.values(cantidades).reduce((total, cantidad) => total + cantidad, 0);
    const variantesNuevasLimpias = nuevasVariantes.map(variante => ({
      ...variante,
      genero: variante.genero.trim(),
      talla: variante.talla.trim(),
      cantidad: Number.parseInt(variante.cantidad, 10) || 0
    }));
    const totalNuevasVariantes = variantesNuevasLimpias.reduce((total, variante) => total + variante.cantidad, 0);
    const clavesExistentes = new Set(variantes.map(variante => getNormalizedVariantKey(variante.genero, variante.talla)));
    const clavesNuevas = variantesNuevasLimpias.map(variante => getNormalizedVariantKey(variante.genero, variante.talla));

    if (soloSumar && Object.values(cantidades).some(cantidad => cantidad < 0)) {
      setError('Solo puedes sumar unidades (usa números positivos)');
      return;
    }
    if (variantesNuevasLimpias.some(variante => !variante.genero || !variante.talla || variante.cantidad <= 0)) {
      setError('Completa el género, la talla y una cantidad mayor que cero para cada talla nueva');
      return;
    }
    if (clavesNuevas.some(clave => clavesExistentes.has(clave)) || new Set(clavesNuevas).size !== clavesNuevas.length) {
      setError('Una de las tallas nuevas ya existe o está repetida');
      return;
    }
    const hayAjustes = Object.values(cantidades).some(cantidad => cantidad !== 0);
    const dejaStockNegativo = variantes.some(variante => (
      variante.cantidad + (cantidades[getVariantKey(variante.genero, variante.talla)] || 0) < 0
    ));

    if (!hayAjustes && totalNuevasVariantes === 0) {
      setError(soloSumar ? 'Ingresa cuántas unidades vas a sumar' : 'Ingresa una cantidad diferente de cero');
      return;
    }
    if (dejaStockNegativo || (variantes.length === 0 && (producto.cantidad || 0) + totalAgregar < 0)) {
      setError('El ajuste no puede dejar existencias negativas');
      return;
    }

    try {
      setIsSaving(true);
      setError(null);
      const productoRef = doc(db, 'productos', producto.id);
      const historialRef = doc(collection(productoRef, 'historialExistencias'));
      const productoActualizado = await runTransaction(db, async transaction => {
        const snapshot = await transaction.get(productoRef);
        if (!snapshot.exists()) throw new Error('El producto ya no existe');

        const actual = snapshot.data();
        const nuevasTallas = cloneTallas(actual.tallas);
        const clavesActuales = new Set(getVariantes(actual).map(variante => (
          getNormalizedVariantKey(variante.genero, variante.talla)
        )));

        if (variantesNuevasLimpias.some(variante => clavesActuales.has(getNormalizedVariantKey(variante.genero, variante.talla)))) {
          throw new Error('Una de las tallas nuevas ya existe');
        }

        variantes.forEach(({ genero, talla }) => {
          const cantidad = cantidades[getVariantKey(genero, talla)] || 0;
          if (!nuevasTallas[genero]) nuevasTallas[genero] = {};
          const cantidadActual = Number.parseInt(nuevasTallas[genero]?.[talla]?.cantidad, 10) || 0;
          if (cantidadActual + cantidad < 0) throw new Error('El ajuste no puede dejar existencias negativas');
          nuevasTallas[genero][talla] = {
            ...(nuevasTallas[genero][talla] || {}),
            cantidad: cantidadActual + cantidad
          };
        });

        variantesNuevasLimpias.forEach(({ genero, talla, cantidad }) => {
          if (!nuevasTallas[genero]) nuevasTallas[genero] = {};
          nuevasTallas[genero][talla] = { cantidad };
        });

        const cantidadActualTotal = Number.parseInt(actual.cantidad, 10) || 0;
        const cantidadActualizada = cantidadActualTotal + totalAgregar + totalNuevasVariantes;
        if (cantidadActualizada < 0) throw new Error('El ajuste no puede dejar existencias negativas');

        const conTallas = variantes.length > 0 || variantesNuevasLimpias.length > 0;
        const actualizado = {
          ...actual,
          cantidad: cantidadActualizada,
          fechaActualizacion: new Date(),
          ...(conTallas ? { tallas: nuevasTallas } : {})
        };
        transaction.update(productoRef, conTallas
          ? { cantidad: actualizado.cantidad, tallas: nuevasTallas, fechaActualizacion: actualizado.fechaActualizacion }
          : { cantidad: actualizado.cantidad, fechaActualizacion: actualizado.fechaActualizacion });
        transaction.set(historialRef, {
          fecha: actualizado.fechaActualizacion,
          ajusteTotal: totalAgregar + totalNuevasVariantes,
          stockAnterior: cantidadActualTotal,
          stockNuevo: cantidadActualizada,
          realizadoPor: auth.currentUser?.email || null,
          detalles: [
            ...variantes
              .map(({ genero, talla }) => ({
                genero,
                talla,
                cantidad: cantidades[getVariantKey(genero, talla)] || 0
              }))
              .filter(detalle => detalle.cantidad !== 0),
            ...variantesNuevasLimpias.map(({ genero, talla, cantidad }) => ({ genero, talla, cantidad, nueva: true })),
            ...(variantes.length === 0 ? [{ genero: 'General', talla: '', cantidad: totalAgregar }] : [])
          ]
        });
        return { id: snapshot.id, ...actualizado, sede: actualizado.sede || DEFAULT_SEDE };
      });

      onSaved?.(productoActualizado, totalAgregar + totalNuevasVariantes);
    } catch (e) {
      console.error(e);
      setError(ERRORES_CONOCIDOS.includes(e.message) ? e.message : 'Error al guardar las existencias');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      onClose={onClose}
      closeDisabled={isSaving}
      icon={soloSumar ? PackagePlus : SlidersHorizontal}
      tone="brand"
      title={soloSumar ? 'Agregar existencias' : 'Ajustar existencias'}
      subtitle={producto.nombre}
      size="lg"
      footer={(
        <>
          <button onClick={onClose} disabled={isSaving} className="btn-secondary">
            Cancelar
          </button>
          <button onClick={guardarExistencias} disabled={isSaving} className="btn-primary">
            {isSaving && <Loader2 className="animate-spin" size={16} />}
            {soloSumar ? 'Sumar al stock' : 'Guardar cambios'}
          </button>
        </>
      )}
    >
      <div className="mb-5 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-inset ring-slate-200/70">
        <div>
          <p className="text-xs font-medium text-slate-500">Stock actual</p>
          <p className="tabular text-xl font-bold text-slate-900">{producto.cantidad || 0} <span className="text-sm font-medium text-slate-500">unidades</span></p>
        </div>
        <Badge tone="neutral">{getSedeLabel(producto.sede)}</Badge>
      </div>

      {error && (
        <Alert tone="danger" onClose={() => setError(null)} className="mb-4">{error}</Alert>
      )}

      <p className="mb-3 text-sm text-slate-500">
        {soloSumar ? (
          <>Escribe cuántas unidades <span className="font-medium text-emerald-600">llegaron</span> de cada talla. Deja en blanco las que no cambian.</>
        ) : (
          <>Usa valores <span className="font-medium text-emerald-600">positivos</span> para sumar y <span className="font-medium text-rose-600">negativos</span> para restar.</>
        )}
      </p>

      {variantes.length === 0 ? (
        <StockInput
          label="Cantidad a agregar"
          soloSumar={soloSumar}
          value={cantidadesAgregar.general || ''}
          onChange={value => setCantidadesAgregar({ general: value })}
        />
      ) : (
        <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
          {variantes.map(variante => {
            const key = getVariantKey(variante.genero, variante.talla);
            return (
              <StockRow
                key={key}
                genero={variante.genero}
                talla={variante.talla}
                actual={variante.cantidad}
                soloSumar={soloSumar}
                value={cantidadesAgregar[key] || ''}
                onChange={value => setCantidadesAgregar(prev => ({ ...prev, [key]: value }))}
              />
            );
          })}
        </div>
      )}

      {variantes.length > 0 && (
        <div className="mt-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-900">Tallas nuevas</p>
              <p className="text-xs text-slate-500">Agrega variantes que aún no existen</p>
            </div>
            <button
              type="button"
              onClick={() => setNuevasVariantes(prev => [...prev, { id: `${Date.now()}-${prev.length}`, genero: '', talla: '', cantidad: '' }])}
              className="btn-secondary btn-sm"
            >
              <Plus size={14} /> Nueva talla
            </button>
          </div>

          {nuevasVariantes.length > 0 && (
            <div className="space-y-2">
              {nuevasVariantes.map(variante => (
                <div key={variante.id} className="grid grid-cols-[1fr_1fr_84px_36px] items-end gap-2 rounded-xl bg-brand-50/40 p-3 ring-1 ring-inset ring-brand-600/10">
                  <VariantField label="Género" value={variante.genero} placeholder="Hombre" onChange={value => updateNuevaVariante(setNuevasVariantes, variante.id, 'genero', value)} />
                  <VariantField label="Talla" value={variante.talla} placeholder="XL" onChange={value => updateNuevaVariante(setNuevasVariantes, variante.id, 'talla', value)} />
                  <VariantField label="Cantidad" value={variante.cantidad} placeholder="0" type="number" onChange={value => updateNuevaVariante(setNuevasVariantes, variante.id, 'cantidad', value)} />
                  <button
                    type="button"
                    onClick={() => setNuevasVariantes(prev => prev.filter(item => item.id !== variante.id))}
                    className="icon-btn h-[38px] w-9 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Quitar talla nueva"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-6 border-t border-slate-100 pt-5">
        <div className="mb-3 flex items-center gap-2">
          <Clock3 size={16} className="text-slate-400" />
          <p className="text-sm font-semibold text-slate-900">Historial de existencias</p>
        </div>
        {loadingHistorial ? (
          <div className="space-y-2">
            {[1, 2].map(i => <div key={i} className="skeleton h-14" />)}
          </div>
        ) : historialExistencias.length === 0 ? (
          <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">Todavía no hay ajustes registrados.</p>
        ) : (
          <ol className="scrollbar-thin max-h-56 space-y-2 overflow-y-auto pr-1">
            {historialExistencias.map(registro => (
              <li key={registro.id} className="rounded-xl border border-slate-200/80 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800">{formatProductDate(registro.fecha)}</p>
                    <p className="tabular mt-0.5 text-xs text-slate-500">
                      Stock: {registro.stockAnterior} → {registro.stockNuevo}
                      {registro.realizadoPor && <span className="text-slate-400"> · {registro.realizadoPor}</span>}
                    </p>
                  </div>
                  <Badge tone={registro.ajusteTotal >= 0 ? 'success' : 'danger'} className="tabular">
                    {registro.ajusteTotal > 0 ? '+' : ''}{registro.ajusteTotal}
                  </Badge>
                </div>
                {registro.motivo && (
                  <p className="mt-1.5 text-xs font-medium text-slate-600">{registro.motivo}</p>
                )}
                {registro.detalles?.length > 0 && (
                  <p className="mt-2 text-xs text-slate-500">
                    {registro.detalles.map(detalle => `${detalle.genero}${detalle.talla ? ` ${detalle.talla}` : ''}: ${detalle.cantidad > 0 ? '+' : ''}${detalle.cantidad}`).join(' · ')}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </Modal>
  );
}

function StockInput({ label, value, onChange, soloSumar }) {
  return (
    <Field label={label}>
      <input
        type="number"
        min={soloSumar ? '0' : undefined}
        step="1"
        inputMode="numeric"
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder="0"
        className="input-field tabular"
      />
    </Field>
  );
}

function StockRow({ genero, talla, actual, value, onChange, soloSumar }) {
  const ajuste = Number.parseInt(value, 10) || 0;
  const resultado = actual + ajuste;
  const invalido = resultado < 0 || (soloSumar && ajuste < 0);
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-800">
          <span className="capitalize">{genero}</span> {talla}
        </p>
        <p className="tabular text-xs text-slate-500">
          Actual: {actual}
          {ajuste !== 0 && (
            <span className={invalido ? 'text-rose-600' : 'text-brand-600'}> → {resultado}</span>
          )}
        </p>
      </div>
      <input
        type="number"
        min={soloSumar ? '0' : undefined}
        step="1"
        inputMode="numeric"
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder={soloSumar ? '+0' : '0'}
        aria-label={`Ajuste para ${genero} ${talla}`}
        className={`input-field tabular w-24 py-2 text-right ${invalido ? 'input-error' : ''}`}
      />
    </div>
  );
}

function VariantField({ label, value, onChange, placeholder, type = 'text' }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      <input
        type={type}
        min={type === 'number' ? '1' : undefined}
        step={type === 'number' ? '1' : undefined}
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder={placeholder}
        className="input-field min-w-0 px-2.5 py-2"
      />
    </label>
  );
}

function updateNuevaVariante(setter, id, field, value) {
  setter(prev => prev.map(variante => variante.id === id ? { ...variante, [field]: value } : variante));
}

export default AjustarExistenciasModal;
