import Image from 'next/image';
import Link from 'next/link';
import YearFolders from '@/components/YearFolders';
import { getCurrentUser } from '@/lib/auth/session';

const steps = [
  {
    title: 'Entra com o email da UAlg',
    description:
      'Escreves o teu endereço aXXXXX@ualg.pt e recebes um código de 6 dígitos. Não há palavra-passe para decorar.',
  },
  {
    title: 'Procura ou partilha',
    description:
      'Escolhe a cadeira, filtra por etiqueta e descarrega o que precisas. Se tens apontamentos bons, envia-os.',
  },
  {
    title: 'A equipa do NEEI revê',
    description:
      'Cada envio fica pendente até alguém do núcleo o aprovar. Só depois aparece para os outros estudantes.',
  },
];

const kinds = [
  'Resumos e sebentas',
  'Exames e testes resolvidos',
  'Slides das aulas',
  'Fichas de exercícios',
  'Código de trabalhos práticos',
];

export default async function Home() {
  const user = await getCurrentUser();
  const primaryHref = user ? '/courses' : '/login';
  const primaryLabel = user
    ? 'Ver unidades curriculares'
    : 'Entrar com o email da UAlg';

  return (
    <>
      <section className="relative overflow-hidden border-b border-brand-100 bg-brand-50/60 dark:border-white/5 dark:bg-night-900">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgb(19_90_121/0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgb(19_90_121/0.06)_1px,transparent_1px)] [background-size:32px_32px] dark:bg-[linear-gradient(to_right,rgb(151_214_238/0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgb(151_214_238/0.04)_1px,transparent_1px)]"
        />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:py-24">
          <div className="min-w-0">
            <p className="text-sm font-medium text-brand-700 dark:text-brand-300">
              Engenharia Informática, Universidade do Algarve
            </p>
            <h1 className="mt-4 text-4xl font-extrabold leading-[1.05] tracking-tight text-brand-950 sm:text-5xl lg:text-6xl dark:text-white">
              Os apontamentos de quem já fez a cadeira.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-zinc-700 sm:text-lg dark:text-zinc-300">
              O NEEI-Box guarda resumos, exames resolvidos e slides partilhados
              por estudantes do curso. Está tudo arrumado por ano e semestre, e
              cada ficheiro foi visto pelo núcleo antes de ser publicado.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href={primaryHref}
                className="inline-flex min-h-12 items-center justify-center rounded-full bg-brand-900 px-7 text-sm font-semibold text-white shadow-lg shadow-brand-900/20 transition-colors hover:bg-brand-800 dark:bg-brand-500 dark:text-night-950 dark:hover:bg-brand-400"
              >
                {primaryLabel}
              </Link>
              <a
                href="#como-funciona"
                className="inline-flex min-h-12 items-center justify-center rounded-full px-5 text-sm font-semibold text-brand-900 underline-offset-4 hover:underline dark:text-brand-200"
              >
                Como funciona
              </a>
            </div>
          </div>

          <YearFolders />
        </div>
      </section>

      <section
        id="como-funciona"
        className="scroll-mt-20 bg-white py-16 sm:py-24 dark:bg-night-950"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="max-w-2xl text-3xl font-bold tracking-tight text-brand-950 sm:text-4xl dark:text-white">
            Como funciona
          </h2>
          <p className="mt-3 max-w-2xl text-base text-zinc-600 dark:text-zinc-400">
            Três passos entre o email institucional e o ficheiro de que
            precisas.
          </p>

          <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
            {steps.map((step, index) => (
              <li key={step.title} className="relative md:pt-10">
                <span
                  aria-hidden="true"
                  className="hidden h-px w-full bg-brand-200 md:absolute md:left-0 md:top-4 md:block dark:bg-white/10"
                />
                <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-brand-900 font-display text-sm font-bold text-white md:absolute md:left-0 md:top-0 dark:bg-brand-500 dark:text-night-950">
                  {index + 1}
                </span>
                <h3 className="mt-4 text-lg font-semibold text-zinc-900 md:mt-0 dark:text-white">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {step.description}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-t border-zinc-200/70 bg-zinc-50 py-16 sm:py-24 dark:border-white/5 dark:bg-night-900">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:items-start">
          <div>
            <h2 className="text-3xl font-bold tracking-tight text-brand-950 sm:text-4xl dark:text-white">
              O que podes encontrar
            </h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
              Qualquer material que te ajudou a passar pode ajudar o próximo.
              Aceitamos PDF, documentos do Office, ZIP e imagens. Executáveis e
              instaladores são recusados no envio.
            </p>
          </div>
          <ul className="grid gap-px overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-200 sm:grid-cols-2 dark:border-white/10 dark:bg-white/10">
            {kinds.map((kind) => (
              <li
                key={kind}
                className="flex min-h-16 items-center gap-3 bg-white px-5 py-4 text-sm font-medium text-zinc-800 dark:bg-night-950 dark:text-zinc-200"
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full bg-brand-500"
                />
                {kind}
              </li>
            ))}
            <li className="flex min-h-16 items-center bg-brand-900 px-5 py-4 text-sm font-semibold text-white dark:bg-brand-500 dark:text-night-950">
              <Link
                href={primaryHref}
                className="underline-offset-4 hover:underline"
              >
                {user ? 'Partilhar um ficheiro' : 'Entrar para começar'}
              </Link>
            </li>
          </ul>
        </div>
      </section>

      <section className="bg-white py-16 sm:py-20 dark:bg-night-950">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:flex-row sm:items-center sm:gap-8 sm:px-6">
          <Image
            src="/neei-logo.png"
            alt="Logótipo do NEEI"
            width={72}
            height={72}
            className="h-16 w-16 shrink-0 rounded-2xl ring-1 ring-zinc-900/10 sm:h-18 sm:w-18 dark:ring-white/10"
          />
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-brand-950 sm:text-2xl dark:text-white">
              Feito pelo Núcleo de Estudantes de Engenharia Informática
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              O NEEI-Box é gratuito, não tem publicidade e é mantido por
              estudantes. Para eventos, workshops e outras iniciativas do
              núcleo, visita{' '}
              <a
                href="https://neei.online"
                className="font-semibold text-brand-700 underline underline-offset-4 hover:text-brand-900 dark:text-brand-300 dark:hover:text-brand-200"
              >
                neei.online
              </a>
              .
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
