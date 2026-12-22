'use client';

import { useId, useState } from 'react';

type Year = {
  label: string;
  courses: { name: string; kinds: string }[];
};

// Example courses for the home page illustration. The real list lives in the
// database and is only shown after login.
const YEARS: Year[] = [
  {
    label: '1.º ano',
    courses: [
      { name: 'Programação I', kinds: 'Resumos e exames resolvidos' },
      { name: 'Análise Matemática I', kinds: 'Fichas e testes' },
      { name: 'Álgebra Linear', kinds: 'Sebenta' },
      { name: 'Sistemas Digitais', kinds: 'Slides e exames' },
    ],
  },
  {
    label: '2.º ano',
    courses: [
      { name: 'Estruturas de Dados', kinds: 'Resumos e código' },
      { name: 'Bases de Dados', kinds: 'Exames resolvidos' },
      { name: 'Sistemas Operativos', kinds: 'Slides e fichas' },
      { name: 'Redes de Computadores', kinds: 'Apontamentos' },
    ],
  },
  {
    label: '3.º ano',
    courses: [
      { name: 'Engenharia de Software', kinds: 'Resumos' },
      { name: 'Computação Gráfica', kinds: 'Fichas práticas' },
      { name: 'Inteligência Artificial', kinds: 'Exames resolvidos' },
      { name: 'Compiladores', kinds: 'Slides' },
    ],
  },
];

export default function YearFolders() {
  const [active, setActive] = useState(0);
  const baseId = useId();
  const year = YEARS[active];

  return (
    <div className="relative mx-auto w-full max-w-md lg:max-w-none">
      <div
        role="tablist"
        aria-label="Exemplo de cadeiras por ano"
        className="relative z-10 flex gap-1.5 pl-3 sm:pl-5"
      >
        {YEARS.map((item, index) => {
          const selected = index === active;
          return (
            <button
              key={item.label}
              id={`${baseId}-tab-${index}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${baseId}-panel`}
              onClick={() => setActive(index)}
              className={`-mb-px min-h-11 rounded-t-xl border border-b-0 px-4 text-sm font-semibold transition-colors sm:px-5 ${
                selected
                  ? 'border-brand-200 bg-white text-brand-900 dark:border-white/10 dark:bg-night-800 dark:text-white'
                  : 'border-transparent bg-brand-100/70 text-brand-800 hover:bg-brand-100 dark:bg-white/5 dark:text-brand-200 dark:hover:bg-white/10'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${active}`}
        className="relative rounded-2xl rounded-tl-md border border-brand-200 bg-white p-2 shadow-card dark:border-white/10 dark:bg-night-800"
      >
        <ul
          key={active}
          className="animate-folder-in divide-y divide-brand-100 dark:divide-white/5"
        >
          {year.courses.map((course) => (
            <li
              key={course.name}
              className="flex items-center gap-3 px-3 py-3.5 sm:px-4"
            >
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300"
              >
                <svg
                  className="h-4.5 w-4.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
                  />
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-zinc-900 dark:text-white">
                  {course.name}
                </span>
                <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">
                  {course.kinds}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-3 px-1 text-xs text-zinc-500 dark:text-zinc-400">
        Exemplo. Depois de entrares vês as cadeiras e os ficheiros reais.
      </p>
    </div>
  );
}
