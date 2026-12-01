import React from 'react';
import { ChevronRight, Package, Truck } from 'lucide-react';
import { getSedeLabel } from '../utils/sedes';
import { Badge } from './ui';

export const formatFecha = (fecha) => {
  if (!fecha) return '—';
  const date = fecha.seconds ? new Date(fecha.seconds * 1000) : new Date(fecha);
  if (isNaN(date.getTime())) return '—';

  return date.toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export function DeliveryRow({ item, sedeLabel, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-4 p-4 text-left transition hover:bg-slate-50/80"
    >
      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
        {item.evidenciaFoto ? (
          <img src={item.evidenciaFoto} className="h-full w-full object-cover" alt="" loading="lazy" decoding="async" />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Package size={18} className="text-slate-300" />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="truncate text-sm font-semibold text-slate-900">{item.productoNombre || item.producto || 'Producto'}</p>
          <span className="shrink-0 text-xs text-slate-400">{formatFecha(item.fecha)}</span>
        </div>
        <p className="mt-0.5 truncate text-sm text-slate-500">{item.entregadoA || 'Sin destinatario'}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {item.cdDestino && <Badge tone="info"><Truck size={12} /> CD {getSedeLabel(item.cdDestino)}</Badge>}
          {sedeLabel && <Badge tone="neutral">{sedeLabel}</Badge>}
          {item.talla && <Badge tone="brand">Talla {item.talla}</Badge>}
          {item.cantidadEntregada != null && <Badge tone="success" className="tabular">{item.cantidadEntregada} unid.</Badge>}
          {item.evidenciaDanio && <Badge tone="warning">Con daño</Badge>}
        </div>
      </div>

      <ChevronRight size={18} className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" />
    </button>
  );
}

export function DetailList({ rows }) {
  return (
    <dl className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200/80">
      {rows.map(({ icon: Icon, label, value }) => (
        <div key={label} className="flex items-center justify-between gap-4 px-4 py-3">
          <dt className="flex items-center gap-2.5 text-sm text-slate-500">
            {Icon && <Icon size={15} className="text-slate-400" />}
            {label}
          </dt>
          <dd className="min-w-0 truncate text-right text-sm font-medium text-slate-900">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function DeliveryListSkeleton({ rows = 4 }) {
  return (
    <div className="divide-y divide-slate-100">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex gap-4 p-4">
          <div className="skeleton h-12 w-12" />
          <div className="flex-1 space-y-2 py-1">
            <div className="skeleton h-3.5 w-1/2" />
            <div className="skeleton h-3 w-1/3" />
            <div className="flex gap-2">
              <div className="skeleton h-5 w-14" />
              <div className="skeleton h-5 w-14" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
