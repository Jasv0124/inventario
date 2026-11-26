import React, { useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { Package, User, Calendar, ClipboardList, ChevronDown, Ruler, Boxes, Hash } from "lucide-react";
import { Card, EmptyState, Modal, SearchInput } from "../components/ui";
import { DeliveryListSkeleton, DeliveryRow, DetailList, formatFecha } from "../components/historial";

// ─── HELPERS ──────────────────────────────────────────────────────────────────

const getFechaTime = (fecha) => {
  if (!fecha) return 0;
  if (fecha.seconds) return fecha.seconds * 1000;
  const date = new Date(fecha);
  return isNaN(date.getTime()) ? 0 : date.getTime();
};

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────────────────────────

function Historial({ sede }) {
  const [historial, setHistorial] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedItem, setSelectedItem] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // Lógica para "Ver más"
  const ITEMS_PER_PAGE = 8;
  const [visibleItems, setVisibleItems] = useState(ITEMS_PER_PAGE);

  useEffect(() => {
    const fetchHistorial = async () => {
      try {
        if (!sede) {
          setHistorial([]);
          return;
        }

        const snap = await getDocs(query(collection(db, "historial"), where("sede", "==", sede)));
        const data = snap.docs
          .map(doc => ({ id: doc.id, ...doc.data() }))
          .sort((a, b) => getFechaTime(b.fecha) - getFechaTime(a.fecha));
        setHistorial(data);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    fetchHistorial();
  }, [sede]);

  const filteredData = historial.filter(item =>
    item.productoNombre?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.entregadoA?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const displayedData = filteredData.slice(0, visibleItems);
  const hasMore = visibleItems < filteredData.length;

  const handleLoadMore = () => {
    setVisibleItems(prev => prev + ITEMS_PER_PAGE);
  };

  return (
    <div className="animate-fade-in-up">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Historial de entregas</h2>
          <p className="text-sm text-slate-500">{loading ? 'Cargando...' : `${filteredData.length} registros`}</p>
        </div>
      </div>

      <SearchInput
        value={searchTerm}
        placeholder="Buscar por producto o persona..."
        className="mb-4"
        onChange={(e) => {
          setSearchTerm(e.target.value);
          setVisibleItems(ITEMS_PER_PAGE);
        }}
      />

      <Card className="overflow-hidden">
        {loading ? (
          <DeliveryListSkeleton rows={3} />
        ) : displayedData.length === 0 ? (
          <EmptyState icon={ClipboardList} title="No hay registros disponibles" description="Las entregas que registres aparecerán aquí." />
        ) : (
          <>
            <div className="divide-y divide-slate-100">
              {displayedData.map((item) => (
                <DeliveryRow
                  key={item.id}
                  item={item}
                  onClick={() => { setSelectedItem(item); setModalOpen(true); }}
                />
              ))}
            </div>

            {(hasMore || filteredData.length > ITEMS_PER_PAGE) && (
              <div className="flex justify-center border-t border-slate-100 p-4">
                {hasMore ? (
                  <button onClick={handleLoadMore} className="btn-secondary">
                    Ver entregas anteriores <ChevronDown size={16} />
                  </button>
                ) : (
                  <p className="text-xs text-slate-400">Has llegado al final del historial</p>
                )}
              </div>
            )}
          </>
        )}
      </Card>

      {/* ── MODAL DE DETALLE ───────────────────────────────────────────────── */}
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
          {selectedItem.evidenciaFoto && (
            <img src={selectedItem.evidenciaFoto} className="mb-5 h-48 w-full rounded-xl border border-slate-200 object-cover" alt="Evidencia de entrega" />
          )}
          <DetailList
            rows={[
              { icon: Package, label: 'Producto', value: selectedItem.productoNombre },
              { icon: User, label: 'Entregado a', value: selectedItem.entregadoA },
              { icon: Hash, label: 'Cédula', value: selectedItem.cedula },
              { icon: Ruler, label: 'Talla', value: [selectedItem.genero, selectedItem.talla].filter(Boolean).join(' ') },
              { icon: Boxes, label: 'Cantidad', value: selectedItem.cantidadEntregada != null ? `${selectedItem.cantidadEntregada} unid.` : null },
              { icon: Calendar, label: 'Fecha y hora', value: formatFecha(selectedItem.fecha) },
            ]}
          />
        </Modal>
      )}
    </div>
  );
}

export default Historial;
