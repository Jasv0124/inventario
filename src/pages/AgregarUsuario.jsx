import React, { useState } from 'react';
import { initializeApp, deleteApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, signOut, updateProfile } from 'firebase/auth';
import { doc, getFirestore, setDoc } from 'firebase/firestore';
import { firebaseConfig } from '../firebase';
import { DEFAULT_SEDE, UBICACIONES, buildUserDisplayName, getSedeLabel, normalizeEmail } from '../utils/sedes';
import { Eye, EyeOff, Lock, Mail, MapPin, ShieldCheck, User, UserPlus, Info } from 'lucide-react';
import { AdminLayout, Alert, Card, CardHeader, Field, IconInput, Spinner } from '../components/ui';

function AgregarUsuario() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [nombre, setNombre] = useState('');
  const [sede, setSede] = useState(DEFAULT_SEDE);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    let secondaryApp = null;

    try {
      secondaryApp = initializeApp(firebaseConfig, `user-creation-${Date.now()}`);
      const secondaryAuth = getAuth(secondaryApp);
      const secondaryDb = getFirestore(secondaryApp);
      const credentials = await createUserWithEmailAndPassword(
        secondaryAuth,
        normalizeEmail(email),
        password
      );

      await updateProfile(credentials.user, { displayName: buildUserDisplayName(nombre, sede) });
      const userData = {
        email: normalizeEmail(email),
        nombre: nombre.trim(),
        rol: 'operador',
        sede,
        createdAt: new Date(),
      };

      let firestoreSaved = true;
      try {
        await setDoc(doc(secondaryDb, 'usuarios', credentials.user.uid), userData);
      } catch (firestoreError) {
        firestoreSaved = false;
        console.warn('Usuario creado en Auth, pero Firestore rechazo el perfil:', firestoreError);
      }

      await signOut(secondaryAuth);

      setSuccessMsg(
        firestoreSaved
          ? `Usuario creado correctamente para la sede ${getSedeLabel(sede)}.`
          : `Usuario creado. Firestore bloqueo el perfil, pero la sede ${getSedeLabel(sede)} quedo guardada en la cuenta.`
      );
      setEmail('');
      setPassword('');
      setNombre('');
      setSede(DEFAULT_SEDE);
    } catch (error) {
      console.error('Error al crear usuario:', error);
      setErrorMsg(getFirebaseErrorMessage(error));
    } finally {
      if (secondaryApp) {
        await deleteApp(secondaryApp).catch(() => {});
      }
      setLoading(false);
    }
  };

  return (
    <AdminLayout
      title="Nuevo usuario"
      description="Crea una cuenta de operador para el equipo de inventario."
      maxWidth="max-w-5xl"
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader icon={UserPlus} tone="brand" title="Datos de la cuenta" subtitle="Todos los campos son obligatorios" />

          <form onSubmit={handleSubmit} className="space-y-5 p-5">
            {errorMsg && <Alert tone="danger" onClose={() => setErrorMsg('')}>{errorMsg}</Alert>}
            {successMsg && <Alert tone="success" onClose={() => setSuccessMsg('')}>{successMsg}</Alert>}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nombre completo" htmlFor="nuevo-nombre">
                <IconInput
                  id="nuevo-nombre"
                  icon={User}
                  type="text"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  required
                  placeholder="Ej: Juan Pérez"
                />
              </Field>

              <Field label="Correo electrónico" htmlFor="nuevo-email">
                <IconInput
                  id="nuevo-email"
                  icon={Mail}
                  type="email"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="usuario@ejemplo.com"
                />
              </Field>

              <Field label="Contraseña" htmlFor="nuevo-password" hint="Mínimo 6 caracteres">
                <div className="relative">
                  <Lock size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="nuevo-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    className="input-field pl-10 pr-11"
                    placeholder="••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(visible => !visible)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </Field>

              <Field label="Sede" htmlFor="nuevo-sede" hint="Define qué inventario verá el operador">
                <select
                  id="nuevo-sede"
                  value={sede}
                  onChange={(e) => setSede(e.target.value)}
                  required
                  className="select-field"
                >
                  {UBICACIONES.map(item => (
                    <option key={item.value} value={item.value}>{item.label}</option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
              <button type="submit" disabled={loading} className="btn-primary">
                {loading ? <Spinner size={16} /> : <UserPlus size={16} />}
                {loading ? 'Creando...' : 'Crear usuario'}
              </button>
            </div>
          </form>
        </Card>

        <aside className="space-y-4">
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Info size={16} className="text-brand-600" /> Cómo funciona
            </div>
            <ul className="space-y-3 text-sm text-slate-600">
              <li className="flex gap-3">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-600" />
                El usuario se crea con rol <span className="font-medium text-slate-900">operador</span>.
              </li>
              <li className="flex gap-3">
                <MapPin size={16} className="mt-0.5 shrink-0 text-sky-600" />
                Solo verá y entregará productos de la sede asignada.
              </li>
              <li className="flex gap-3">
                <Lock size={16} className="mt-0.5 shrink-0 text-amber-600" />
                Comparte la contraseña de forma segura; podrá ingresar de inmediato.
              </li>
            </ul>
          </Card>
        </aside>
      </div>
    </AdminLayout>
  );
}

function getFirebaseErrorMessage(error) {
  if (error?.code === 'auth/email-already-in-use') return 'Ese correo ya existe.';
  if (error?.code === 'auth/invalid-email') return 'El correo no es valido.';
  if (error?.code === 'auth/weak-password') return 'La contrasena debe tener minimo 6 caracteres.';
  if (error?.code === 'permission-denied') return 'No tienes permiso para guardar el usuario en Firestore.';
  return 'No se pudo crear el usuario. Revisa los datos e intenta de nuevo.';
}

export default AgregarUsuario;
