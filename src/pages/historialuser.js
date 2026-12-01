import React, { useEffect, useMemo, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { Package, User, Calendar, ClipboardList, ChevronDown, Ruler, Boxes, Hash, Truck } from "lucide-react";
import { SEDES, getSedeLabel } from "../utils/sedes";
import { Card, EmptyState, Modal, SearchInput, cx } from "../components/ui";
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
  const [filtroCd, setFiltroCd] = useState("todos"); // "todos" | "personas" | valor de una sede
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

  // Unidades despachadas a cada CD (solo registros que son despachos a un CD)
  const despachosPorCd = useMemo(() => {
    const totales = {};
    historial.forEach(item => {
      if (!item.cdDestino) return;
      totales[item.cdDestino] = (totales[item.cdDestino] || 0) + (Number(item.cantidadEntregada) || 0);
    });
    return totales;
  }, [historial]);
  const hayDespachos = Object.keys(despachosPorCd).length > 0;

  const term = searchTerm.toLowerCase();
  const filteredData = historial.filter(item => {
    const matchesSearch =
      item.productoNombre?.toLowerCase().includes(term) ||
      item.entregadoA?.toLowerCase().includes(term) ||
      (item.cdDestino && getSedeLabel(item.cdDestino).toLowerCase().includes(term));
    const matchesCd =
      filtroCd === "todos" ||
      (filtroCd === "personas" ? !item.cdDestino : item.cdDestino === filtroCd);
    return matchesSearch && matchesCd;
  });

  const cambiarFiltroCd = (valor) => {
    setFiltroCd(valor);
    setVisibleItems(ITEMS_PER_PAGE);
  };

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

      {hayDespachos && (
        <Card className="mb-4 p-4">
          <div className="mb-3 flex items-center gap-2">
            <Truck size={16} className="text-sky-600" />
            <p className="text-sm font-semibold text-slate-900">Unidades enviadas a cada CD</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {SEDES.map(sede => {
              const activo = filtroCd === sede.value;
              return (
                <button
                  key={sede.value}
                  type="button"
                  onClick={() => cambiarFiltroCd(activo ? "todos" : sede.value)}
                  className={cx(
                    "rounded-xl px-3 py-2.5 text-left ring-1 ring-inset transition",
                    activo ? "bg-sky-50 ring-sky-300" : "bg-white ring-slate-200 hover:bg-slate-50"
                  )}
                >
                  <p className={cx("text-xs font-medium", activo ? "text-sky-700" : "text-slate-500")}>{sede.label}</p>
                  <p className="tabular text-lg font-bold text-slate-900">{(despachosPorCd[sede.value] || 0).toLocaleString("es-CO")}</p>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-slate-400">Toca un CD para ver solo sus despachos.</p>
        </Card>
      )}

      {hayDespachos && (
        <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">
          {[
            { value: "todos", label: "Todo" },
            ...SEDES.map(sede => ({ value: sede.value, label: `CD ${sede.label}` })),
            { value: "personas", label: "A personas" },
          ].map(opcion => (
            <button
              key={opcion.value}
              type="button"
              onClick={() => cambiarFiltroCd(opcion.value)}
              className={cx(
                "shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition",
                filtroCd === opcion.value ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"
              )}
            >
              {opcion.label}
            </button>
          ))}
        </div>
      )}

      <SearchInput
        value={searchTerm}
        placeholder="Buscar por producto, persona o CD..."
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
              ...(selectedItem.cdDestino ? [{ icon: Truck, label: 'CD destino', value: getSedeLabel(selectedItem.cdDestino) }] : []),
              { icon: User, label: selectedItem.cdDestino ? 'Recibe' : 'Entregado a', value: selectedItem.entregadoA },
              ...(selectedItem.cdDestino ? [] : [{ icon: Hash, label: 'Cédula', value: selectedItem.cedula }]),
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
