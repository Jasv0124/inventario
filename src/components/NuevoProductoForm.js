import React, { useMemo, useRef, useState } from 'react';
import { addDoc, collection, doc, updateDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { v4 as uuidv4 } from 'uuid';
import { AlertCircle, Boxes, CheckCircle2, Image as ImageIcon, Loader2, MapPin, Plus, Trash2 } from 'lucide-react';
import { auth, db, storage } from '../firebase';
import { DEFAULT_SEDE, SEDES, UBICACIONES, getSedeLabel } from '../utils/sedes';
import { Field } from './ui';

const filaVacia = () => ({ genero: '', talla: '', cantidad: '' });
const TODAS_LAS_SEDES = 'todas';

/**
 * Formulario para crear un producto nuevo en el inventario.
 * - Sin `sedeFija`: muestra un selector de sede (CD).
 * - Con `sedeFija`: el producto se crea siempre en esa sede.
 * - `permitirTodas`: agrega la opción "Todos los CD", que crea el producto
 *   en cada CD con las mismas tallas y cantidades.
 * `onCreated(producto, sedesDestino)` se llama una vez por cada producto creado.
 */
function NuevoProductoForm({ sedeFija, sedeInicial = DEFAULT_SEDE, permitirTodas = false, onCreated, onImageUploaded, onError }) {
  const [nombre, setNombre] = useState('');
  const [sede, setSede] = useState(sedeInicial);
  const [tallas, setTallas] = useState([filaVacia()]);
  const [imagen, setImagen] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const imageInputRef = useRef(null);

  const sedeDestino = sedeFija || sede;

  const totalInventario = useMemo(() => {
    return tallas.reduce((s, t) => s + (parseInt(t.cantidad) || 0), 0);
  }, [tallas]);

  const updateTalla = (index, field, value) => {
    setTallas(prev => prev.map((fila, i) => (i === index ? { ...fila, [field]: value } : fila)));
  };

  const validateForm = () => {
    const errors = {};
    if (!nombre.trim()) errors.nombre = 'Requerido';
    if (!sedeDestino) errors.sede = 'Requerido';
    tallas.forEach((t, i) => {
      if (!t.genero) errors[`genero_${i}`] = '!';
      if (!t.talla) errors[`talla_${i}`] = '!';
      if (!t.cantidad || t.cantidad <= 0) errors[`cantidad_${i}`] = '!';
    });
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Sube la foto una sola vez y la asigna a todos los productos creados.
  const uploadProductImage = async (productIds, file) => {
    try {
      const imgRef = ref(storage, `productos/${productIds[0]}/${uuidv4()}-${file.name}`);
      const snap = await uploadBytes(imgRef, file);
      const imageUrl = await getDownloadURL(snap.ref);
      await Promise.all(productIds.map(productId => updateDoc(doc(db, 'productos', productId), { imagen: imageUrl })));
      productIds.forEach(productId => onImageUploaded?.(productId, imageUrl));
    } catch (e) {
      console.error(e);
      onError?.('Producto guardado, pero no se pudo subir la imagen');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    try {
      setIsSubmitting(true);

      const tallasObj = tallas.reduce((acc, { genero, talla, cantidad }) => {
        if (!acc[genero]) acc[genero] = {};
        acc[genero][talla] = { cantidad: parseInt(cantidad) };
        return acc;
      }, {});

      const sedesDestino = sedeDestino === TODAS_LAS_SEDES
        ? SEDES.map(item => item.value)
        : [sedeDestino];
      const fechaCreacion = new Date();
      const idsCreados = [];

      for (const sedeProducto of sedesDestino) {
        const productoData = {
          nombre,
          tallas: tallasObj,
          cantidad: totalInventario,
          imagen: '',
          sede: sedeProducto,
          fechaCreacion,
          creadoPor: auth.currentUser?.email || null,
        };
        const docRef = await addDoc(collection(db, 'productos'), productoData);
        idsCreados.push(docRef.id);
        onCreated?.({ id: docRef.id, ...productoData }, sedesDestino);
      }

      // La sede elegida se conserva para poder cargar varios productos seguidos al mismo CD.
      setNombre('');
      setTallas([filaVacia()]);
      setFormErrors({});
      const imagenParaSubir = imagen;
      setImagen(null);
      if (imageInputRef.current) imageInputRef.current.value = '';

      if (imagenParaSubir) {
        void uploadProductImage(idsCreados, imagenParaSubir);
      }
    } catch (e) {
      console.error(e);
      onError?.('Error al guardar producto');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 p-5">
      <div className={`grid gap-4 ${sedeFija ? '' : 'sm:grid-cols-2'}`}>
        <Field label="Nombre del producto" htmlFor="nombre-producto" error={formErrors.nombre}>
          <input
            id="nombre-producto"
            placeholder="Ej. Camiseta deportiva"
            value={nombre}
            onChange={e => setNombre(e.target.value)}
            className={`input-field ${formErrors.nombre ? 'input-error' : ''}`}
          />
        </Field>

        {sedeFija ? (
          <p className="flex items-center gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600 ring-1 ring-inset ring-slate-200/70">
            <MapPin size={15} className="text-slate-400" />
            Se agregará al inventario de <span className="font-semibold text-slate-900">{getSedeLabel(sedeFija)}</span>
          </p>
        ) : (
          <Field
            label="Sede (CD)"
            htmlFor="sede-producto"
            error={formErrors.sede}
            hint={sede === TODAS_LAS_SEDES ? `Se creará en los ${SEDES.length} CD, cada uno con las cantidades de abajo.` : undefined}
          >
            <select
              id="sede-producto"
              value={sede}
              onChange={e => setSede(e.target.value)}
              className={`select-field ${formErrors.sede ? 'input-error' : ''}`}
            >
              {UBICACIONES.map(item => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
              {permitirTodas && (
                <option value={TODAS_LAS_SEDES}>Todos los CD</option>
              )}
            </select>
          </Field>
        )}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="field-label mb-0">Tallas y stock</span>
          <button
            type="button"
            onClick={() => setTallas(prev => [...prev, filaVacia()])}
            className="btn-ghost btn-sm text-brand-700 hover:bg-brand-50 hover:text-brand-800"
          >
            <Plus size={14} /> Agregar fila
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200">
          <div className="hidden grid-cols-[1.2fr_1fr_0.8fr_40px] gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-500 sm:grid">
            <span>Género</span>
            <span>Talla</span>
            <span>Cantidad</span>
            <span />
          </div>
          <div className="divide-y divide-slate-100">
            {tallas.map((t, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_40px] gap-2 p-2.5 sm:grid-cols-[1.2fr_1fr_0.8fr_40px]">
                <select
                  value={t.genero}
                  onChange={e => updateTalla(i, 'genero', e.target.value)}
                  className={`select-field col-span-2 sm:col-span-1 ${formErrors[`genero_${i}`] ? 'input-error' : ''}`}
                  aria-label="Género"
                >
                  <option value="">Género</option>
                  <option value="hombre">Hombre</option>
                  <option value="mujer">Mujer</option>
                  <option value="unisex">Unisex</option>
                </select>
                <input
                  placeholder="Talla"
                  value={t.talla}
                  onChange={e => updateTalla(i, 'talla', e.target.value)}
                  className={`input-field ${formErrors[`talla_${i}`] ? 'input-error' : ''}`}
                  aria-label="Talla"
                />
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="Cant."
                  value={t.cantidad}
                  onChange={e => updateTalla(i, 'cantidad', e.target.value)}
                  className={`input-field tabular ${formErrors[`cantidad_${i}`] ? 'input-error' : ''}`}
                  aria-label="Cantidad"
                />
                <button
                  type="button"
                  onClick={() => setTallas(prev => prev.filter((_, idx) => idx !== i))}
                  disabled={tallas.length <= 1}
                  className="icon-btn row-start-1 col-start-3 self-center text-slate-400 hover:bg-rose-50 hover:text-rose-600 sm:row-auto sm:col-auto"
                  title="Quitar fila"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
        {Object.keys(formErrors).some(key => /_\d+$/.test(key)) && (
          <p className="field-error"><AlertCircle size={12} /> Completa género, talla y una cantidad mayor que cero en cada fila.</p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center justify-between rounded-xl bg-brand-50/70 px-4 py-3 ring-1 ring-inset ring-brand-600/10">
          <div>
            <p className="text-xs font-medium text-brand-700/80">Total acumulado</p>
            <p className="tabular text-xl font-bold text-brand-700">
              {totalInventario} <span className="text-sm font-medium">{sedeDestino === TODAS_LAS_SEDES ? 'unidades por CD' : 'unidades'}</span>
            </p>
          </div>
          <Boxes size={22} className="text-brand-400" />
        </div>

        <label className="group flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3 transition hover:border-brand-400 hover:bg-brand-50/40">
          <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={e => setImagen(e.target.files[0])} />
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${imagen ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500 group-hover:bg-brand-100 group-hover:text-brand-600'}`}>
            {imagen ? <CheckCircle2 size={18} /> : <ImageIcon size={18} />}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-800">{imagen ? 'Cambiar foto' : 'Subir foto'}</p>
            <p className="truncate text-xs text-slate-500">{imagen ? imagen.name : 'PNG o JPG (opcional)'}</p>
          </div>
        </label>
      </div>

      <button disabled={isSubmitting} className="btn-primary btn-lg w-full">
        {isSubmitting ? <Loader2 className="animate-spin" size={18} /> : <Plus size={18} />}
        Guardar producto
      </button>
    </form>
  );
}

export default NuevoProductoForm;
