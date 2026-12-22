'use client';

import { useState } from 'react';
import Image from 'next/image';

const UALG_EMAIL_REGEX = /^a\d{1,8}@ualg\.pt$/;

const points = [
  {
    title: 'Por ano e semestre',
    text: 'Cada cadeira tem a sua pasta, do 1.º ao 3.º ano.',
  },
  {
    title: 'Revisto pelo NEEI',
    text: 'Os ficheiros só aparecem depois de alguém do núcleo os aprovar.',
  },
  {
    title: 'Só para a UAlg',
    text: 'O acesso é feito com o email institucional. Não há palavra-passe.',
  },
];

const inputClass =
  'h-12 w-full rounded-xl border border-zinc-300 bg-white px-4 text-base text-zinc-900 outline-none transition-shadow placeholder:text-zinc-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 sm:text-sm dark:border-white/15 dark:bg-night-950 dark:text-white dark:focus:border-brand-400';

const primaryButtonClass =
  'flex h-12 w-full items-center justify-center rounded-xl bg-brand-900 text-sm font-semibold text-white transition-colors hover:bg-brand-800 disabled:opacity-60 dark:bg-brand-500 dark:text-night-950 dark:hover:bg-brand-400';

async function postJson(url: string, body: unknown) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(data.error || 'Algo correu mal. Tenta outra vez.');
  }
  return data;
}

export default function LoginForm() {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');

  const formattedEmail = email.trim().toLowerCase();

  const sendCode = async (event?: { preventDefault(): void }) => {
    event?.preventDefault();
    setErrorMsg('');
    setNotice('');

    if (!UALG_EMAIL_REGEX.test(formattedEmail)) {
      setErrorMsg('Usa o teu email da UAlg, por exemplo a12345@ualg.pt.');
      return;
    }

    setLoading(true);
    try {
      await postJson('/api/auth/login', { email: formattedEmail });
      setToken('');
      setStep('code');
      setNotice(`Enviámos um código para ${formattedEmail}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (event: { preventDefault(): void }) => {
    event.preventDefault();
    setErrorMsg('');

    if (!/^\d{6}$/.test(token)) {
      setErrorMsg('O código tem 6 dígitos. Confirma o que recebeste no email.');
      return;
    }

    setLoading(true);
    try {
      await postJson('/api/auth/verify', { email: formattedEmail, token });
      // A full page load makes the layout pick up the new session cookie.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign('/courses');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setLoading(false);
    }
  };

  const errorBox = errorMsg && (
    <p
      role="alert"
      className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
    >
      {errorMsg}
    </p>
  );

  return (
    <div className="bg-brand-50/60 dark:bg-night-900">
      <div className="mx-auto grid min-h-[calc(100dvh-4rem)] max-w-6xl items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:py-16">
        <div className="w-full max-w-md justify-self-center lg:justify-self-start">
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-card sm:p-10 dark:border-white/10 dark:bg-night-950">
            {step === 'email' ? (
              <>
                <h1 className="text-2xl font-bold tracking-tight text-brand-950 sm:text-3xl dark:text-white">
                  Entrar no NEEI-Box
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Escreve o teu email da UAlg. Enviamos-te um código de 6
                  dígitos para entrares. Se for a primeira vez, a conta é criada
                  nesse momento.
                </p>

                <form
                  onSubmit={sendCode}
                  className="mt-8 flex flex-col gap-4"
                  noValidate
                >
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="email"
                      className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
                    >
                      Email institucional
                    </label>
                    <input
                      id="email"
                      type="email"
                      inputMode="email"
                      required
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="a12345@ualg.pt"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  {errorBox}

                  <button
                    type="submit"
                    disabled={loading}
                    className={primaryButtonClass}
                  >
                    {loading ? 'A enviar…' : 'Enviar código'}
                  </button>
                </form>
              </>
            ) : (
              <>
                <h1 className="text-2xl font-bold tracking-tight text-brand-950 sm:text-3xl dark:text-white">
                  Vê o teu email
                </h1>
                <p
                  className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400"
                  aria-live="polite"
                >
                  {notice} O código é válido durante 10 minutos. Se não o
                  encontrares, vê a pasta de spam.
                </p>

                <form
                  onSubmit={verifyCode}
                  className="mt-8 flex flex-col gap-4"
                  noValidate
                >
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="token"
                      className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
                    >
                      Código de 6 dígitos
                    </label>
                    <input
                      id="token"
                      type="text"
                      required
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="\d{6}"
                      maxLength={6}
                      placeholder="000000"
                      value={token}
                      onChange={(e) =>
                        setToken(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      className={`${inputClass} text-center font-mono text-xl tracking-[0.5em] sm:text-xl`}
                    />
                  </div>

                  {errorBox}

                  <button
                    type="submit"
                    disabled={loading}
                    className={primaryButtonClass}
                  >
                    {loading ? 'A verificar…' : 'Entrar'}
                  </button>
                </form>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('email');
                      setErrorMsg('');
                      setNotice('');
                    }}
                    className="min-h-11 text-zinc-600 underline underline-offset-4 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                  >
                    Usar outro email
                  </button>
                  <button
                    type="button"
                    onClick={() => sendCode()}
                    disabled={loading}
                    className="min-h-11 font-medium text-brand-700 underline underline-offset-4 hover:text-brand-900 disabled:opacity-60 dark:text-brand-300 dark:hover:text-brand-200"
                  >
                    Enviar outro código
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        <aside className="relative overflow-hidden rounded-3xl bg-brand-900 p-6 text-white sm:p-10 dark:bg-brand-950">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgb(255_255_255/0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.05)_1px,transparent_1px)] [background-size:32px_32px]"
          />
          <div className="relative">
            <Image
              src="/neei-logo-transp.png"
              alt="NEEI"
              width={140}
              height={90}
              className="h-10 w-auto brightness-0 invert"
            />
            <h2 className="mt-8 text-2xl font-bold leading-tight sm:text-3xl">
              Os materiais do curso num só sítio.
            </h2>
            <ul className="mt-8 grid gap-6 sm:grid-cols-3 lg:grid-cols-1">
              {points.map((point) => (
                <li
                  key={point.title}
                  className="border-l-2 border-brand-400 pl-4"
                >
                  <h3 className="text-base font-semibold">{point.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-brand-100">
                    {point.text}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
