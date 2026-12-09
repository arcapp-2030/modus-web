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
// Lista todos os agentes (MANAGER) e métricas globais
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

    const [managers, totalClients, totalTrips, totalGroups] = await Promise.all([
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
          role: true,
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
    ]);

    return NextResponse.json(
      {
        managers,
        summary: {
          totalManagers: managers.length,
          totalClients,
          totalTrips,
          totalGroups,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Erro em GET /api/owner/managers:', error);
    return NextResponse.json(
      { error: 'Erro interno ao carregar agentes da agência.' },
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

    // Se já existe e o proprietário quer promover para MANAGER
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
            phone: true,
            city: true,
            state: true,
            role: true,
            status: true,
            createdAt: true,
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
          message: 'Usuário promovido para MANAGER com sucesso!',
          manager: promoted,
        },
        { status: 200 }
      );
    }

    // Criação de novo agente do zero
    if (!name) {
      return NextResponse.json(
        { error: 'O nome do novo agente é obrigatório.' },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'A senha inicial deve ter no mínimo 6 caracteres.' },
        { status: 400 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);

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
          phone: true,
          city: true,
          state: true,
          role: true,
          status: true,
          createdAt: true,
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
        message: 'Agente (MANAGER) criado com sucesso!',
        manager: created,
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