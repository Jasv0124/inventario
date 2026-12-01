import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../firebase';
import { useNavigate } from 'react-router-dom';
import {
  Boxes,
  Layers,
  Loader2,
  Package,
  Plus,
  SlidersHorizontal,
  Trash2
} from 'lucide-react';
import { AdminLayout, Alert, Badge, Card, EmptyState, Modal, SearchInput, StatCard, stockTone } from '../components/ui';
import AjustarExistenciasModal from '../components/AjustarExistenciasModal';
import { formatProductDate, getVariantes } from '../utils/productos';
import { DEFAULT_SEDE, UBICACIONES, getSedeLabel } from '../utils/sedes';

function ProductosAdmin() {
  const [productos, setProductos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [productoAEliminar, setProductoAEliminar] = useState(null);
  const [productoAEditar, setProductoAEditar] = useState(null);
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
    setError(null);
    setProductoAEditar(producto);
  };

  const handleExistenciasGuardadas = productoActualizado => {
    setProductos(prev => prev.map(producto => (
      producto.id === productoActualizado.id ? productoActualizado : producto
    )));
    setProductoAEditar(null);
  };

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
      {error && (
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
              {UBICACIONES.map(item => (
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
        <AjustarExistenciasModal
          producto={productoAEditar}
          onClose={() => setProductoAEditar(null)}
          onSaved={handleExistenciasGuardadas}
        />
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

export default ProductosAdmin;
