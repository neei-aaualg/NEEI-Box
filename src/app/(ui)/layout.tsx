import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Geist, Geist_Mono } from 'next/font/google';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { getCurrentUser } from '@/lib/auth/session';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const bricolage = Bricolage_Grotesque({
  variable: '--font-bricolage',
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

const themeInitScript = `(function () {
  try {
    var stored = localStorage.getItem('neei-box-theme');
    var dark =
      stored === 'dark' ||
      (!stored && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', dark ? '#040b11' : '#ffffff');
  } catch (e) {}
})();`;

export const metadata: Metadata = {
  title: {
    default: 'NEEI-Box: apontamentos e exames de Engenharia Informática',
    template: '%s | NEEI-Box',
  },
  description:
    'Resumos, exames resolvidos e slides partilhados pelos estudantes de Engenharia Informática da Universidade do Algarve, organizados por ano e semestre.',
  icons: {
    icon: [{ url: '/neei-logo.png' }, { url: '/favicon.ico' }],
    apple: [{ url: '/neei-logo.png' }],
    shortcut: '/neei-logo.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();
  const isAdmin = user?.role === 'ADMIN';

  return (
    <html
      lang="pt"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${bricolage.variable} h-full antialiased`}
    >
      <head>
        <meta name="theme-color" content="#ffffff" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-white font-sans text-zinc-900 dark:bg-night-950 dark:text-zinc-50">
        <a
          href="#conteudo"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-brand-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
        >
          Saltar para o conteúdo
        </a>
        <Header user={user ? { email: user.email } : null} isAdmin={isAdmin} />
        <main id="conteudo" className="flex-1">
          {children}
        </main>
        <Footer user={user ? { email: user.email } : null} />
      </body>
    </html>
  );
}
