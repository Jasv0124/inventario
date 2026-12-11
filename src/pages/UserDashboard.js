import React, { useEffect, useState, useMemo, useCallback, lazy, Suspense } from 'react';
import { collection, onSnapshot, doc, updateDoc, addDoc, query, where, getDocs, getDoc, runTransaction } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { auth, db, storage } from '../firebase';
import { getAuth, signOut } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';
import { v4 as uuidv4 } from 'uuid';
import {
  Package, Clock, LogOut, ChevronRight, Camera, AlertTriangle,
  CheckCircle2, Loader2, User, Hash, Ruler, MapPin, PackageCheck, IdCard,
  PackagePlus, CalendarClock, Truck, Warehouse, Plus, Download
} from 'lucide-react';
import { Alert, Avatar, Badge, Card, CardHeader, EmptyState, Field, IconInput, Logo, Modal, SearchInput, SegmentedControl, TabBar, Toast, stockTone } from '../components/ui';
import NuevoProductoForm from '../components/NuevoProductoForm';
import AjustarExistenciasModal from '../components/AjustarExistenciasModal';
import { cloneTallas } from '../utils/productos';
import { descargarExcel, filasHistorial, filasInventario } from '../utils/exportarExcel';
import { DEFAULT_SEDE, SEDES, UBICACIONES, isBodegaCentral, getAllowedSedesByEmail, getCleanDisplayName, getFallbackSedeByEmail, getForcedSedeByEmail, getSedeFromDisplayName, getSedeLabel, normalizeEmail } from '../utils/sedes';

const Historial = lazy(() => import('./historialuser'));

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────────────────────────

function UserDashboard() {
  const [productos, setProductos] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [modalEntregarOpen, setModalEntregarOpen] = useState(false);
  const [productoSeleccionado, setProductoSeleccionado] = useState(null);
  const [cantidadEntregar, setCantidadEntregar] = useState(1);
  const [entregadoA, setEntregadoA] = useState('');
  const [cedula, setCedula] = useState('');
  const [genero, setGenero] = useState('');
  const [talla, setTalla] = useState('');
  const [evidenciaFoto, setEvidenciaFoto] = useState(null);
  const [vista, setVista] = useState('productos'); // 'productos' | 'subir' | 'historial'
  const [ultimaEntrega, setUltimaEntrega] = useState({ status: 'idle' });
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [userSede, setUserSede] = useState('');
  const [allowedSedes, setAllowedSedes] = useState([]);
  const [successMsg, setSuccessMsg] = useState('');
  // Bodega central: puede despachar a un CD o entregar a una persona
  const [tipoDestino, setTipoDestino] = useState('cd'); // 'cd' | 'persona'
  const [cdDestino, setCdDestino] = useState('');
  const [productoAReabastecer, setProductoAReabastecer] = useState(null);
  const [showDescargar, setShowDescargar] = useState(false);
  const navigate = useNavigate();

  const esCentral = isBodegaCentral(userSede);
  const modoDespacho = esCentral && tipoDestino === 'cd';

  // ─── LÓGICA ORIGINAL (MANTENIDA) ────────────────────────────────────────────

  useEffect(() => {
    const unsubscribeAuth = auth.onAuthStateChanged(async user => {
      if (!user) {
        navigate('/login');
        return;
      }

      setIsLoading(true);
      const resolvedSede = await resolveUserSede(user);
      const emailSedes = getAllowedSedesByEmail(user.email);
      const resolvedAllowedSedes = emailSedes.length > 0
        ? emailSedes
        : (resolvedSede ? [resolvedSede] : []);
      const initialSede = resolvedAllowedSedes.includes(resolvedSede)
        ? resolvedSede
        : resolvedAllowedSedes[0] || '';

      setAllowedSedes(resolvedAllowedSedes);
      setUserSede(initialSede);

      if (!initialSede) {
        setProductos([]);
        setError('No tienes una sede asignada. Contacta al administrador.');
        setIsLoading(false);
      }
    });

    return () => unsubscribeAuth();
  }, [navigate]);

  useEffect(() => {
    if (!userSede) return undefined;

    setIsLoading(true);
    setProductos([]);
    let legacyDefaultSedeLoaded = false;

    const unsubscribeProducts = onSnapshot(
        query(collection(db, 'productos'), where('sede', '==', userSede)),
        (snapshot) => {
          const data = snapshot.docs.map(doc => normalizeProducto({ id: doc.id, ...doc.data() }));
          setProductos(data);
          setError(null);
          setIsLoading(false);

          if (userSede === DEFAULT_SEDE && !legacyDefaultSedeLoaded) {
            legacyDefaultSedeLoaded = true;
            void loadLegacyDefaultSedeProducts(data, setProductos);
          }
        },
        (err) => {
          console.error(err);
          setError('Error al cargar productos');
          setIsLoading(false);
        }
      );

    return () => unsubscribeProducts();
  }, [userSede]);

  const handleLogout = async () => {
    try {
      const authInstance = getAuth();
      await signOut(authInstance);
      navigate('/login');
    } catch (e) { console.error(e); }
  };

  const isSizeFilteredProduct = useCallback((producto) => Boolean(producto?.requiresSizeSelection), []);

  // Al escribir una cédula válida, busca la última vez que esa persona recibió
  // este producto, para mostrarlo antes de confirmar la entrega (no bloquea).
  const productoSeleccionadoId = productoSeleccionado?.id;
  useEffect(() => {
    const cedulaVal = cedula.trim();
    if (!modalEntregarOpen || modoDespacho || !productoSeleccionadoId || !/^\d{8,}$/.test(cedulaVal)) {
      setUltimaEntrega({ status: 'idle' });
      return undefined;
    }

    let cancelled = false;
    setUltimaEntrega({ status: 'loading' });
    const timer = setTimeout(async () => {
      try {
        const snap = await getDocs(query(
          collection(db, 'historial'),
          where('cedula', '==', cedulaVal),
          where('productoId', '==', productoSeleccionadoId)
        ));
        if (cancelled) return;
        const entregas = snap.docs
          .map(item => item.data())
          .sort((a, b) => (toDateValue(b.fecha)?.getTime() || 0) - (toDateValue(a.fecha)?.getTime() || 0));
        setUltimaEntrega(entregas.length > 0
          ? { status: 'found', data: entregas[0], total: entregas.length }
          : { status: 'none' });
      } catch (e) {
        console.error(e);
        if (!cancelled) setUltimaEntrega({ status: 'error' });
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cedula, modalEntregarOpen, modoDespacho, productoSeleccionadoId]);

  const validateForm = () => {
    const errors = {};
    const cantidad = Number(cantidadEntregar);
    if (modoDespacho) {
      // Despacho a un CD: solo se exige el CD; quién recibe y la foto son opcionales
      if (!cdDestino) errors.cdDestino = 'Selecciona el CD';
    } else {
      if (!entregadoA.trim()) errors.entregadoA = 'Requerido';
      if (!cedula.match(/^\d{8,}$/)) errors.cedula = 'Cédula inválida';
      if (!evidenciaFoto) errors.evidenciaFoto = 'Sube foto de evidencia';
    }
    if (!Number.isInteger(cantidad) || cantidad < 1) {
      errors.cantidadEntregar = 'Ingresa una cantidad válida';
    } else if (cantidad > stockDisponible) {
      errors.cantidadEntregar = `Solo hay ${stockDisponible} disponibles`;
    }
    if (isSizeFilteredProduct(productoSeleccionado)) {
      if (!genero) errors.genero = 'Selecciona género';
      if (!talla) errors.talla = 'Selecciona talla';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const entregarProducto = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    try {
      setIsSubmitting(true);
      const cantidad = Number(cantidadEntregar);

      let fotoURL = null;
      if (evidenciaFoto) {
        const fotoRef = ref(storage, `historial/${uuidv4()}-${evidenciaFoto.name}`);
        const snapFoto = await uploadBytes(fotoRef, evidenciaFoto);
        fotoURL = await getDownloadURL(snapFoto.ref);
      }

      const registro = {
        productoId: productoSeleccionado.id,
        productoNombre: productoSeleccionado.nombre,
        cantidadEntregada: cantidad,
        entregadoA: modoDespacho ? (entregadoA.trim() || `CD ${getSedeLabel(cdDestino)}`) : entregadoA,
        cedula: modoDespacho ? null : cedula.trim(),
        talla,
        genero: isSizeFilteredProduct(productoSeleccionado) ? genero : null,
        entregadoPor: auth.currentUser?.email || 'operador',
        fecha: new Date(),
        evidenciaFoto: fotoURL,
        evidenciaDanio: null,
        sede: userSede,
      };

      if (modoDespacho) {
        await registrarDespachoACd({
          producto: productoSeleccionado,
          cantidad,
          genero,
          talla,
          usaTallas: isSizeFilteredProduct(productoSeleccionado),
          sedeOrigen: userSede,
          cdDestino,
          registro,
        });
      } else {
        const updateData = { cantidad: productoSeleccionado.cantidad - cantidad };
        if (isSizeFilteredProduct(productoSeleccionado)) {
          const newTallas = { ...productoSeleccionado.tallas };
          newTallas[genero][talla].cantidad -= cantidad;
          updateData.tallas = newTallas;
        }

        await updateDoc(doc(db, 'productos', productoSeleccionado.id), updateData);
        await addDoc(collection(db, 'historial'), registro);
      }

      setSuccessMsg(modoDespacho
        ? (cdDestino === userSede
          ? `Despacho a ${getSedeLabel(cdDestino)} registrado`
          : `Despacho registrado: ${cantidad} unid. sumadas a ${getSedeLabel(cdDestino)}`)
        : 'Entrega registrada con éxito');
      setModalEntregarOpen(false);
      // Reset form
      setEntregadoA('');
      setCedula('');
      setCantidadEntregar(1);
      setEvidenciaFoto(null);
    } catch (e) {
      console.error(e);
      setError(ERRORES_DESPACHO.includes(e.message)
        ? e.message
        : modoDespacho ? 'Error al registrar el despacho' : 'Error al registrar entrega');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ─── FILTROS Y MEMO ─────────────────────────────────────────────────────────

  const filteredProductos = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return productos;
    return productos.filter(p => p.searchName.includes(term));
  }, [productos, searchTerm]);

  const openEntregaModal = useCallback((producto) => {
    setProductoSeleccionado(producto);
    setCantidadEntregar(1);
    setGenero('');
    setTalla('');
    setFormErrors({});
    setError(null);
    setModalEntregarOpen(true);
  }, []);

  const availableGeneros = useMemo(() => 
    productoSeleccionado?.tallas ? Object.keys(productoSeleccionado.tallas) : [], 
  [productoSeleccionado]);

  const availableTallas = useMemo(() => 
    genero && productoSeleccionado?.tallas?.[genero] ? Object.keys(productoSeleccionado.tallas[genero]) : [], 
  [genero, productoSeleccionado]);

  const stockDisponible = useMemo(() => {
    if (!productoSeleccionado) return 0;
    if (genero && talla && productoSeleccionado.tallas?.[genero]?.[talla]) {
      return roundNumber(productoSeleccionado.tallas[genero][talla].cantidad);
    }
    return roundNumber(productoSeleccionado.cantidad);
  }, [genero, productoSeleccionado, talla]);

  // ─── RENDERIZADO ────────────────────────────────────────────────────────────

  const currentUser = auth.currentUser;
  const nombreUsuario = getCleanDisplayName(currentUser?.displayName || '') || (currentUser?.email || '').split('@')[0];
  const totalUnidades = productos.reduce((sum, p) => sum + (p.cantidad || 0), 0);
  const agotados = productos.filter(p => p.cantidad <= 0).length;
  const vistaActual = vista === 'subir' && !esCentral ? 'productos' : vista;
  const vistas = [
    { value: 'productos', label: esCentral ? 'Despachar' : 'Entregar', icon: esCentral ? Truck : Package },
    ...(esCentral ? [{ value: 'subir', label: 'Subir', icon: PackagePlus }] : []),
    { value: 'historial', label: 'Historial', icon: Clock },
  ];
  const abrirReabastecer = esCentral ? setProductoAReabastecer : undefined;

  return (
    <div className="min-h-screen bg-slate-50 pb-28 md:pb-12">

      {/* ── NAVBAR ── */}
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/85 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-3xl items-center gap-3 px-4 sm:px-6">
          <Logo />
          <div className="ml-auto flex items-center gap-2">
            {userSede && (
              esCentral ? (
                <span className="hidden items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-700 ring-1 ring-inset ring-brand-600/15 sm:inline-flex">
                  <Warehouse size={13} /> Bodega central
                </span>
              ) : (
                <span className="hidden items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600 sm:inline-flex">
                  <MapPin size={13} /> {getSedeLabel(userSede)}
                </span>
              )
            )}
            {userSede && (
              <button onClick={() => setShowDescargar(true)} className="btn-ghost px-3" title="Descargar inventario o historial">
                <Download size={16} />
                <span className="hidden sm:inline">Descargar</span>
              </button>
            )}
            <button onClick={handleLogout} className="btn-ghost px-3" title="Cerrar sesión">
              <LogOut size={16} />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-6 sm:px-6 sm:pt-8">
        {/* ── SALUDO ── */}
        <div className="mb-6 flex items-center gap-3">
          <Avatar name={nombreUsuario || 'U'} size="lg" />
          <div className="min-w-0">
            <p className="text-sm text-slate-500">Hola,</p>
            <h1 className="truncate text-xl font-bold capitalize tracking-tight text-slate-900">{nombreUsuario || 'Operador'}</h1>
            {esCentral && (
              <p className="text-xs text-slate-500">Bodega central · despachas a todos los CD</p>
            )}
          </div>
        </div>

        {allowedSedes.length > 1 && (
          <div className="mb-5">
            <p className="field-label">Sede que vas a administrar</p>
            <SegmentedControl
              value={userSede}
              onChange={(value) => {
                setModalEntregarOpen(false);
                setVista('productos');
                setSearchTerm('');
                setUserSede(value);
              }}
              options={UBICACIONES
                .filter(sede => allowedSedes.includes(sede.value))
                .map(sede => ({ value: sede.value, label: sede.label }))}
            />
          </div>
        )}

        <SegmentedControl
          className="mb-6 hidden md:inline-flex"
          value={vistaActual}
          onChange={setVista}
          options={vistas.map(({ value, label, icon }) => ({ value, label, icon }))}
        />

        {vistaActual === 'historial' ? (
          <Suspense fallback={<div className="skeleton h-40" />}>
            <Historial sede={userSede} />
          </Suspense>
        ) : vistaActual === 'subir' ? (
          <div className="animate-fade-in-up">
            {error && (
              <Alert tone="danger" onClose={() => setError(null)} className="mb-5">{error}</Alert>
            )}
            <Card>
              <CardHeader
                icon={PackagePlus}
                tone="brand"
                title="Subir producto o EPP nuevo"
                subtitle="Elige a qué CD lo agregas, o a todos"
              />
              <div className="space-y-2 px-5 pt-4 text-sm text-slate-500">
                <p className="flex items-start gap-2">
                  <MapPin size={15} className="mt-0.5 shrink-0 text-slate-400" />
                  Lo que agregues a {getSedeLabel(userSede)} es tu stock para despachar. Lo que agregues a otro CD queda en el inventario de ese CD.
                </p>
                <p className="flex items-start gap-2">
                  <Plus size={15} className="mt-0.5 shrink-0 text-slate-400" />
                  ¿El producto ya está en tu stock? No lo crees de nuevo: en "Despachar" toca su botón + para sumarle unidades.
                </p>
              </div>
              <NuevoProductoForm
                sedeInicial={userSede}
                permitirTodas
                onCreated={(producto, sedesDestino) => setSuccessMsg(
                  sedesDestino.length > 1
                    ? `"${producto.nombre}" se agregó a los ${sedesDestino.length} CD`
                    : `"${producto.nombre}" se agregó a ${getSedeLabel(producto.sede)}`
                )}
                onError={setError}
              />
            </Card>
          </div>
        ) : (
          <div className="animate-fade-in-up">
            {error && (
              <Alert tone="danger" onClose={() => setError(null)} className="mb-5">{error}</Alert>
            )}

            {/* Resumen */}
            <div className="mb-5 grid grid-cols-3 gap-3">
              <MiniStat label="Productos" value={isLoading ? '—' : productos.length} />
              <MiniStat label="Unidades" value={isLoading ? '—' : totalUnidades.toLocaleString('es-CO')} />
              <MiniStat label="Agotados" value={isLoading ? '—' : agotados} tone={agotados > 0 ? 'text-rose-600' : 'text-slate-900'} />
            </div>

            {/* Buscador */}
            <SearchInput
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar producto por nombre..."
              className="mb-4"
            />

            {/* Listado de Productos */}
            <Card className="overflow-hidden">
              {isLoading ? (
                <div className="divide-y divide-slate-100">
                  {[1, 2, 3, 4].map(i => (
                    <div key={i} className="flex items-center gap-4 p-4">
                      <div className="skeleton h-14 w-14" />
                      <div className="flex-1 space-y-2">
                        <div className="skeleton h-3.5 w-1/2" />
                        <div className="skeleton h-5 w-24" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredProductos.length === 0 ? (
                <EmptyState
                  icon={Package}
                  title={searchTerm ? 'Sin resultados' : esCentral ? 'Tu stock está vacío' : `No hay productos en ${getSedeLabel(userSede)}`}
                  description={searchTerm ? 'Prueba con otro nombre.' : esCentral ? 'Sube tu primer producto o EPP desde la pestaña "Subir".' : 'Cuando el administrador agregue inventario aparecerá aquí.'}
                  action={!searchTerm && esCentral ? (
                    <button type="button" onClick={() => setVista('subir')} className="btn-primary">
                      <PackagePlus size={16} /> Subir producto
                    </button>
                  ) : null}
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredProductos.map((p) => (
                    <ProductRow
                      key={p.id}
                      producto={p}
                      onOpen={openEntregaModal}
                      onRestock={abrirReabastecer}
                    />
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}
      </main>

      <TabBar
        className="md:hidden"
        items={vistas.map(({ value, label, icon }) => ({
          label,
          icon,
          active: vistaActual === value,
          onClick: () => setVista(value),
        }))}
      />

      {showDescargar && userSede && (
        <DescargarReportesModal
          sede={userSede}
          productos={productos}
          productosCargando={isLoading}
          onClose={() => setShowDescargar(false)}
        />
      )}

      {/* ── MODAL DE ENTREGA ── */}
      {modalEntregarOpen && productoSeleccionado && (
        <Modal
          onClose={() => setModalEntregarOpen(false)}
          closeDisabled={isSubmitting}
          icon={modoDespacho ? Truck : PackageCheck}
          tone="brand"
          title={modoDespacho ? 'Despachar a un CD' : 'Entregar producto'}
          subtitle={productoSeleccionado.nombre}
          footer={(
            <>
              <button type="button" onClick={() => setModalEntregarOpen(false)} disabled={isSubmitting} className="btn-secondary flex-1 sm:flex-none">
                Cancelar
              </button>
              <button type="submit" form="form-entrega" disabled={isSubmitting} className="btn-primary flex-[2] sm:flex-none">
                {isSubmitting ? <Loader2 className="animate-spin" size={18} /> : <CheckCircle2 size={18} />}
                {modoDespacho ? 'Confirmar despacho' : 'Confirmar entrega'}
              </button>
            </>
          )}
        >
          <form id="form-entrega" onSubmit={entregarProducto} className="space-y-4">
            <div className="flex items-center justify-between gap-4 rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-inset ring-slate-200/70">
              <div>
                <p className="text-xs font-medium text-slate-500">Disponible</p>
                <p className="tabular text-2xl font-bold text-slate-900">{stockDisponible}</p>
              </div>
              <Badge tone={stockTone(stockDisponible)}>
                {genero && talla ? <span className="capitalize">{genero} {talla}</span> : 'Total'}
              </Badge>
            </div>

            {error && (
              <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>
            )}

            {esCentral && (
              <SegmentedControl
                value={tipoDestino}
                onChange={(value) => { setTipoDestino(value); setFormErrors({}); }}
                options={[
                  { value: 'cd', label: 'A un CD', icon: Truck },
                  { value: 'persona', label: 'A una persona', icon: User },
                ]}
              />
            )}

            {modoDespacho ? (
              <>
                <Field
                  label="CD de destino"
                  htmlFor="cd-destino"
                  error={formErrors.cdDestino}
                  hint={cdDestino ? `Se descuenta de tu stock y se suma al inventario de ${getSedeLabel(cdDestino)}.` : undefined}
                >
                  <select
                    id="cd-destino"
                    value={cdDestino}
                    onChange={e => setCdDestino(e.target.value)}
                    className={`select-field ${formErrors.cdDestino ? 'input-error' : ''}`}
                  >
                    <option value="">Selecciona el CD</option>
                    {SEDES.map(sede => (
                      <option key={sede.value} value={sede.value}>{sede.label}</option>
                    ))}
                  </select>
                </Field>

                <Field label="Recibe en el CD (opcional)">
                  <IconInput
                    icon={User}
                    placeholder="Nombre de quien recibe"
                    value={entregadoA}
                    onChange={e => setEntregadoA(e.target.value)}
                  />
                </Field>
              </>
            ) : (
              <>
                <Field label="Cédula" error={formErrors.cedula}>
                  <IconInput
                    icon={IdCard}
                    placeholder="Número de identificación"
                    type="number"
                    inputMode="numeric"
                    value={cedula}
                    onChange={e => setCedula(e.target.value)}
                    error={formErrors.cedula}
                  />
                </Field>

                <UltimaEntregaInfo
                  estado={ultimaEntrega}
                  nombreActual={entregadoA}
                  onUsarNombre={setEntregadoA}
                />

                <Field label="Entregado a" error={formErrors.entregadoA}>
                  <IconInput
                    icon={User}
                    placeholder="Nombre completo"
                    value={entregadoA}
                    onChange={e => setEntregadoA(e.target.value)}
                    error={formErrors.entregadoA}
                  />
                </Field>
              </>
            )}

            {isSizeFilteredProduct(productoSeleccionado) ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Género" error={formErrors.genero}>
                  <select
                    className={`select-field capitalize ${formErrors.genero ? 'input-error' : ''}`}
                    value={genero}
                    onChange={e => { setGenero(e.target.value); setTalla(''); }}
                  >
                    <option value="">Seleccionar</option>
                    {availableGeneros.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                </Field>
                <Field label="Talla" error={formErrors.talla}>
                  <select
                    disabled={!genero}
                    className={`select-field ${formErrors.talla ? 'input-error' : ''}`}
                    value={talla}
                    onChange={e => setTalla(e.target.value)}
                  >
                    <option value="">Seleccionar</option>
                    {availableTallas.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </Field>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={modoDespacho ? 'Cantidad a despachar' : 'Cantidad a entregar'} error={formErrors.cantidadEntregar}>
                <IconInput
                  icon={Hash}
                  placeholder="Ej. 1"
                  type="number"
                  min="1"
                  max={stockDisponible}
                  step="1"
                  inputMode="numeric"
                  value={cantidadEntregar}
                  onChange={e => setCantidadEntregar(e.target.value)}
                  error={formErrors.cantidadEntregar}
                />
              </Field>

              {!isSizeFilteredProduct(productoSeleccionado) && (
                <Field label="Talla (opcional)">
                  <IconInput icon={Ruler} placeholder="Ej. L, XL, 40" value={talla} onChange={e => setTalla(e.target.value)} />
                </Field>
              )}
            </div>

            {/* Evidencia */}
            <div>
              <p className="field-label">{modoDespacho ? 'Foto del despacho (opcional)' : 'Evidencia'}</p>
              <EvidenceInput
                file={evidenciaFoto}
                onChange={setEvidenciaFoto}
                icon={Camera}
                label={modoDespacho ? 'Foto del despacho' : 'Foto de entrega'}
                readyLabel="Foto lista"
                error={formErrors.evidenciaFoto}
              />
              {formErrors.evidenciaFoto && (
                <p className="field-error"><AlertTriangle size={12} /> {formErrors.evidenciaFoto}</p>
              )}
            </div>
          </form>
        </Modal>
      )}

      {productoAReabastecer && (
        <AjustarExistenciasModal
          producto={productoAReabastecer}
          soloSumar
          onClose={() => setProductoAReabastecer(null)}
          onSaved={(producto, unidades) => {
            setProductoAReabastecer(null);
            setSuccessMsg(`Se sumaron ${unidades} unidades a "${producto.nombre}"`);
          }}
        />
      )}

      <Toast message={successMsg} onClose={() => setSuccessMsg('')} />
    </div>
  );
}

export default UserDashboard;

function MiniStat({ label, value, tone = 'text-slate-900' }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white px-3 py-3 shadow-card sm:px-4">
      <p className="truncate text-xs font-medium text-slate-500">{label}</p>
      <p className={`tabular mt-0.5 text-xl font-bold tracking-tight ${tone}`}>{value}</p>
    </div>
  );
}

function UltimaEntregaInfo({ estado, nombreActual, onUsarNombre }) {
  if (estado.status === 'idle') return null;

  if (estado.status === 'loading') {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500 ring-1 ring-inset ring-slate-200/70">
        <Loader2 size={15} className="animate-spin" /> Buscando entregas anteriores...
      </div>
    );
  }

  if (estado.status === 'error') {
    return (
      <Alert tone="neutral">No se pudo consultar la última entrega de esta cédula.</Alert>
    );
  }

  if (estado.status === 'none') {
    return (
      <Alert tone="success">Esta cédula no ha recibido este producto antes.</Alert>
    );
  }

  const { data, total } = estado;
  const fecha = toDateValue(data.fecha);
  const detalle = [
    data.cantidadEntregada != null ? `${data.cantidadEntregada} unid.` : null,
    [data.genero, data.talla].filter(Boolean).join(' ') || null,
  ].filter(Boolean).join(' · ');

  return (
    <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-600/20 animate-fade-in">
      <div className="flex items-start gap-3">
        <CalendarClock size={18} className="mt-0.5 shrink-0 text-amber-600" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            Última entrega: {fecha ? formatFechaEntrega(fecha) : 'fecha no disponible'}
          </p>
          <p className="mt-0.5 text-amber-800/90">
            {fecha && <span className="font-medium">{tiempoTranscurrido(fecha)}</span>}
            {detalle && <>{fecha ? ' · ' : ''}{detalle}</>}
            {total > 1 && <> · {total} entregas en total</>}
          </p>
          {data.entregadoA && (
            <p className="mt-1 truncate text-amber-800/90">
              Recibió: <span className="font-medium capitalize">{data.entregadoA}</span>
              {!nombreActual.trim() && (
                <button
                  type="button"
                  onClick={() => onUsarNombre(data.entregadoA)}
                  className="ml-2 font-semibold text-amber-700 underline underline-offset-2 hover:text-amber-900"
                >
                  Usar este nombre
                </button>
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function toDateValue(fecha) {
  if (!fecha) return null;
  if (typeof fecha.toDate === 'function') return fecha.toDate();
  if (fecha.seconds) return new Date(fecha.seconds * 1000);
  const date = new Date(fecha);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatFechaEntrega(date) {
  return date.toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function tiempoTranscurrido(date) {
  const dias = Math.floor((Date.now() - date.getTime()) / 86400000);
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'ayer';
  if (dias < 30) return `hace ${dias} días`;
  if (dias < 365) {
    const meses = Math.max(1, Math.floor(dias / 30));
    return meses === 1 ? 'hace 1 mes' : `hace ${meses} meses`;
  }
  const anios = Math.floor(dias / 365);
  return anios === 1 ? 'hace 1 año' : `hace ${anios} años`;
}

function EvidenceInput({ file, onChange, icon: Icon, label, readyLabel, error, variant = 'default' }) {
  const ready = Boolean(file);
  const styles = ready
    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
    : error
    ? 'border-rose-300 bg-rose-50/60 text-rose-600'
    : variant === 'warning'
    ? 'border-amber-300 bg-amber-50 text-amber-700 hover:border-amber-400'
    : 'border-slate-300 bg-white text-slate-500 hover:border-brand-400 hover:bg-brand-50/40 hover:text-brand-700';

  return (
    <label className={`flex h-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-3 text-center transition ${styles}`}>
      <input
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={e => onChange(e.target.files[0])}
      />
      {ready ? <CheckCircle2 size={22} /> : <Icon size={22} />}
      <span className="text-xs font-semibold">{ready ? readyLabel : label}</span>
      <span className="w-full truncate text-[11px] opacity-75">{ready ? file.name : 'Toca para tomar foto'}</span>
    </label>
  );
}

const ProductRow = React.memo(function ProductRow({ producto, onOpen, onRestock }) {
  return (
    <div className="group flex items-center transition hover:bg-slate-50/80">
    <button
      type="button"
      onClick={() => onOpen(producto)}
      className="flex min-w-0 flex-1 items-center gap-4 py-4 pl-4 pr-2 text-left active:bg-slate-100"
    >
      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
        {producto.imagen ? (
          <img
            src={producto.imagen}
            className="h-full w-full object-cover"
            alt=""
            loading="lazy"
            decoding="async"
          />
        ) : (
          <Package size={22} className="text-slate-300" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="mb-1.5 truncate text-sm font-semibold text-slate-900">{producto.nombre}</h3>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={stockTone(producto.cantidad)} className="tabular">
            {producto.cantidad > 0 ? `${producto.cantidad} disponibles` : 'Agotado'}
          </Badge>
          {producto.requiresSizeSelection && <Badge tone="brand">Con tallas</Badge>}
        </div>
      </div>
    </button>
    <div className="flex shrink-0 items-center gap-2 pr-4">
      {onRestock && (
        <button
          type="button"
          onClick={() => onRestock(producto)}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-600/15 transition hover:bg-emerald-600 hover:text-white"
          title="Sumar existencias"
          aria-label={`Sumar existencias a ${producto.nombre}`}
        >
          <Plus size={18} />
        </button>
      )}
      <button
        type="button"
        onClick={() => onOpen(producto)}
        tabIndex={-1}
        aria-hidden="true"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-400 transition group-hover:bg-brand-600 group-hover:text-white"
      >
        <ChevronRight size={18} />
      </button>
    </div>
    </div>
  );
});

// ─── DESCARGA DE REPORTES ─────────────────────────────────────────────────────

// Mismos reportes en Excel que el admin, pero solo de la sede del operador.
function DescargarReportesModal({ sede, productos, productosCargando, onClose }) {
  const [descargando, setDescargando] = useState('');
  const [errorDescarga, setErrorDescarga] = useState('');

  const descargar = async (tipo) => {
    setDescargando(tipo);
    setErrorDescarga('');
    try {
      let filas;
      if (tipo === 'productos') {
        filas = filasInventario(productos);
      } else {
        const snap = await getDocs(query(collection(db, 'historial'), where('sede', '==', sede)));
        filas = filasHistorial(snap.docs.map(d => d.data()));
      }

      if (filas.length === 0) {
        setErrorDescarga(tipo === 'productos'
          ? `No hay productos en ${getSedeLabel(sede)} para descargar.`
          : `${getSedeLabel(sede)} todavía no tiene entregas registradas.`);
        return;
      }

      await descargarExcel(filas, tipo, `${tipo}_${sede}_${new Date().toLocaleDateString()}.xlsx`);
      onClose();
    } catch (e) {
      console.error(e);
      setErrorDescarga('No se pudo descargar el reporte. Intenta de nuevo.');
    } finally {
      setDescargando('');
    }
  };

  const reportes = [
    { tipo: 'productos', icon: Package, titulo: 'Inventario actual', texto: 'Productos, tallas y cantidades en stock', deshabilitado: productosCargando },
    { tipo: 'historial', icon: Clock, titulo: 'Historial de entregas', texto: 'Todas las entregas y despachos registrados' },
  ];

  return (
    <Modal
      onClose={onClose}
      closeDisabled={Boolean(descargando)}
      icon={Download}
      tone="brand"
      title="Descargar reporte"
      subtitle={`Excel de ${getSedeLabel(sede)}`}
      size="sm"
    >
      {errorDescarga && (
        <Alert tone="danger" onClose={() => setErrorDescarga('')} className="mb-4">{errorDescarga}</Alert>
      )}
      <div className="space-y-2">
        {reportes.map(({ tipo, icon: Icon, titulo, texto, deshabilitado }) => (
          <button
            key={tipo}
            type="button"
            onClick={() => descargar(tipo)}
            disabled={Boolean(descargando) || deshabilitado}
            className="group flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-brand-300 hover:bg-brand-50/50 disabled:opacity-60"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
              {descargando === tipo ? <Loader2 className="animate-spin" size={18} /> : <Icon size={18} />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-900">{titulo}</p>
              <p className="text-xs text-slate-500">{texto}</p>
            </div>
            <ChevronRight size={18} className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-500" />
          </button>
        ))}
      </div>
    </Modal>
  );
}

// ─── DESPACHO DESDE LA BODEGA CENTRAL ─────────────────────────────────────────

const ERROR_SIN_STOCK = 'No hay suficiente stock para este despacho';
const ERROR_PRODUCTO_NO_EXISTE = 'El producto ya no existe';
const ERRORES_DESPACHO = [ERROR_SIN_STOCK, ERROR_PRODUCTO_NO_EXISTE];

function normalizarNombre(nombre = '') {
  return nombre.trim().toLocaleLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
}

// Busca en el CD destino un producto con el mismo nombre (sin importar
// mayúsculas ni tildes). Devuelve su id o null si el CD no lo tiene.
async function buscarProductoEnCd(nombre, cdDestino) {
  const snapshot = cdDestino === DEFAULT_SEDE
    // Los productos antiguos sin sede pertenecen a la sede por defecto
    ? await getDocs(collection(db, 'productos'))
    : await getDocs(query(collection(db, 'productos'), where('sede', '==', cdDestino)));
  const clave = normalizarNombre(nombre);
  const encontrado = snapshot.docs.find(documento => {
    const data = documento.data();
    return (data.sede || DEFAULT_SEDE) === cdDestino && normalizarNombre(data.nombre) === clave;
  });
  return encontrado?.id || null;
}

/**
 * Registra un despacho de la bodega central a un CD en una sola transacción:
 * descuenta del stock de origen, suma al mismo producto en el CD destino
 * (o lo crea allí si no existe), deja constancia en el historial de existencias
 * de ambos productos y guarda el registro en el historial de entregas.
 * Si el destino es la misma sede de origen, solo se descuenta.
 */
async function registrarDespachoACd({ producto, cantidad, genero, talla, usaTallas, sedeOrigen, cdDestino, registro }) {
  const email = auth.currentUser?.email || null;
  const fecha = registro.fecha;
  const origenRef = doc(db, 'productos', producto.id);
  const sumaADestino = cdDestino !== sedeOrigen;
  const destinoId = sumaADestino ? await buscarProductoEnCd(producto.nombre, cdDestino) : null;
  const destinoRef = sumaADestino
    ? (destinoId ? doc(db, 'productos', destinoId) : doc(collection(db, 'productos')))
    : null;
  const historialRef = doc(collection(db, 'historial'));
  const detalle = (signo) => [{
    genero: usaTallas ? genero : 'General',
    talla: usaTallas ? talla : '',
    cantidad: signo * cantidad,
  }];

  await runTransaction(db, async transaction => {
    const origenSnap = await transaction.get(origenRef);
    const destinoSnap = destinoRef && destinoId ? await transaction.get(destinoRef) : null;
    if (!origenSnap.exists()) throw new Error(ERROR_PRODUCTO_NO_EXISTE);

    // 1. Descontar del stock de origen
    const origen = origenSnap.data();
    const stockOrigen = Number.parseInt(origen.cantidad, 10) || 0;
    if (stockOrigen < cantidad) throw new Error(ERROR_SIN_STOCK);
    const origenUpdate = { cantidad: stockOrigen - cantidad, fechaActualizacion: fecha };
    if (usaTallas) {
      const tallasOrigen = cloneTallas(origen.tallas);
      const stockTalla = Number.parseInt(tallasOrigen[genero]?.[talla]?.cantidad, 10) || 0;
      if (stockTalla < cantidad) throw new Error(ERROR_SIN_STOCK);
      tallasOrigen[genero][talla] = { ...tallasOrigen[genero][talla], cantidad: stockTalla - cantidad };
      origenUpdate.tallas = tallasOrigen;
    }
    transaction.update(origenRef, origenUpdate);
    transaction.set(doc(collection(origenRef, 'historialExistencias')), {
      fecha,
      ajusteTotal: -cantidad,
      stockAnterior: stockOrigen,
      stockNuevo: stockOrigen - cantidad,
      realizadoPor: email,
      motivo: `Despacho a CD ${getSedeLabel(cdDestino)}`,
      detalles: detalle(-1),
    });

    // 2. Sumar al CD destino (o crear el producto allí)
    if (destinoRef) {
      let stockDestinoAnterior = 0;
      if (destinoSnap?.exists()) {
        const destino = destinoSnap.data();
        stockDestinoAnterior = Number.parseInt(destino.cantidad, 10) || 0;
        const destinoUpdate = { cantidad: stockDestinoAnterior + cantidad, fechaActualizacion: fecha };
        if (usaTallas) {
          const tallasDestino = cloneTallas(destino.tallas);
          if (!tallasDestino[genero]) tallasDestino[genero] = {};
          const stockTallaDestino = Number.parseInt(tallasDestino[genero][talla]?.cantidad, 10) || 0;
          tallasDestino[genero][talla] = { ...(tallasDestino[genero][talla] || {}), cantidad: stockTallaDestino + cantidad };
          destinoUpdate.tallas = tallasDestino;
        }
        transaction.update(destinoRef, destinoUpdate);
      } else {
        transaction.set(destinoRef, {
          nombre: origen.nombre,
          tallas: usaTallas ? { [genero]: { [talla]: { cantidad } } } : {},
          cantidad,
          imagen: origen.imagen || '',
          sede: cdDestino,
          fechaCreacion: fecha,
          creadoPor: email,
        });
      }
      transaction.set(doc(collection(destinoRef, 'historialExistencias')), {
        fecha,
        ajusteTotal: cantidad,
        stockAnterior: stockDestinoAnterior,
        stockNuevo: stockDestinoAnterior + cantidad,
        realizadoPor: email,
        motivo: `Recibido de bodega central (${getSedeLabel(sedeOrigen)})`,
        detalles: detalle(1),
      });
    }

    // 3. Registro en el historial de entregas
    transaction.set(historialRef, {
      ...registro,
      tipo: 'despacho_cd',
      cdDestino,
      productoDestinoId: destinoRef?.id || null,
    });
  });
}

function normalizeProducto(producto) {
  const nombre = producto?.nombre || 'Sin nombre';
  const tipo = producto?.tipo?.toLowerCase() || '';
  const searchName = nombre.toLowerCase();

  return {
    ...producto,
    nombre,
    cantidad: roundNumber(producto?.cantidad),
    tallas: producto?.tallas && typeof producto.tallas === 'object' ? producto.tallas : {},
    imagen: typeof producto?.imagen === 'string' ? producto.imagen : '',
    sede: producto?.sede || DEFAULT_SEDE,
    searchName,
    requiresSizeSelection: isSizeProductName(searchName, tipo)
  };
}

async function loadLegacyDefaultSedeProducts(currentProducts, setProductos) {
  try {
    const currentIds = new Set(currentProducts.map(producto => producto.id));
    const snapshot = await getDocs(collection(db, 'productos'));
    const legacyProducts = snapshot.docs
      .filter(document => !document.data().sede && !currentIds.has(document.id))
      .map(document => normalizeProducto({ id: document.id, ...document.data() }));

    if (legacyProducts.length === 0) return;

    setProductos(prev => {
      const merged = new Map(prev.map(producto => [producto.id, producto]));
      legacyProducts.forEach(producto => merged.set(producto.id, producto));
      return Array.from(merged.values());
    });
  } catch (e) {
    console.error(e);
  }
}

function isSizeProductName(nombreLower, tipoLower) {
  return (
    nombreLower.includes('camiseta') || nombreLower.includes('guante') ||
    nombreLower.includes('bota') || nombreLower.includes('pantalon') ||
    nombreLower.includes('gorras') || nombreLower.includes('chaleco') ||
    ['manga_larga', 'polo', 'operativa', 'guantes', 'botas', 'pantalones'].includes(tipoLower)
  );
}

async function resolveUserSede(user) {
  // Una sede asignada por correo en utils/sedes.js manda sobre la guardada en la cuenta
  const forcedSede = getForcedSedeByEmail(user?.email);
  if (forcedSede) return forcedSede;

  const authProfileSede = getSedeFromDisplayName(user?.displayName);
  const fallbackSede = getFallbackSedeByEmail(user?.email) || authProfileSede;

  try {
    const userDoc = await getDoc(doc(db, 'usuarios', user.uid));
    if (userDoc.exists()) {
      return userDoc.data()?.sede || authProfileSede || fallbackSede;
    }

    const byEmail = query(
      collection(db, 'usuarios'),
      where('email', '==', normalizeEmail(user.email))
    );
    const snap = await getDocs(byEmail);
    return snap.docs[0]?.data()?.sede || authProfileSede || fallbackSede;
  } catch (e) {
    console.error(e);
    return authProfileSede || fallbackSede;
  }
}

function roundNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number) : 0;
}
