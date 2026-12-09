'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  UserPlus,
} from 'lucide-react';
import { authStorage } from '@/lib/auth-storage';

export default function NewClientPage() {
  const router = useRouter();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [stateUf, setStateUf] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdInfo, setCreatedInfo] = useState<{
    message: string;
    inviteCode?: string;
    tempPassword?: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setCreatedInfo(null);

    try {
      const token = authStorage.getToken?.();
      const res = await fetch('/api/admin/clients', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password: password || undefined,
          phone: phone.trim() || undefined,
          city: city.trim() || undefined,
          state: stateUf.trim().toUpperCase() || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao cadastrar cliente.');
      }

      setCreatedInfo({
        message: data.message || 'Cliente cadastrado com sucesso!',
        inviteCode: data.client?.inviteCode || data.inviteCode,
        tempPassword: data.tempPassword || data.generatedPassword,
      });

      setName('');
      setEmail('');
      setPassword('');
      setPhone('');
      setCity('');
      setStateUf('');
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Erro ao processar cadastro.'
      );
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-sky-500 transition-colors';

  const labelClass =
    'block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#080d1a] dark:text-white transition-colors">
      <div className="p-6 md:p-10 max-w-4xl mx-auto space-y-6">
        {/* Navegação Superior */}
        <div className="flex items-center justify-between">
          <Link
            href="/dashboard/admin"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <ArrowLeft size={16} />
            <span>Voltar ao Painel</span>
          </Link>

          <Link
            href="/dashboard/admin/trips"
            className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
          >
            Cadastrar Viagem →
          </Link>
        </div>

        {/* Cabeçalho */}
        <div>
          <span className="text-xs font-extrabold text-sky-600 dark:text-sky-400 tracking-[2px] uppercase">
            NOVO PASSAGEIRO
          </span>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            Cadastrar Cliente
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Crie a conta do passageiro e vincule-o à sua carteira para gerenciar roteiros, grupos e documentos.
          </p>
        </div>

        {/* Feedback de Sucesso */}
        {createdInfo && (
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 space-y-2">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 size={16} className="shrink-0" />
              <span>{createdInfo.message}</span>
            </div>

            {createdInfo.inviteCode && (
              <p className="text-[11px] pl-6">
                Código de convite (UUID):{' '}
                <code className="px-1.5 py-0.5 rounded bg-emerald-500/15 font-mono font-bold">
                  {createdInfo.inviteCode}
                </code>
              </p>
            )}

            {createdInfo.tempPassword && (
              <p className="flex items-center gap-1.5 pl-6 text-[11px]">
                <KeyRound size={13} />
                <span>Senha inicial:</span>
                <code className="px-1.5 py-0.5 rounded bg-emerald-500/15 font-mono font-bold">
                  {createdInfo.tempPassword}
                </code>
              </p>
            )}

            <div className="pt-1 pl-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => router.push('/dashboard/admin')}
                className="underline font-bold hover:opacity-80"
              >
                Ver na carteira
              </button>
              <button
                type="button"
                onClick={() => router.push('/dashboard/admin/trips')}
                className="underline font-bold hover:opacity-80"
              >
                Criar viagem para este cliente
              </button>
            </div>
          </div>
        )}

        {/* Erro */}
        {error && (
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-400 font-medium">
            {error}
          </div>
        )}

        {/* Card do Formulário */}
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 md:p-8 shadow-sm space-y-5 transition-colors"
        >
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <UserPlus size={18} className="text-sky-600 dark:text-sky-400" />
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
              Dados do Cliente
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Nome Completo *</label>
              <input
                type="text"
                required
                placeholder="Ex: Ana Souza"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>E-mail do Cliente *</label>
              <input
                type="email"
                required
                placeholder="cliente@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Senha Inicial de Acesso</label>
              <input
                type="password"
                autoComplete="new-password"
                placeholder="Deixe em branco para gerar senha padrão"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                O cliente usará estas credenciais para acessar o app e o painel.
              </p>
            </div>

            <div>
              <label className={labelClass}>Telefone / WhatsApp</label>
              <input
                type="tel"
                placeholder="(44) 99999-9999"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className={labelClass}>Cidade</label>
              <input
                type="text"
                placeholder="Ex: Maringá"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>UF</label>
              <input
                type="text"
                maxLength={2}
                placeholder="PR"
                value={stateUf}
                onChange={(e) => setStateUf(e.target.value.toUpperCase())}
                className={inputClass}
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto bg-blue-600 hover:bg-blue-500 text-white font-bold px-8 py-3 rounded-xl transition-all shadow-lg shadow-blue-600/20 disabled:opacity-50 text-sm"
            >
              {loading ? 'Cadastrando...' : 'Cadastrar Cliente'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}