'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Menu,
  Plane,
  Plus,
  UserCheck,
  Users,
} from 'lucide-react';
import Sidebar from '@/components/SideBar';
import { ClientDocumentsSection } from '@/components/ClientDocumentsSection';
import { authStorage } from '@/lib/auth-storage';

interface ClientTrip {
  id: string;
  title: string;
  destination: string;
  startDate?: string | null;
  endDate?: string | null;
  _count?: {
    itineraryItems?: number;
  };
}

interface GroupMemberRef {
  id?: string;
  userId?: string;
  clientId?: string;
  user?: { id?: string; name?: string; email?: string };
}

interface ClientTravelGroup {
  id: string;
  name?: string;
  title?: string;
  destination?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  inviteCode?: string | null;
  members?: GroupMemberRef[];
  participants?: GroupMemberRef[];
  memberIds?: string[];
  _count?: {
    members?: number;
    participants?: number;
    trips?: number;
  };
}

interface ClientProfile {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  city?: string | null;
  state?: string | null;
  status?: string;
  trips?: ClientTrip[];
}

function groupIncludesClient(group: ClientTravelGroup, targetClientId: string): boolean {
  if (Array.isArray(group.memberIds) && group.memberIds.includes(targetClientId)) {
    return true;
  }

  const list = [
    ...(Array.isArray(group.members) ? group.members : []),
    ...(Array.isArray(group.participants) ? group.participants : []),
  ];

  return list.some(
    (m) =>
      m.userId === targetClientId ||
      m.clientId === targetClientId ||
      m.id === targetClientId ||
      m.user?.id === targetClientId
  );
}

function ClientDetailContent() {
  const params = useParams<{ id: string }>();
  const clientId = params?.id || '';

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [client, setClient] = useState<ClientProfile | null>(null);
  const [trips, setTrips] = useState<ClientTrip[]>([]);
  const [groups, setGroups] = useState<ClientTravelGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadClientDetails = useCallback(async () => {
    if (!clientId) return;
    setLoading(true);
    setError('');

    try {
      const token = authStorage.getToken?.();
      const headers: HeadersInit = token
        ? { Authorization: `Bearer ${token}` }
        : {};

      const [clientsRes, tripsRes, groupsRes] = await Promise.all([
        fetch('/api/admin/clients', {
          cache: 'no-store',
          credentials: 'include',
          headers,
        }),
        fetch('/api/admin/trips', {
          cache: 'no-store',
          credentials: 'include',
          headers,
        }),
        fetch('/api/admin/groups', {
          cache: 'no-store',
          credentials: 'include',
          headers,
        }),
      ]);

      if (!clientsRes.ok) {
        const errData = await clientsRes.json().catch(() => ({}));
        throw new Error(errData.error || 'Erro ao carregar dados do cliente.');
      }

      const clientsList: ClientProfile[] = await clientsRes.json();
      const found = Array.isArray(clientsList)
        ? clientsList.find((c) => c.id === clientId)
        : null;

      if (!found) {
        setError('Cliente não encontrado na sua carteira.');
        setClient(null);
        return;
      }

      setClient(found);

      if (tripsRes.ok) {
        const tripsData = await tripsRes.json();
        const allTrips: Array<ClientTrip & { userId?: string; clientId?: string }> =
          Array.isArray(tripsData) ? tripsData : tripsData.trips || [];
        const filteredTrips = allTrips.filter(
          (t) => t.userId === clientId || t.clientId === clientId
        );
        setTrips(filteredTrips);
      } else if (Array.isArray(found.trips)) {
        setTrips(found.trips);
      }

      if (groupsRes.ok) {
        const groupsData = await groupsRes.json();
        const allGroups: ClientTravelGroup[] = Array.isArray(groupsData)
          ? groupsData
          : groupsData.groups || groupsData.travelGroups || [];
        setGroups(allGroups.filter((g) => groupIncludesClient(g, clientId)));
      } else {
        setGroups([]);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Falha ao carregar perfil do cliente.'
      );
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    loadClientDetails();
  }, [loadClientDetails]);

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900 dark:bg-[#080d1a] dark:text-white transition-colors">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeRoute="admin"
      />

      {/* Topbar */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-[#070c18]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 py-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 transition-colors"
            aria-label="Abrir menu"
          >
            <Menu size={18} />
          </button>

          <Link
            href="/dashboard/admin"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <ArrowLeft size={15} />
            <span>Voltar ao Painel</span>
          </Link>
        </div>

        {clientId && (
          <Link
            href={`/dashboard/admin/trips?clientId=${clientId}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all shadow-sm"
          >
            <Plus size={15} />
            <span>Criar Nova Viagem Para Este Cliente</span>
          </Link>
        )}
      </header>

      <main className="max-w-5xl mx-auto p-4 sm:p-8 space-y-6">
        {loading ? (
          <div className="py-20 text-center text-sm text-slate-500 dark:text-slate-400">
            Carregando ficha do cliente...
          </div>
        ) : error || !client ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3 shadow-sm">
            <p className="text-sm font-bold text-red-600 dark:text-red-400">
              {error || 'Cliente não encontrado.'}
            </p>
            <Link
              href="/dashboard/admin"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-500 transition-colors"
            >
              <ArrowLeft size={14} />
              <span>Voltar ao Painel do Agente</span>
            </Link>
          </div>
        ) : (
          <>
            {/* Card Principal do Passageiro */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors">
              <div className="space-y-1 min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                  <UserCheck size={14} />
                  <span>PASSAGEIRO</span>
                </div>
                <h1 className="text-2xl font-black text-slate-900 dark:text-white truncate">
                  {client.name}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {client.email}
                  {client.phone ? ` • ${client.phone}` : ''}
                </p>
                {(client.city || client.state) && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 pt-0.5">
                    <MapPin size={13} className="text-sky-500" />
                    <span>{[client.city, client.state].filter(Boolean).join(' - ')}</span>
                  </p>
                )}
              </div>

              <Link
                href={`/dashboard/admin/trips?clientId=${client.id}`}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all shadow-lg shadow-blue-600/20 shrink-0"
              >
                <Plus size={16} />
                <span>Criar Nova Viagem Para Este Cliente</span>
              </Link>
            </section>

            {/* Viagens Cadastradas */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4 transition-colors">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                  VIAGENS CADASTRADAS ({trips.length})
                </h2>
              </div>

              {trips.length === 0 ? (
                <div className="py-10 px-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-300 dark:border-slate-800 text-center space-y-2">
                  <Plane
                    size={28}
                    className="mx-auto text-slate-400 dark:text-slate-500"
                  />
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Este cliente ainda não tem nenhuma viagem planejada.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {trips.map((trip) => (
                    <div
                      key={trip.id}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5"
                    >
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {trip.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <MapPin size={12} className="text-sky-500" />
                        <span>{trip.destination}</span>
                      </p>
                      {(trip.startDate || trip.endDate) && (
                        <p className="text-[11px] text-slate-400 flex items-center gap-1">
                          <Calendar size={12} />
                          <span>
                            {trip.startDate
                              ? new Date(trip.startDate).toLocaleDateString('pt-BR')
                              : 'A definir'}
                            {trip.endDate
                              ? ` até ${new Date(trip.endDate).toLocaleDateString('pt-BR')}`
                              : ''}
                          </span>
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Viagens em Grupo */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4 transition-colors">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                  VIAGENS EM GRUPO ({groups.length})
                </h2>
              </div>

              {groups.length === 0 ? (
                <div className="py-10 px-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-300 dark:border-slate-800 text-center space-y-2">
                  <Users
                    size={28}
                    className="mx-auto text-slate-400 dark:text-slate-500"
                  />
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Este cliente ainda não participa de nenhuma viagem em grupo.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {groups.map((grp) => {
                    const groupName = grp.name || grp.title || 'Grupo de Viagem';
                    const memberCount =
                      grp._count?.members ??
                      grp._count?.participants ??
                      grp.members?.length ??
                      grp.participants?.length ??
                      0;

                    return (
                      <div
                        key={grp.id}
                        className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {groupName}
                          </p>
                          {memberCount > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-700 dark:text-sky-400 text-[11px] font-semibold shrink-0">
                              {memberCount} {memberCount === 1 ? 'membro' : 'membros'}
                            </span>
                          )}
                        </div>

                        {grp.destination && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                            <MapPin size={12} className="text-sky-500" />
                            <span>{grp.destination}</span>
                          </p>
                        )}

                        {(grp.startDate || grp.endDate) && (
                          <p className="text-[11px] text-slate-400 flex items-center gap-1">
                            <Calendar size={12} />
                            <span>
                              {grp.startDate
                                ? new Date(grp.startDate).toLocaleDateString('pt-BR')
                                : 'A definir'}
                              {grp.endDate
                                ? ` até ${new Date(grp.endDate).toLocaleDateString('pt-BR')}`
                                : ''}
                            </span>
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Documentos do Cliente (Passaporte, Visto, Seguro, Vouchers) */}
            <ClientDocumentsSection
              clients={[{ id: client.id, name: client.name, email: client.email }]}
            />
          </>
        )}
      </main>
    </div>
  );
}

export default function ClientDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full bg-slate-50 dark:bg-[#080d1a] flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
          Carregando ficha do cliente...
        </div>
      }
    >
      <ClientDetailContent />
    </Suspense>
  );
}