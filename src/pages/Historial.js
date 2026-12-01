import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDocs, query, orderBy, updateDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../firebase';
import { DEFAULT_SEDE, UBICACIONES, getSedeLabel } from '../utils/sedes';
import {
  Package, X, Calendar, User, UserCheck, Hash,
  ClipboardList, Eye, ChevronDown, MapPin, Ruler,
  Camera, LoaderCircle, History, Boxes, Truck
} from 'lucide-react';
import { AdminLayout, Alert, Card, EmptyState, Modal, SearchInput, StatCard } from '../components/ui';
import { DeliveryListSkeleton, DeliveryRow, DetailList, formatFecha } from '../components/historial';

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────────────────────────

function Historial() {
  const [historial, setHistorial] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [filtroSede, setFiltroSede] = useState('todas');
  const [selectedItem, setSelectedItem] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [imagePreview, setImagePreview] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(null);
  const [photoError, setPhotoError] = useState('');
  const [loading, setLoading] = useState(true);

  // Paginación "Ver más"
  const ITEMS_PER_PAGE = 10;
  const [visibleItems, setVisibleItems] = useState(ITEMS_PER_PAGE);

  useEffect(() => {
    const fetchHistorial = async () => {
      try {
        const q = query(collection(db, 'historial'), orderBy('fecha', 'desc'));
        const snap = await getDocs(q);
        const data = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setHistorial(data);
      } catch (e) {
        console.error("Error cargando historial:", e);
      } finally {
        setLoading(false);
      }
    };
    fetchHistorial();
  }, []);

  const filteredData = historial.filter(item => {
    const matchesSearch =
      item.productoNombre?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.entregadoA?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.cdDestino && getSedeLabel(item.cdDestino).toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesSede =
      filtroSede === 'todas' || (item.sede || DEFAULT_SEDE) === filtroSede;
    return matchesSearch && matchesSede;
  });

  const unidadesEntregadas = useMemo(
    () => filteredData.reduce((sum, item) => sum + (Number(item.cantidadEntregada) || 0), 0),
    [filteredData]
  );

  const displayedData = filteredData.slice(0, visibleItems);
  const hasMore = visibleItems < filteredData.length;

  const handlePhotoChange = async (event, field) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !selectedItem) return;

    if (!file.type.startsWith('image/')) {
      setPhotoError('Selecciona un archivo de imagen válido.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError('La imagen no puede pesar más de 5 MB.');
      return;
    }

    setUploadingPhoto(field);
    setPhotoError('');
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const photoRef = ref(storage, `historial/${selectedItem.id}-${field}-${Date.now()}-${safeName}`);
      const snapshot = await uploadBytes(photoRef, file);
      const photoUrl = await getDownloadURL(snapshot.ref);
      await updateDoc(doc(db, 'historial', selectedItem.id), { [field]: photoUrl });

      const updatedItem = { ...selectedItem, [field]: photoUrl };
      setSelectedItem(updatedItem);
      setHistorial(items => items.map(item => item.id === updatedItem.id ? updatedItem : item));
    } catch (error) {
      console.error('Error actualizando la foto:', error);
      setPhotoError('No se pudo cambiar la foto. Intenta nuevamente.');
    } finally {
      setUploadingPhoto(null);
    }
  };

  const fotos = selectedItem
    ? [
        { field: 'evidenciaFoto', img: selectedItem.evidenciaFoto, label: 'Evidencia' },
        { field: 'evidenciaDanio', img: selectedItem.evidenciaDanio, label: 'Daño' },
      ].filter(photo => photo.img)
    : [];

  return (
    <AdminLayout
      title="Historial de entregas"
      description="Consulta cada entrega registrada, con su evidencia y responsable."
    >
      <section className="mb-6 grid grid-cols-2 gap-3 sm:gap-4">
        <StatCard label="Entregas" value={loading ? '—' : filteredData.length.toLocaleString('es-CO')} icon={History} tone="brand" />
        <StatCard label="Unidades entregadas" value={loading ? '—' : unidadesEntregadas.toLocaleString('es-CO')} icon={Boxes} tone="success" />
      </section>

      <Card className="overflow-hidden">
        {/* ── FILTROS ── */}
        <div className="grid gap-2 border-b border-slate-100 p-4 sm:grid-cols-[1fr_200px] sm:p-5">
          <SearchInput
            value={searchTerm}
            placeholder="Buscar por producto o persona..."
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setVisibleItems(ITEMS_PER_PAGE);
            }}
          />
          <select
            value={filtroSede}
            onChange={(e) => {
              setFiltroSede(e.target.value);
              setVisibleItems(ITEMS_PER_PAGE);
            }}
            className="select-field"
            aria-label="Filtrar historial por sede"
          >
            <option value="todas">Todas las sedes</option>
            {UBICACIONES.map(sede => (
              <option key={sede.value} value={sede.value}>{sede.label}</option>
            ))}
          </select>
        </div>

        {/* ── LISTADO ── */}
        {loading ? (
          <DeliveryListSkeleton />
        ) : displayedData.length === 0 ? (
          <EmptyState icon={ClipboardList} title="Sin resultados" description="No hay entregas que coincidan con los filtros." />
        ) : (
          <>
            <div className="divide-y divide-slate-100">
              {displayedData.map((item) => (
                <DeliveryRow
                  key={item.id}
                  item={item}
                  sedeLabel={getSedeLabel(item.sede || DEFAULT_SEDE)}
                  onClick={() => { setSelectedItem(item); setPhotoError(''); setModalOpen(true); }}
                />
              ))}
            </div>

            <div className="flex flex-col items-center gap-3 border-t border-slate-100 p-4">
              <p className="text-xs text-slate-400">Mostrando {displayedData.length} de {filteredData.length}</p>
              {hasMore && (
                <button onClick={() => setVisibleItems(v => v + ITEMS_PER_PAGE)} className="btn-secondary">
                  Ver más registros <ChevronDown size={16} />
                </button>
              )}
            </div>
          </>
        )}
      </Card>

      {/* ── MODAL DE DETALLE ── */}
      {modalOpen && selectedItem && (
        <Modal
          onClose={() => setModalOpen(false)}
          icon={ClipboardList}
          tone="brand"
          title="Detalle de entrega"
          subtitle={formatFecha(selectedItem.fecha)}
          footer={(
            <button onClick={() => setModalOpen(false)} className="btn-secondary w-full sm:w-auto">
              Cerrar
            </button>
          )}
        >
          {fotos.length > 0 && (
            <div className={`mb-5 grid gap-3 ${fotos.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {fotos.map(photo => (
                <div key={photo.field} className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                  <button type="button" onClick={() => setImagePreview(photo.img)} className="block w-full">
                    <img src={photo.img} className="h-40 w-full object-cover" alt={`Foto de ${photo.label.toLowerCase()}`} />
                    <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/30 text-white opacity-0 transition group-hover:opacity-100">
                      <Eye size={20} />
                    </span>
                  </button>
                  <span className="absolute left-2 top-2 rounded-md bg-slate-950/60 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur">
                    {photo.label}
                  </span>
                  <label className={`absolute bottom-2 right-2 flex items-center gap-1.5 rounded-lg bg-white/95 px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm ${uploadingPhoto ? 'cursor-not-allowed opacity-70' : 'cursor-pointer hover:bg-white hover:text-brand-700'}`}>
                    {uploadingPhoto === photo.field ? <LoaderCircle size={13} className="animate-spin" /> : <Camera size={13} />}
                    {uploadingPhoto === photo.field ? 'Subiendo' : 'Cambiar'}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={Boolean(uploadingPhoto)}
                      onChange={(event) => handlePhotoChange(event, photo.field)}
                    />
                  </label>
                </div>
              ))}
            </div>
          )}
          {photoError && <Alert tone="danger" className="mb-4">{photoError}</Alert>}

          <DetailList
            rows={[
              { icon: Package, label: 'Producto', value: selectedItem.productoNombre },
              { icon: MapPin, label: selectedItem.cdDestino ? 'Sale de' : 'Sede', value: getSedeLabel(selectedItem.sede || DEFAULT_SEDE) },
              ...(selectedItem.cdDestino ? [{ icon: Truck, label: 'CD destino', value: getSedeLabel(selectedItem.cdDestino) }] : []),
              { icon: User, label: selectedItem.cdDestino ? 'Recibe' : 'Entregado a', value: selectedItem.entregadoA },
              ...(selectedItem.cdDestino ? [] : [{ icon: Hash, label: 'Cédula', value: selectedItem.cedula }]),
              { icon: Ruler, label: 'Talla', value: [selectedItem.genero, selectedItem.talla].filter(Boolean).join(' ') },
              { icon: Boxes, label: 'Cantidad', value: selectedItem.cantidadEntregada },
              { icon: UserCheck, label: 'Entregado por', value: selectedItem.entregadoPor },
              { icon: Calendar, label: 'Fecha', value: formatFecha(selectedItem.fecha) },
            ]}
          />
        </Modal>
      )}

      {/* ── PREVIEW IMAGEN ── */}
      {imagePreview && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 animate-fade-in" onClick={() => setImagePreview(null)}>
          <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-sm" />
          <img src={imagePreview} className="relative max-h-[85vh] max-w-full rounded-2xl shadow-2xl animate-scale-in" alt="" />
          <button className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20" aria-label="Cerrar">
            <X size={22} />
          </button>
        </div>
      )}
    </AdminLayout>
  );
}

export default Historial;
