import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';

const JWT_SECRET = process.env.JWT_SECRET || 'seu-segredo-jwt-super-seguro';
const COOKIE_NAME = 'modus_auth_token';

interface TokenPayload {
  userId?: string;
  id?: string;
}

async function getAuthenticatedAdmin(request: Request) {
  const cookieStore = await cookies();
  let token = cookieStore.get(COOKIE_NAME)?.value;

  if (!token) {
    const authHeader = request.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    }
  }

  if (!token) return null;

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as TokenPayload;
    const userId = decoded.userId || decoded.id;
    if (!userId) return null;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, role: true, status: true },
    });

    if (!user || user.status !== 'ACTIVE' || user.role !== 'ADMIN') {
      return null;
    }

    return user;
  } catch {
    return null;
  }
}

// --------------------------------------------------------
// GET /api/owner/managers
// Retorna stats, lista de MANAGER e recentLogs para /dashboard/owner
// --------------------------------------------------------
export async function GET(request: Request) {
  try {
    const admin = await getAuthenticatedAdmin(request);
    if (!admin) {
      return NextResponse.json(
        { error: 'Acesso restrito ao proprietário da agência (ADMIN).' },
        { status: 403 }
      );
    }

    const [rawManagers, clientsCount, tripsCount, groupsCount, logs] =
      await Promise.all([
        prisma.user.findMany({
          where: { role: 'MANAGER' },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            city: true,
            state: true,
            status: true,
            createdAt: true,
            _count: {
              select: {
                managedClients: true,
                managedTrips: true,
              },
            },
          },
        }),
        prisma.user.count({ where: { role: 'USER' } }),
        prisma.trip.count(),
        prisma.travelGroup.count(),
        prisma.auditLog.findMany({
          orderBy: { createdAt: 'desc' },
          take: 15,
          include: {
            user: {
              select: { name: true, email: true, role: true },
            },
          },
        }),
      ]);

    const managerIds = rawManagers.map((m) => m.id);
    const groupCountsByManager =
      managerIds.length > 0
        ? await prisma.travelGroup.groupBy({
            by: ['managerId'],
            where: { managerId: { in: managerIds } },
            _count: { _all: true },
          })
        : [];

    const groupCountMap = new Map<string, number>();
    for (const g of groupCountsByManager) {
      groupCountMap.set(g.managerId, g._count._all);
    }

    const managers = rawManagers.map((m) => ({
      ...m,
      _count: {
        managedClients: m._count?.managedClients ?? 0,
        managedTrips: m._count?.managedTrips ?? 0,
        managedGroups: groupCountMap.get(m.id) ?? 0,
      },
    }));

    return NextResponse.json(
      {
        stats: {
          managersCount: managers.length,
          clientsCount,
          tripsCount,
          groupsCount,
        },
        managers,
        recentLogs: logs,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Erro em GET /api/owner/managers:', error);
    return NextResponse.json(
      { error: 'Erro interno ao carregar dados da agência.' },
      { status: 500 }
    );
  }
}

// --------------------------------------------------------
// POST /api/owner/managers
// Cria um novo MANAGER ou promove uma conta existente
// --------------------------------------------------------
export async function POST(request: Request) {
  try {
    const admin = await getAuthenticatedAdmin(request);
    if (!admin) {
      return NextResponse.json(
        { error: 'Acesso restrito ao proprietário da agência (ADMIN).' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const phone =
      typeof body.phone === 'string' && body.phone.trim()
        ? body.phone.trim()
        : null;
    const city =
      typeof body.city === 'string' && body.city.trim()
        ? body.city.trim()
        : null;
    const state =
      typeof body.state === 'string' && body.state.trim()
        ? body.state.trim().toUpperCase()
        : null;

    if (!email) {
      return NextResponse.json(
        { error: 'O e-mail do agente é obrigatório.' },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, email: true, role: true },
    });

    if (existing) {
      if (existing.role === 'MANAGER') {
        return NextResponse.json(
          { error: 'Este usuário já possui o perfil MANAGER.' },
          { status: 409 }
        );
      }
      if (existing.role === 'ADMIN') {
        return NextResponse.json(
          { error: 'Não é possível alterar o papel de uma conta ADMIN aqui.' },
          { status: 400 }
        );
      }

      const promoted = await prisma.$transaction(async (tx) => {
        const updated = await tx.user.update({
          where: { id: existing.id },
          data: {
            role: 'MANAGER',
            status: 'ACTIVE',
            ...(name ? { name } : {}),
            ...(phone ? { phone } : {}),
            ...(city ? { city } : {}),
            ...(state ? { state } : {}),
          },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            status: true,
          },
        });

        await tx.auditLog.create({
          data: {
            userId: admin.id,
            action: 'ADMIN_PROMOTED_MANAGER',
            details: {
              managerId: updated.id,
              managerEmail: updated.email,
            },
          },
        });

        return updated;
      });

      return NextResponse.json(
        {
          message: 'Usuário promovido para Agente (MANAGER) com sucesso!',
          manager: promoted,
        },
        { status: 200 }
      );
    }

    if (!name) {
      return NextResponse.json(
        { error: 'Informe o nome completo para criar um novo agente.' },
        { status: 400 }
      );
    }

    const hasCustomPassword = password.length >= 6;
    const initialPassword = hasCustomPassword
      ? password
      : `Modus#${Math.random().toString(36).slice(-8)}`;
    const passwordHash = await bcrypt.hash(initialPassword, 10);

    const created = await prisma.$transaction(async (tx) => {
      const manager = await tx.user.create({
        data: {
          name,
          email,
          passwordHash,
          role: 'MANAGER',
          status: 'ACTIVE',
          phone,
          city,
          state,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: 'ADMIN_CREATED_MANAGER',
          details: {
            managerId: manager.id,
            managerEmail: manager.email,
          },
        },
      });

      return manager;
    });

    return NextResponse.json(
      {
        message: 'Novo agente (MANAGER) criado com sucesso!',
        manager: created,
        generatedPassword: hasCustomPassword ? undefined : initialPassword,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Erro em POST /api/owner/managers:', error);
    return NextResponse.json(
      { error: 'Erro interno ao cadastrar agente.' },
      { status: 500 }
    );
  }
}