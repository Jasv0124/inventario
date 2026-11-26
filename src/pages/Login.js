import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../firebase';
import { Eye, EyeOff, Mail, Lock, ArrowRight, PackageCheck, History, ShieldCheck } from 'lucide-react';
import logoRG from './rg.png';
import { Alert, Field, Spinner } from '../components/ui';

const FEATURES = [
  { icon: PackageCheck, title: 'Inventario por sede', text: 'Stock por talla y género siempre actualizado.' },
  { icon: History, title: 'Historial completo', text: 'Cada entrega queda registrada con evidencia.' },
  { icon: ShieldCheck, title: 'Control de dotación', text: 'Evita entregas repetidas antes de tiempo.' },
];

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await signInWithEmailAndPassword(auth, email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(
        err.code === 'auth/wrong-password'
          ? 'Contraseña incorrecta'
          : err.code === 'auth/user-not-found'
          ? 'Usuario no encontrado'
          : 'Error al iniciar sesión. Verifica tus credenciales.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-2">
      {/* ── Panel de marca ── */}
      <aside className="relative hidden overflow-hidden bg-slate-950 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand-600/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 right-0 h-[28rem] w-[28rem] rounded-full bg-violet-600/20 blur-3xl" />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '28px 28px' }}
        />

        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl bg-white">
            <img src={logoRG} alt="RG" className="h-full w-full scale-125 object-cover" />
          </div>
          <span className="text-lg font-bold tracking-tight text-white">RG<span className="text-brand-300">Track</span></span>
        </div>

        <div className="relative max-w-md">
          <span className="inline-flex items-center rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-brand-200">
            Inventario RG
          </span>
          <h1 className="mt-5 text-4xl font-bold leading-[1.1] tracking-tight text-white xl:text-5xl">
            Control de entregas rápido y ordenado.
          </h1>
          <p className="mt-4 text-base leading-7 text-slate-400">
            Consulta productos, registra entregas y mantén el historial claro desde cualquier dispositivo.
          </p>

          <ul className="mt-10 space-y-5">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-brand-300">
                  <Icon size={18} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{title}</p>
                  <p className="text-sm text-slate-400">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-slate-500">© {new Date().getFullYear()} RGTrack</p>
      </aside>

      {/* ── Formulario ── */}
      <main className="flex items-center justify-center bg-slate-50 px-5 py-10 sm:px-8 lg:bg-white">
        <div className="w-full max-w-sm animate-fade-in-up">
          <div className="mb-8">
            <div className="mb-6 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card lg:hidden">
              <img src={logoRG} alt="RG Logo" className="h-full w-full scale-125 object-cover" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Bienvenido de nuevo</h2>
            <p className="mt-1.5 text-sm text-slate-500">Ingresa con tus credenciales para continuar.</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <Field label="Correo" htmlFor="email">
              <div className="relative">
                <Mail size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="usuario@ejemplo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-field py-3 pl-10"
                  required
                />
              </div>
            </Field>

            <Field label="Contraseña" htmlFor="password">
              <div className="relative">
                <Lock size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Ingresa tu contraseña"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field py-3 pl-10 pr-11"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </Field>

            {error && <Alert tone="danger">{error}</Alert>}

            <button type="submit" disabled={loading} className="btn-primary btn-lg w-full">
              {loading ? <Spinner size={18} /> : null}
              {loading ? 'Ingresando...' : 'Iniciar sesión'}
              {!loading && <ArrowRight size={18} />}
            </button>
          </form>

          <button
            type="button"
            className="mt-6 w-full text-center text-sm font-medium text-slate-500 transition hover:text-brand-700"
            onClick={() => alert('Contacta al administrador para restablecer tu contraseña.')}
          >
            ¿Olvidaste tu contraseña?
          </button>
        </div>
      </main>
    </div>
  );
}

export default Login;
