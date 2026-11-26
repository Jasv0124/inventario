import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, deleteDoc, doc, orderBy, query, runTransaction } from 'firebase/firestore';
import { db } from '../firebase';
import { useNavigate } from 'react-router-dom';
import {
  Boxes,
  Clock3,
  Layers,
  Loader2,
  Package,
  Plus,
  SlidersHorizontal,
  Trash2
} from 'lucide-react';
import { AdminLayout, Alert, Badge, Card, EmptyState, Field, Modal, SearchInput, StatCard, stockTone } from '../components/ui';
import { DEFAULT_SEDE, SEDES, getSedeLabel } from '../utils/sedes';

function ProductosAdmin() {
  const [productos, setProductos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [productoAEliminar, setProductoAEliminar] = useState(null);
  const [productoAEditar, setProductoAEditar] = useState(null);
  const [cantidadesAgregar, setCantidadesAgregar] = useState({});
  const [nuevasVariantes, setNuevasVariantes] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const [historialExistencias, setHistorialExistencias] = useState([]);
  const [loadingHistorial, setLoadingHistorial] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [filtroSede, setFiltroSede] = useState('todas');
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    fetchProductos();
  }, []);

  const fetchProductos = async () => {
    try {
      setLoading(true);
      const snapshot = await getDocs(collection(db, 'productos'));
      const lista = snapshot.docs.map(documento => ({
        id: documento.id,
        ...documento.data(),
        sede: documento.data().sede || DEFAULT_SEDE
      }));
      setProductos(lista);
    } catch (e) {
      console.error(e);
      setError('No se pudieron cargar los productos');
    } finally {
      setLoading(false);
    }
  };

  const productosFiltrados = useMemo(() => {
    const term = busqueda.trim().toLowerCase();
    return productos.filter(producto => {
      const matchesSede = filtroSede === 'todas' || producto.sede === filtroSede;
      const matchesSearch = !term || producto.nombre?.toLowerCase().includes(term);
      return matchesSede && matchesSearch;
    });
  }, [productos, busqueda, filtroSede]);

  const totalUnidades = useMemo(() => {
    return productosFiltrados.reduce((total, producto) => total + (parseInt(producto.cantidad) || 0), 0);
  }, [productosFiltrados]);

  const totalVariantes = useMemo(() => {
    return productosFiltrados.reduce((total, producto) => total + getVariantes(producto).length, 0);
  }, [productosFiltrados]);

  const confirmarEliminarProducto = async () => {
    if (!productoAEliminar) return;

    try {
      setIsDeleting(true);
      await deleteDoc(doc(db, 'productos', productoAEliminar.id));
      setProductos(prev => prev.filter(producto => producto.id !== productoAEliminar.id));
      setProductoAEliminar(null);
    } catch (e) {
      console.error(e);
      setError('Error al eliminar producto');
    } finally {
      setIsDeleting(false);
    }
  };

  const abrirAgregarExistencias = producto => {
    const variantes = getVariantes(producto);
    const cantidades = variantes.length === 0
      ? { general: '' }
      : Object.fromEntries(variantes.map(variante => [getVariantKey(variante.genero, variante.talla), '']));

    setCantidadesAgregar(cantidades);
    setNuevasVariantes([]);
    setProductoAEditar(producto);
    setError(null);
    cargarHistorialExistencias(producto.id);
  };

  const cargarHistorialExistencias = async productoId => {
    try {
      setLoadingHistorial(true);
      setHistorialExistencias([]);
      const historialQuery = query(
        collection(db, 'productos', productoId, 'historialExistencias'),
        orderBy('fecha', 'desc')
      );
      const snapshot = await getDocs(historialQuery);
      setHistorialExistencias(snapshot.docs.map(item => ({ id: item.id, ...item.data() })));
    } catch (e) {
      console.error(e);
      setHistorialExistencias([]);
    } finally {
      setLoadingHistorial(false);
    }
  };

  const guardarExistencias = async () => {
    if (!productoAEditar) return;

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
    const clavesExistentes = new Set(getVariantes(productoAEditar).map(variante => (
      getNormalizedVariantKey(variante.genero, variante.talla)
    )));
    const clavesNuevas = variantesNuevasLimpias.map(variante => getNormalizedVariantKey(variante.genero, variante.talla));

    if (variantesNuevasLimpias.some(variante => !variante.genero || !variante.talla || variante.cantidad <= 0)) {
      setError('Completa el género, la talla y una cantidad mayor que cero para cada talla nueva');
      return;
    }
    if (clavesNuevas.some(clave => clavesExistentes.has(clave)) || new Set(clavesNuevas).size !== clavesNuevas.length) {
      setError('Una de las tallas nuevas ya existe o está repetida');
      return;
    }
    const hayAjustes = Object.values(cantidades).some(cantidad => cantidad !== 0);
    const dejaStockNegativo = getVariantes(productoAEditar).some(variante => (
      variante.cantidad + (cantidades[getVariantKey(variante.genero, variante.talla)] || 0) < 0
    ));

    if (!hayAjustes && totalNuevasVariantes === 0) {
      setError('Ingresa una cantidad diferente de cero');
      return;
    }
    if (dejaStockNegativo || (getVariantes(productoAEditar).length === 0 && productoAEditar.cantidad + totalAgregar < 0)) {
      setError('El ajuste no puede dejar existencias negativas');
      return;
    }

    try {
      setIsSaving(true);
      const productoRef = doc(db, 'productos', productoAEditar.id);
      const historialRef = doc(collection(productoRef, 'historialExistencias'));
      const productoActualizado = await runTransaction(db, async transaction => {
        const snapshot = await transaction.get(productoRef);
        if (!snapshot.exists()) throw new Error('El producto ya no existe');

        const actual = snapshot.data();
        const nuevasTallas = cloneTallas(actual.tallas);
        const variantes = getVariantes(productoAEditar);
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

        const actualizado = {
          ...actual,
          cantidad: cantidadActualizada,
          fechaActualizacion: new Date(),
          ...(variantes.length > 0 || variantesNuevasLimpias.length > 0 ? { tallas: nuevasTallas } : {})
        };
        transaction.update(productoRef, variantes.length > 0 || variantesNuevasLimpias.length > 0
          ? { cantidad: actualizado.cantidad, tallas: nuevasTallas, fechaActualizacion: actualizado.fechaActualizacion }
          : { cantidad: actualizado.cantidad, fechaActualizacion: actualizado.fechaActualizacion });
        transaction.set(historialRef, {
          fecha: actualizado.fechaActualizacion,
          ajusteTotal: totalAgregar + totalNuevasVariantes,
          stockAnterior: cantidadActualTotal,
          stockNuevo: cantidadActualizada,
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

      setProductos(prev => prev.map(producto => (
        producto.id === productoActualizado.id ? productoActualizado : producto
      )));
      setProductoAEditar(null);
      setCantidadesAgregar({});
      setNuevasVariantes([]);
    } catch (e) {
      console.error(e);
      setError(
        ['El producto ya no existe', 'Una de las tallas nuevas ya existe', 'El ajuste no puede dejar existencias negativas'].includes(e.message)
          ? e.message
          : 'Error al agregar existencias'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const variantesEditar = productoAEditar ? getVariantes(productoAEditar) : [];

  return (
    <AdminLayout
      title="Productos"
      description="Inventario completo de todas las sedes. Ajusta existencias o elimina productos."
      actions={(
        <button onClick={() => navigate('/dashboard')} className="btn-primary">
          <Plus size={16} /> Nuevo producto
        </button>
      )}
    >
      {error && !productoAEditar && (
        <Alert tone="danger" onClose={() => setError(null)} className="mb-6">{error}</Alert>
      )}

      <section className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard label="Productos" value={productosFiltrados.length} icon={Package} tone="brand" />
        <StatCard label="Unidades" value={totalUnidades.toLocaleString('es-CO')} icon={Boxes} tone="info" />
        <StatCard label="Variantes" value={totalVariantes} icon={Layers} tone="success" />
      </section>

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900">Todos los productos</h2>
            <p className="text-xs text-slate-500">{productosFiltrados.length} visibles de {productos.length}</p>
          </div>

          <div className="grid w-full gap-2 sm:grid-cols-[180px_1fr] lg:w-[480px]">
            <select
              value={filtroSede}
              onChange={e => setFiltroSede(e.target.value)}
              className="select-field"
              aria-label="Filtrar por sede"
            >
              <option value="todas">Todas las sedes</option>
              {SEDES.map(item => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
            <SearchInput value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar producto" />
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {[1, 2, 3, 4, 5, 6, 7, 8].map(item => (
                <div key={item} className="skeleton h-64" />
              ))}
            </div>
          ) : productosFiltrados.length === 0 ? (
            <EmptyState
              icon={Package}
              title="No hay productos para mostrar"
              description="Prueba con otra búsqueda o agrega productos desde el panel."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {productosFiltrados.map(producto => (
                <ProductCard
                  key={producto.id}
                  producto={producto}
                  onEdit={() => abrirAgregarExistencias(producto)}
                  onDelete={() => setProductoAEliminar(producto)}
                />
              ))}
            </div>
          )}
        </div>
      </Card>

      {productoAEditar && (
        <Modal
          onClose={() => setProductoAEditar(null)}
          closeDisabled={isSaving}
          icon={SlidersHorizontal}
          tone="brand"
          title="Ajustar existencias"
          subtitle={productoAEditar.nombre}
          size="lg"
          footer={(
            <>
              <button onClick={() => setProductoAEditar(null)} disabled={isSaving} className="btn-secondary">
                Cancelar
              </button>
              <button onClick={guardarExistencias} disabled={isSaving} className="btn-primary">
                {isSaving && <Loader2 className="animate-spin" size={16} />}
                Guardar cambios
              </button>
            </>
          )}
        >
          <div className="mb-5 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-inset ring-slate-200/70">
            <div>
              <p className="text-xs font-medium text-slate-500">Stock actual</p>
              <p className="tabular text-xl font-bold text-slate-900">{productoAEditar.cantidad || 0} <span className="text-sm font-medium text-slate-500">unidades</span></p>
            </div>
            <Badge tone="neutral">{getSedeLabel(productoAEditar.sede)}</Badge>
          </div>

          {error && (
            <Alert tone="danger" onClose={() => setError(null)} className="mb-4">{error}</Alert>
          )}

          <p className="mb-3 text-sm text-slate-500">
            Usa valores <span className="font-medium text-emerald-600">positivos</span> para sumar y <span className="font-medium text-rose-600">negativos</span> para restar.
          </p>

          {variantesEditar.length === 0 ? (
            <StockInput
              label="Cantidad a agregar"
              value={cantidadesAgregar.general || ''}
              onChange={value => setCantidadesAgregar({ general: value })}
            />
          ) : (
            <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
              {variantesEditar.map(variante => {
                const key = getVariantKey(variante.genero, variante.talla);
                return (
                  <StockRow
                    key={key}
                    genero={variante.genero}
                    talla={variante.talla}
                    actual={variante.cantidad}
                    value={cantidadesAgregar[key] || ''}
                    onChange={value => setCantidadesAgregar(prev => ({ ...prev, [key]: value }))}
                  />
                );
              })}
            </div>
          )}

          {variantesEditar.length > 0 && (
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
                      <div>
                        <p className="text-sm font-medium text-slate-800">{formatProductDate(registro.fecha)}</p>
                        <p className="tabular mt-0.5 text-xs text-slate-500">
                          Stock: {registro.stockAnterior} → {registro.stockNuevo}
                        </p>
                      </div>
                      <Badge tone={registro.ajusteTotal >= 0 ? 'success' : 'danger'} className="tabular">
                        {registro.ajusteTotal > 0 ? '+' : ''}{registro.ajusteTotal}
                      </Badge>
                    </div>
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
      )}

      {productoAEliminar && (
        <Modal
          onClose={() => setProductoAEliminar(null)}
          closeDisabled={isDeleting}
          size="sm"
          footer={(
            <>
              <button onClick={() => setProductoAEliminar(null)} disabled={isDeleting} className="btn-secondary flex-1 sm:flex-none">
                Cancelar
              </button>
              <button onClick={confirmarEliminarProducto} disabled={isDeleting} className="btn-danger flex-1 sm:flex-none">
                {isDeleting && <Loader2 className="animate-spin" size={16} />}
                Eliminar
              </button>
            </>
          )}
        >
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600 ring-8 ring-rose-50/50">
              <Trash2 size={20} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Eliminar producto</h2>
              <p className="mt-1 text-sm text-slate-500">
                Se eliminará <span className="font-medium text-slate-700">"{productoAEliminar.nombre}"</span> del inventario. Esta acción no se puede deshacer.
              </p>
            </div>
          </div>
        </Modal>
      )}
    </AdminLayout>
  );
}

function ProductCard({ producto, onEdit, onDelete }) {
  const variantes = getVariantes(producto);
  const cantidad = producto.cantidad || 0;

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-card-hover">
      <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-slate-100">
        {producto.imagen ? (
          <img src={producto.imagen} alt={producto.nombre} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" loading="lazy" decoding="async" />
        ) : (
          <Package size={36} className="text-slate-300" />
        )}
        <div className="absolute left-3 top-3">
          <Badge tone="neutral" className="bg-white/90 backdrop-blur">{getSedeLabel(producto.sede)}</Badge>
        </div>
        <button
          onClick={onDelete}
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 text-slate-500 shadow-sm backdrop-blur transition hover:bg-rose-600 hover:text-white sm:opacity-0 sm:group-hover:opacity-100"
          title="Eliminar producto"
        >
          <Trash2 size={15} />
        </button>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 truncate text-sm font-semibold text-slate-900" title={producto.nombre}>{producto.nombre}</h3>
          <Badge tone={stockTone(cantidad)} className="tabular">{cantidad} u.</Badge>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          {producto.fechaActualizacion ? 'Editado' : 'Subido'}: {formatProductDate(producto.fechaActualizacion || producto.fechaCreacion)}
        </p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {variantes.length === 0 ? (
            <span className="rounded-md bg-slate-50 px-2 py-0.5 text-xs text-slate-400">Sin tallas</span>
          ) : variantes.slice(0, 6).map(variante => (
            <span
              key={`${variante.genero}-${variante.talla}`}
              className="tabular rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600"
            >
              <span className="capitalize">{variante.genero}</span> {variante.talla} · <span className="font-semibold text-slate-800">{variante.cantidad}</span>
            </span>
          ))}
          {variantes.length > 6 && (
            <span className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
              +{variantes.length - 6} más
            </span>
          )}
        </div>

        <div className="mt-auto pt-4">
          <button onClick={onEdit} className="btn-secondary btn-sm w-full">
            <SlidersHorizontal size={14} /> Ajustar existencias
          </button>
        </div>
      </div>
    </article>
  );
}

function formatProductDate(value) {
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

function StockInput({ label, value, onChange }) {
  return (
    <Field label={label}>
      <input
        type="number"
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

function StockRow({ genero, talla, actual, value, onChange }) {
  const ajuste = Number.parseInt(value, 10) || 0;
  const resultado = actual + ajuste;
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-800">
          <span className="capitalize">{genero}</span> {talla}
        </p>
        <p className="tabular text-xs text-slate-500">
          Actual: {actual}
          {ajuste !== 0 && (
            <span className={resultado < 0 ? 'text-rose-600' : 'text-brand-600'}> → {resultado}</span>
          )}
        </p>
      </div>
      <input
        type="number"
        step="1"
        inputMode="numeric"
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder="0"
        aria-label={`Ajuste para ${genero} ${talla}`}
        className={`input-field tabular w-24 py-2 text-right ${resultado < 0 ? 'input-error' : ''}`}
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

function getVariantKey(genero, talla) {
  return `${genero}::${talla}`;
}

function getNormalizedVariantKey(genero, talla) {
  return getVariantKey(genero.trim().toLocaleLowerCase(), talla.trim().toLocaleLowerCase());
}

function cloneTallas(tallas) {
  return Object.fromEntries(Object.entries(tallas || {}).map(([genero, variantes]) => [
    genero,
    Object.fromEntries(Object.entries(variantes || {}).map(([talla, data]) => [talla, { ...(data || {}) }]))
  ]));
}

function getVariantes(producto) {
  return Object.entries(producto.tallas || {}).flatMap(([genero, tallas]) => (
    Object.entries(tallas || {}).map(([talla, data]) => ({
      genero,
      talla,
      cantidad: data?.cantidad || 0
    }))
  ));
}

export default ProductosAdmin;
