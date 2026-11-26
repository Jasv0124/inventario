import React, { useEffect, useRef } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  History,
  Info,
  LayoutDashboard,
  Loader2,
  LogOut,
  Package,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import logoRG from '../pages/rg.png';

export const cx = (...classes) => classes.filter(Boolean).join(' ');

// ─── TONOS ────────────────────────────────────────────────────────────────────

const TONES = {
  brand: {
    soft: 'bg-brand-50 text-brand-700 ring-brand-600/15',
    tile: 'bg-brand-50 text-brand-600 ring-brand-600/10',
  },
  success: {
    soft: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
    tile: 'bg-emerald-50 text-emerald-600 ring-emerald-600/10',
  },
  warning: {
    soft: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    tile: 'bg-amber-50 text-amber-600 ring-amber-600/10',
  },
  danger: {
    soft: 'bg-rose-50 text-rose-700 ring-rose-600/15',
    tile: 'bg-rose-50 text-rose-600 ring-rose-600/10',
  },
  info: {
    soft: 'bg-sky-50 text-sky-700 ring-sky-600/15',
    tile: 'bg-sky-50 text-sky-600 ring-sky-600/10',
  },
  neutral: {
    soft: 'bg-slate-100 text-slate-600 ring-slate-500/10',
    tile: 'bg-slate-100 text-slate-500 ring-slate-500/10',
  },
};

const tone = (name = 'neutral') => TONES[name] || TONES.neutral;

// ─── MARCA ────────────────────────────────────────────────────────────────────

export function Logo({ compact = false, inverted = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <img src={logoRG} alt="RG" className="h-full w-full scale-125 object-cover" />
      </div>
      {!compact && (
        <div className="leading-tight">
          <p className={cx('text-[15px] font-bold tracking-tight', inverted ? 'text-white' : 'text-slate-900')}>
            RG<span className={inverted ? 'text-brand-300' : 'text-brand-600'}>Track</span>
          </p>
          <p className={cx('text-xs', inverted ? 'text-slate-400' : 'text-slate-500')}>Inventario y entregas</p>
        </div>
      )}
    </div>
  );
}

export function Avatar({ name = '', size = 'md', className = '' }) {
  const initials = getInitials(name);
  const sizes = { sm: 'h-7 w-7 text-[11px]', md: 'h-9 w-9 text-xs', lg: 'h-11 w-11 text-sm' };
  return (
    <div
      className={cx(
        'flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-violet-500 font-semibold text-white ring-2 ring-white',
        sizes[size],
        className
      )}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}

function getInitials(value) {
  const clean = String(value || '').split('@')[0].replace(/[._-]+/g, ' ').trim();
  if (!clean) return 'U';
  const parts = clean.split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : clean.slice(0, 2)).toUpperCase();
}

// ─── LAYOUT ───────────────────────────────────────────────────────────────────

const ADMIN_NAV = [
  { to: '/dashboard', label: 'Panel', icon: LayoutDashboard },
  { to: '/productos-admin', label: 'Productos', icon: Package },
  { to: '/historial', label: 'Historial', icon: History },
  { to: '/agregar-usuario', label: 'Usuarios', icon: UserPlus },
];

export function AdminLayout({ title, description, actions, children, maxWidth = 'max-w-6xl' }) {
  const navigate = useNavigate();
  const email = auth.currentUser?.email || '';

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate('/login');
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-28 md:pb-12">
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/85 backdrop-blur-lg">
        <div className={cx('mx-auto flex h-16 items-center gap-4 px-4 sm:px-6', maxWidth)}>
          <Logo />

          <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label="Navegación principal">
            {ADMIN_NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end
                className={({ isActive }) => cx(
                  'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium no-underline transition',
                  isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                )}
              >
                <Icon size={16} />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            {email && (
              <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3 lg:flex">
                <Avatar name={email} size="sm" />
                <span className="max-w-[180px] truncate text-sm text-slate-600">{email}</span>
              </div>
            )}
            <button onClick={handleLogout} className="btn-ghost px-3" title="Cerrar sesión">
              <LogOut size={16} />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </header>

      <main className={cx('mx-auto px-4 py-6 sm:px-6 sm:py-8', maxWidth)}>
        {(title || actions) && <PageHeader title={title} description={description} actions={actions} />}
        <div className="animate-fade-in-up">{children}</div>
      </main>

      <TabBar items={ADMIN_NAV} className="md:hidden" />
    </div>
  );
}

export function TabBar({ items, className = '' }) {
  return (
    <nav
      className={cx(
        'fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 px-2 pt-2 shadow-nav backdrop-blur-lg pb-safe',
        className
      )}
      aria-label="Navegación"
    >
      <div className="mx-auto flex max-w-md items-stretch justify-around">
        {items.map(item => {
          const Icon = item.icon;
          const content = active => (
            <>
              <span className={cx('flex h-8 w-14 items-center justify-center rounded-full transition', active ? 'bg-brand-100 text-brand-700' : 'text-slate-500')}>
                <Icon size={19} />
              </span>
              <span className={cx('text-[11px] font-medium', active ? 'text-brand-700' : 'text-slate-500')}>{item.label}</span>
            </>
          );
          const base = 'flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1 no-underline';

          if (item.to) {
            return (
              <NavLink key={item.label} to={item.to} end className={base}>
                {({ isActive }) => content(isActive)}
              </NavLink>
            );
          }

          return (
            <button key={item.label} type="button" onClick={item.onClick} className={base}>
              {content(item.active)}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {title && <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[28px]">{title}</h1>}
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

// ─── BLOQUES ──────────────────────────────────────────────────────────────────

export function Card({ className = '', children, ...props }) {
  return (
    <div className={cx('card', className)} {...props}>
      {children}
    </div>
  );
}

export function IconTile({ icon: Icon, tone: toneName = 'brand', size = 'md' }) {
  const sizes = { sm: 'h-9 w-9 rounded-lg', md: 'h-10 w-10 rounded-xl', lg: 'h-12 w-12 rounded-2xl' };
  const iconSizes = { sm: 16, md: 18, lg: 22 };
  return (
    <div className={cx('flex shrink-0 items-center justify-center ring-1 ring-inset', sizes[size], tone(toneName).tile)}>
      <Icon size={iconSizes[size]} />
    </div>
  );
}

export function CardHeader({ icon, tone: toneName, title, subtitle, actions, className = '' }) {
  return (
    <div className={cx('flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4', className)}>
      <div className="flex min-w-0 items-center gap-3">
        {icon && <IconTile icon={icon} tone={toneName} />}
        <div className="min-w-0">
          <h2 className="truncate text-[15px] font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="truncate text-xs text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, icon, tone: toneName = 'brand', hint }) {
  return (
    <Card className="flex items-center gap-4 p-4 sm:p-5">
      <IconTile icon={icon} tone={toneName} size="lg" />
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="tabular text-2xl font-bold tracking-tight text-slate-900">{value}</p>
        {hint && <p className="truncate text-xs text-slate-400">{hint}</p>}
      </div>
    </Card>
  );
}

export function Badge({ children, tone: toneName = 'neutral', className = '' }) {
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset', tone(toneName).soft, className)}>
      {children}
    </span>
  );
}

export function stockTone(cantidad) {
  const value = Number(cantidad) || 0;
  if (value <= 0) return 'danger';
  if (value <= 5) return 'warning';
  return 'success';
}

const ALERT_ICONS = { danger: AlertCircle, warning: AlertTriangle, success: CheckCircle2, info: Info, brand: Info, neutral: Info };

export function Alert({ tone: toneName = 'danger', title, children, onClose, className = '' }) {
  const Icon = ALERT_ICONS[toneName] || Info;
  return (
    <div role="alert" className={cx('flex items-start gap-3 rounded-xl px-4 py-3 text-sm ring-1 ring-inset animate-fade-in', tone(toneName).soft, className)}>
      <Icon size={18} className="mt-px shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-0.5 opacity-90' : 'font-medium'}>{children}</div>}
      </div>
      {onClose && (
        <button type="button" onClick={onClose} className="-m-1 rounded-lg p-1 opacity-70 transition hover:bg-white/60 hover:opacity-100" aria-label="Cerrar">
          <X size={16} />
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon = Package, title, description, action, className = '' }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <Icon size={26} />
      </div>
      <p className="text-sm font-semibold text-slate-800">{title}</p>
      {description && <p className="mt-1 max-w-xs text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Spinner({ size = 18, className = '' }) {
  return <Loader2 size={size} className={cx('animate-spin', className)} />;
}

export function FullPageLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-slate-50">
      <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
        <img src={logoRG} alt="RG" className="h-full w-full scale-125 object-cover" />
      </div>
      <Spinner size={22} className="text-brand-600" />
    </div>
  );
}

// ─── FORMULARIOS ──────────────────────────────────────────────────────────────

export function Field({ label, htmlFor, error, hint, children, className = '' }) {
  return (
    <div className={className}>
      {label && <label htmlFor={htmlFor} className="field-label">{label}</label>}
      {children}
      {error ? (
        <p className="field-error"><AlertCircle size={12} /> {error}</p>
      ) : hint ? (
        <p className="field-hint">{hint}</p>
      ) : null}
    </div>
  );
}

export function IconInput({ icon: Icon, className = '', error, ...props }) {
  return (
    <div className="relative">
      {Icon && <Icon size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />}
      <input {...props} className={cx('input-field', Icon && 'pl-10', error && 'input-error', className)} />
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Buscar...', className = '' }) {
  return (
    <div className={cx('relative', className)}>
      <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className="input-field pl-10 pr-9"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange({ target: { value: '' } })}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          aria-label="Limpiar búsqueda"
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}

export function SegmentedControl({ options, value, onChange, className = '' }) {
  return (
    <div className={cx('inline-flex w-full rounded-xl bg-slate-100 p-1 ring-1 ring-inset ring-slate-200/70', className)} role="tablist">
      {options.map(option => {
        const Icon = option.icon;
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={cx(
              'flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition',
              active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            )}
          >
            {Icon && <Icon size={16} />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

// ─── MODAL ────────────────────────────────────────────────────────────────────

const MODAL_SIZES = { sm: 'sm:max-w-sm', md: 'sm:max-w-md', lg: 'sm:max-w-lg', xl: 'sm:max-w-2xl' };

export function Modal({ onClose, title, subtitle, icon, tone: toneName = 'brand', children, footer, size = 'md', closeDisabled = false, bodyClassName = '' }) {
  useEffect(() => {
    const onKey = event => {
      if (event.key === 'Escape' && !closeDisabled) onClose?.();
    };
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, closeDisabled]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm animate-fade-in" onClick={() => !closeDisabled && onClose?.()} />
      <div className={cx('relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-soft animate-sheet-up sm:max-h-[88vh] sm:rounded-2xl sm:animate-scale-in', MODAL_SIZES[size])}>
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-slate-200 sm:hidden" />

        {(title || onClose) && (
          <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
            {icon && <IconTile icon={icon} tone={toneName} />}
            <div className="min-w-0 flex-1 pt-0.5">
              {title && <h2 className="text-base font-semibold text-slate-900">{title}</h2>}
              {subtitle && <p className="mt-0.5 truncate text-sm text-slate-500">{subtitle}</p>}
            </div>
            {onClose && (
              <button type="button" onClick={onClose} disabled={closeDisabled} className="icon-btn icon-btn-sm -mr-1" aria-label="Cerrar">
                <X size={18} />
              </button>
            )}
          </div>
        )}

        <div className={cx('scrollbar-thin flex-1 overflow-y-auto px-5 py-5 sm:px-6', bodyClassName)}>{children}</div>

        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-4 pb-safe sm:px-6 sm:pb-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── TOAST ────────────────────────────────────────────────────────────────────

export function Toast({ message, onClose, duration = 3500 }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!message) return undefined;
    const id = setTimeout(() => onCloseRef.current?.(), duration);
    return () => clearTimeout(id);
  }, [message, duration]);

  if (!message) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex justify-center px-4 sm:bottom-8">
      <div className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-soft animate-fade-in-up">
        <CheckCircle2 size={18} className="text-emerald-400" />
        {message}
        <button type="button" onClick={onClose} className="ml-1 rounded-md p-0.5 text-slate-400 hover:text-white" aria-label="Cerrar">
          <X size={15} />
        </button>
      </div>
    </div>
  );
}
