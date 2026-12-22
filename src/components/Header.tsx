'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import ThemeToggle from '@/components/ThemeToggle';

interface HeaderProps {
  user: { email: string } | null;
  isAdmin: boolean;
}

export default function Header({ user, isAdmin }: HeaderProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  const [loggingOut, setLoggingOut] = useState(false);

  // Close the mobile menu after navigating to another page.
  if (menuOpen && openedAt !== pathname) {
    setMenuOpen(false);
  }

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const navItems = [
    { href: '/', label: 'Início' },
    ...(user ? [{ href: '/courses', label: 'Unidades curriculares' }] : []),
    ...(isAdmin ? [{ href: '/admin', label: 'Administração' }] : []),
  ];

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      // A full page load clears every bit of session state in the layout.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign('/login');
    }
  };

  const toggleMenu = () => {
    setOpenedAt(pathname);
    setMenuOpen((open) => !open);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200/70 bg-white/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl dark:border-white/5 dark:bg-night-950/85">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-6 lg:gap-8">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 rounded-lg"
            aria-label="NEEI-Box, página inicial"
          >
            <Image
              src="/neei-logo-transp.png"
              alt=""
              width={140}
              height={90}
              preload
              className="h-8 w-auto object-contain sm:h-9"
            />
            <span className="font-display text-base font-bold tracking-tight text-brand-950 dark:text-white">
              Box
            </span>
          </Link>

          <nav
            className="hidden items-center gap-1 md:flex"
            aria-label="Navegação principal"
          >
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? 'page' : undefined}
                className={`rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                  isActive(item.href)
                    ? 'bg-brand-50 text-brand-900 dark:bg-brand-950 dark:text-brand-200'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <a
            href="https://neei.online"
            className="hidden h-10 items-center rounded-full px-3 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 sm:inline-flex dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-white"
          >
            Site do NEEI
          </a>

          <ThemeToggle />

          {user ? (
            <>
              <span
                className="hidden max-w-48 truncate text-xs text-zinc-500 lg:block dark:text-zinc-400"
                title={user.email}
              >
                {user.email}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="hidden h-10 items-center rounded-full border border-zinc-200 px-4 text-sm font-medium text-zinc-700 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-60 md:inline-flex dark:border-white/10 dark:text-zinc-300 dark:hover:border-red-900/50 dark:hover:bg-red-950/30 dark:hover:text-red-300"
              >
                {loggingOut ? 'A sair…' : 'Sair'}
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="inline-flex h-10 items-center rounded-full bg-brand-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-800 dark:bg-brand-500 dark:text-night-950 dark:hover:bg-brand-400"
            >
              Entrar
            </Link>
          )}

          <button
            type="button"
            onClick={toggleMenu}
            aria-expanded={menuOpen}
            aria-controls="menu-movel"
            aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-zinc-700 transition-colors hover:bg-zinc-100 md:hidden dark:text-zinc-300 dark:hover:bg-white/5"
          >
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              {menuOpen ? (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              ) : (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                />
              )}
            </svg>
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          id="menu-movel"
          aria-label="Navegação móvel"
          className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-zinc-200/70 bg-white px-4 pb-5 pt-3 md:hidden dark:border-white/5 dark:bg-night-950"
        >
          <ul className="flex flex-col gap-1">
            {navItems.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  aria-current={isActive(item.href) ? 'page' : undefined}
                  className={`flex min-h-12 items-center rounded-xl px-4 text-base font-medium ${
                    isActive(item.href)
                      ? 'bg-brand-50 text-brand-900 dark:bg-brand-950 dark:text-brand-200'
                      : 'text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/5'
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <a
                href="https://neei.online"
                className="flex min-h-12 items-center rounded-xl px-4 text-base font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/5"
              >
                Site do NEEI
              </a>
            </li>
          </ul>

          {user && (
            <div className="mt-4 border-t border-zinc-200/70 pt-4 dark:border-white/5">
              <p className="truncate px-4 text-sm text-zinc-500 dark:text-zinc-400">
                Sessão iniciada como {user.email}
              </p>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl border border-zinc-200 text-base font-medium text-zinc-800 hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-60 dark:border-white/10 dark:text-zinc-200 dark:hover:bg-red-950/30 dark:hover:text-red-300"
              >
                {loggingOut ? 'A sair…' : 'Terminar sessão'}
              </button>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}
