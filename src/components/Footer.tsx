import Image from 'next/image';
import Link from 'next/link';

interface FooterProps {
  user: { email: string } | null;
}

const linkClass =
  'inline-flex min-h-11 items-center text-sm text-zinc-600 transition-colors hover:text-brand-800 dark:text-zinc-400 dark:hover:text-brand-200';

export default function Footer({ user }: FooterProps) {
  const appLinks = [
    { href: '/', label: 'Início' },
    ...(user
      ? [{ href: '/courses', label: 'Unidades curriculares' }]
      : [{ href: '/login', label: 'Entrar' }]),
  ];

  return (
    <footer className="border-t border-zinc-200/70 bg-zinc-50 pb-[env(safe-area-inset-bottom)] dark:border-white/5 dark:bg-night-900">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-10 px-4 py-12 sm:px-6 lg:grid-cols-[2fr_1fr_1fr]">
        <div className="col-span-2 max-w-sm lg:col-span-1">
          <Link
            href="/"
            className="inline-flex items-center gap-3 rounded-lg"
            aria-label="NEEI-Box, página inicial"
          >
            <Image
              src="/neei-logo.png"
              alt=""
              width={40}
              height={40}
              className="h-10 w-10 rounded-xl ring-1 ring-zinc-900/10 dark:ring-white/10"
            />
            <span className="font-display text-lg font-bold text-brand-950 dark:text-white">
              NEEI-Box
            </span>
          </Link>
          <p className="mt-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Materiais de estudo partilhados pelos estudantes de Engenharia
            Informática da Universidade do Algarve.
          </p>
        </div>

        <nav aria-label="Navegação do rodapé">
          <h2 className="font-display text-sm font-semibold text-zinc-900 dark:text-white">
            Plataforma
          </h2>
          <ul className="mt-2">
            {appLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={linkClass}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className="font-display text-sm font-semibold text-zinc-900 dark:text-white">
            NEEI
          </h2>
          <ul className="mt-2">
            <li>
              <a href="https://neei.online" className={linkClass}>
                Site do núcleo
              </a>
            </li>
            <li>
              <a href="https://www.ualg.pt" className={linkClass}>
                Universidade do Algarve
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-zinc-200/70 dark:border-white/5">
        <p className="mx-auto max-w-6xl px-4 py-5 text-xs leading-relaxed text-zinc-500 sm:px-6 dark:text-zinc-500">
          © {new Date().getFullYear()} Núcleo de Estudantes de Engenharia
          Informática da AAUAlg.
        </p>
      </div>
    </footer>
  );
}
