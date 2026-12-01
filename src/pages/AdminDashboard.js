import React, { useEffect, useState, useMemo } from 'react';
import { collection, getDocs, deleteDoc, doc } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { useNavigate } from 'react-router-dom';
import { v4 as uuidv4 } from 'uuid';
import { DEFAULT_SEDE, UBICACIONES, getSedeLabel } from '../utils/sedes';
import {
  Plus, Trash2, Download, UserPlus, Boxes, AlertTriangle,
  Package, Users, ChevronRight, Loader2, Clock, CheckCircle2
} from 'lucide-react';
import NuevoProductoForm from '../components/NuevoProductoForm';
import { AdminLayout, Alert, Avatar, Badge, Card, CardHeader, EmptyState, Field, Modal, StatCard, stockTone } from '../components/ui';

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────────────────────────

function AdminDashboard() {
  const [usuarios, setUsuarios] = useState([]);
  const [productos, setProductos] = useState([]);
  const [filtroSedeInventario, setFiltroSedeInventario] = useState('todas');
  const [sedeExportacion, setSedeExportacion] = useState('todas');
  const [showExportModal, setShowExportModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingProductos, setIsLoadingProductos] = useState(true);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  // ─── EFECTOS ────────────────────────────────────────────────────────────────
  
  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(user => {
      if (user) {
        fetchUsuarios();
        fetchProductos();
      } else {
        navigate('/login');
      }
    });
    return () => unsubscribe();
  }, [navigate]);

  // ─── FUNCIONES DE LÓGICA ────────────────────────────────────────────────────

  const fetchUsuarios = async () => {
    try {
      setIsLoading(true);
      const snap = await getDocs(collection(db, 'usuarios'));
      const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setUsuarios(list);
    } catch (e) {
      console.error(e);
      setError('Error al cargar usuarios');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchProductos = async () => {
    try {
      setIsLoadingProductos(true);
      const snap = await getDocs(collection(db, 'productos'));
      const list = snap.docs.map(doc => normalizeProducto({ id: doc.id, ...doc.data() }));
      setProductos(list);
    } catch (e) {
      console.error(e);
      setError('Error al cargar productos');
    } finally {
      setIsLoadingProductos(false);
    }
  };

  const handleEliminarUsuario = async (id) => {
    if (!window.confirm('¿Estás seguro de eliminar este usuario?')) return;
    try {
      await deleteDoc(doc(db, 'usuarios', id));
      setUsuarios(prev => prev.filter(u => u.id !== id));
    } catch (e) {
      console.error(e);
      setError('Error al eliminar');
    }
  };

  const handleProductoCreado = (producto) => {
    setProductos(prev => [normalizeProducto(producto), ...prev]);
    setShowSuccessModal(true);
  };

  const handleImagenSubida = (productId, imageUrl) => {
    setProductos(prev => prev.map(producto => (
      producto.id === productId ? normalizeProducto({ ...producto, imagen: imageUrl }) : producto
    )));
  };

  const exportToExcel = async (type) => {
    setIsExporting(true);
    try {
      const XLSX = await import('xlsx');
      let data = [];
      const snap = await getDocs(collection(db, type));
      const rawItems = type === 'productos'
        ? mergeProductosForExport(productos, snap.docs.map(d => ({ id: d.id, ...d.data() })))
        : snap.docs.map(d => d.data());
      const items = filterItemsBySede(rawItems, sedeExportacion);
      
      if (type === 'productos') {
        items.forEach(p => {
          if (!p.tallas || Object.keys(p.tallas).length === 0) {
            data.push({
              Producto: p.nombre || 'Sin nombre',
              Sede: getSedeLabel(p.sede),
              Genero: 'N/A',
              Talla: 'N/A',
              Cantidad: p.cantidad || 0
            });
            return;
          }

          Object.keys(p.tallas || {}).forEach(g => {
            Object.keys(p.tallas[g] || {}).forEach(t => {
              data.push({ 
                Producto: p.nombre, 
                Sede: getSedeLabel(p.sede),
                Género: g, 
                Talla: t, 
                Cantidad: p.tallas[g][t].cantidad 
              });
            });
          });
        });
      } else {
        data = items.map(h => ({ 
          ...h, 
          fecha: h.fecha?.toDate ? h.fecha.toDate().toLocaleString() : 'N/A' 
        }));
      }

      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, type);
      const sedeSuffix = sedeExportacion === 'todas' ? 'todas_sedes' : sedeExportacion;
      XLSX.writeFile(wb, `${type}_${sedeSuffix}_${new Date().toLocaleDateString()}.xlsx`);
    } catch (e) {
      console.error(e);
      setError('Error al exportar');
    } finally {
      setIsExporting(false);
      setShowExportModal(false);
    }
  };

  const productosInventario = useMemo(() => {
    if (filtroSedeInventario === 'todas') return productos;
    return productos.filter(producto => producto.sede === filtroSedeInventario);
  }, [productos, filtroSedeInventario]);

  const totalProductosRegistrados = useMemo(() => {
    return productosInventario.reduce((sum, producto) => sum + (parseInt(producto.cantidad) || 0), 0);
  }, [productosInventario]);

  const resumenGeneral = useMemo(() => ({
    productos: productos.length,
    unidades: productos.reduce((sum, producto) => sum + (parseInt(producto.cantidad) || 0), 0),
    stockBajo: productos.filter(producto => (parseInt(producto.cantidad) || 0) <= 5).length,
  }), [productos]);

  // ─── RENDERIZADO ────────────────────────────────────────────────────────────

  return (
    <AdminLayout
      title="Panel de control"
      description="Gestiona el inventario, los usuarios y los reportes de todas las sedes."
      actions={(
        <>
          <button onClick={() => setShowExportModal(true)} className="btn-secondary">
            <Download size={16} /> Exportar
          </button>
          <button onClick={() => navigate('/agregar-usuario')} className="btn-primary">
            <UserPlus size={16} /> Nuevo usuario
          </button>
        </>
      )}
    >
      {error && (
        <Alert tone="danger" onClose={() => setError(null)} className="mb-6">{error}</Alert>
      )}

      {/* ── RESUMEN ── */}
      <section className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Productos" value={isLoadingProductos ? '—' : resumenGeneral.productos} icon={Package} tone="brand" />
        <StatCard label="Unidades en stock" value={isLoadingProductos ? '—' : resumenGeneral.unidades.toLocaleString('es-CO')} icon={Boxes} tone="info" />
        <StatCard label="Stock bajo" value={isLoadingProductos ? '—' : resumenGeneral.stockBajo} icon={AlertTriangle} tone="warning" hint="5 unidades o menos" />
        <StatCard label="Usuarios" value={isLoading ? '—' : usuarios.length} icon={Users} tone="success" />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* ── NUEVO PRODUCTO ── */}
        <Card className="lg:col-span-7 self-start">
          <CardHeader icon={Plus} tone="brand" title="Nuevo producto" subtitle="Ingreso de inventario" />

          <NuevoProductoForm onCreated={handleProductoCreado} onImageUploaded={handleImagenSubida} onError={setError} />
        </Card>

        {/* ── COLUMNA DERECHA ── */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader
              icon={Package}
              tone="info"
              title="Inventario"
              subtitle={`${productosInventario.length} productos · ${totalProductosRegistrados.toLocaleString('es-CO')} unidades`}
              actions={(
                <select
                  value={filtroSedeInventario}
                  onChange={e => setFiltroSedeInventario(e.target.value)}
                  className="select-field w-auto py-2 pl-3 text-xs"
                  title="Filtrar por sede"
                >
                  <option value="todas">Todas</option>
                  {UBICACIONES.map(item => (
                    <option key={item.value} value={item.value}>{item.label}</option>
                  ))}
                </select>
              )}
            />

            <div className="scrollbar-thin max-h-[340px] overflow-y-auto p-2">
              {isLoadingProductos ? (
                <div className="space-y-2 p-1">
                  {[1, 2, 3].map(i => <div key={i} className="skeleton h-14" />)}
                </div>
              ) : productosInventario.length === 0 ? (
                <EmptyState
                  icon={Package}
                  title="No hay productos registrados"
                  description={filtroSedeInventario === 'todas' ? 'Agrega el primero desde el formulario.' : `Sin inventario en ${getSedeLabel(filtroSedeInventario)}.`}
                  className="py-10"
                />
              ) : productosInventario.map(producto => (
                <button
                  key={producto.id}
                  type="button"
                  onClick={() => navigate('/productos-admin')}
                  className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition hover:bg-slate-50"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                    {producto.imagen ? (
                      <img src={producto.imagen} alt={producto.nombre} className="h-full w-full object-cover" loading="lazy" decoding="async" />
                    ) : (
                      <Package size={18} className="text-slate-300" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{producto.nombre}</p>
                    <p className="text-xs text-slate-500">{getSedeLabel(producto.sede)}</p>
                  </div>
                  <Badge tone={stockTone(producto.cantidad)} className="tabular">{producto.cantidad || 0} u.</Badge>
                </button>
              ))}
            </div>

            <div className="border-t border-slate-100 p-2">
              <button onClick={() => navigate('/productos-admin')} className="btn-ghost w-full justify-between text-brand-700 hover:bg-brand-50">
                Ver todos los productos <ChevronRight size={16} />
              </button>
            </div>
          </Card>

          <Card>
            <CardHeader
              icon={Users}
              tone="success"
              title="Usuarios"
              subtitle="Personal con acceso"
              actions={(
                <button onClick={() => navigate('/agregar-usuario')} className="icon-btn icon-btn-sm" title="Nuevo usuario">
                  <UserPlus size={16} />
                </button>
              )}
            />

            <div className="scrollbar-thin max-h-[380px] overflow-y-auto p-2">
              {isLoading ? (
                <div className="space-y-2 p-1">
                  {[1, 2, 3].map(i => <div key={i} className="skeleton h-14" />)}
                </div>
              ) : usuarios.length === 0 ? (
                <EmptyState icon={Users} title="Sin usuarios" description="Crea el primer usuario operador." className="py-10" />
              ) : usuarios.map(u => (
                <div key={u.id} className="group flex items-center gap-3 rounded-xl p-2.5 transition hover:bg-slate-50">
                  <Avatar name={u.nombre || u.email} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{u.nombre}</p>
                    <p className="truncate text-xs text-slate-500">
                      <span className="capitalize">{u.rol || 'Operador'}</span> · {getSedeLabel(u.sede)}
                    </p>
                  </div>
                  <button
                    onClick={() => handleEliminarUsuario(u.id)}
                    className="icon-btn icon-btn-sm text-slate-400 hover:bg-rose-50 hover:text-rose-600 sm:opacity-0 sm:group-hover:opacity-100"
                    title="Eliminar usuario"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* ── MODAL DE ÉXITO ── */}
      {showSuccessModal && (
        <Modal
          onClose={() => setShowSuccessModal(false)}
          size="sm"
          footer={(
            <button onClick={() => setShowSuccessModal(false)} className="btn-primary w-full">
              Entendido
            </button>
          )}
        >
          <div className="py-2 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/50">
              <CheckCircle2 size={28} />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">Producto agregado</h2>
            <p className="mt-1 text-sm text-slate-500">El producto se agregó con éxito al inventario.</p>
          </div>
        </Modal>
      )}

      {/* ── MODAL EXPORTACIÓN ── */}
      {showExportModal && (
        <Modal
          onClose={() => setShowExportModal(false)}
          closeDisabled={isExporting}
          icon={Download}
          tone="brand"
          title="Exportar datos"
          subtitle="Descarga un reporte en Excel"
          size="sm"
        >
          <Field label="Sede" htmlFor="sede-exportacion" className="mb-5">
            <select
              id="sede-exportacion"
              value={sedeExportacion}
              onChange={e => setSedeExportacion(e.target.value)}
              className="select-field"
            >
              <option value="todas">Todas las sedes</option>
              {UBICACIONES.map(item => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </Field>

          <p className="field-label">Reporte</p>
          <div className="space-y-2">
            {[
              { type: 'productos', icon: Package, title: 'Inventario actual', text: 'Productos, tallas y cantidades' },
              { type: 'historial', icon: Clock, title: 'Historial de entregas', text: 'Todas las entregas registradas' },
            ].map(({ type, icon: Icon, title, text }) => (
              <button
                key={type}
                onClick={() => exportToExcel(type)}
                disabled={isExporting}
                className="group flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-brand-300 hover:bg-brand-50/50 disabled:opacity-60"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                  {isExporting ? <Loader2 className="animate-spin" size={18} /> : <Icon size={18} />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900">{title}</p>
                  <p className="text-xs text-slate-500">{text}</p>
                </div>
                <ChevronRight size={18} className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-500" />
              </button>
            ))}
          </div>
        </Modal>
      )}
    </AdminLayout>
  );
}

function mergeProductosForExport(localProductos, firestoreProductos) {
  const productosMap = new Map();
  [...firestoreProductos, ...localProductos].forEach(producto => {
    if (!producto?.id) return;
    productosMap.set(producto.id, normalizeProducto(producto));
  });
  return Array.from(productosMap.values());
}

function filterItemsBySede(items, sede) {
  if (sede === 'todas') return items;
  return items.filter(item => (item?.sede || DEFAULT_SEDE) === sede);
}

function normalizeProducto(producto) {
  return {
    ...producto,
    id: producto?.id || uuidv4(),
    nombre: producto?.nombre || 'Sin nombre',
    cantidad: parseInt(producto?.cantidad) || 0,
    tallas: producto?.tallas && typeof producto.tallas === 'object' ? producto.tallas : {},
    imagen: typeof producto?.imagen === 'string' ? producto.imagen : '',
    sede: producto?.sede || DEFAULT_SEDE
  };
}

export default AdminDashboard;
