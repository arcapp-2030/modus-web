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

function generateTemporaryPassword(): string {
  const randomPart = Math.random().toString(36).slice(-6);
  const digits = Math.floor(10 + Math.random() * 89);
  return `Modus#${randomPart}${digits}`;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getAuthenticatedAdmin(request);
    if (!admin) {
      return NextResponse.json(
        { error: 'Acesso restrito ao proprietário da agência (ADMIN).' },
        { status: 403 }
      );
    }

    const { id: managerId } = await context.params;

    const targetUser = await prisma.user.findUnique({
      where: { id: managerId },
      select: { id: true, name: true, email: true, role: true, status: true },
    });

    if (!targetUser) {
      return NextResponse.json(
        { error: 'Agente não encontrado.' },
        { status: 404 }
      );
    }

    if (targetUser.role !== 'MANAGER') {
      return NextResponse.json(
        { error: 'A regeração de senha nesta rota é permitida apenas para usuários MANAGER.' },
        { status: 400 }
      );
    }

    const newPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(newPassword, 10);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: managerId },
        data: { passwordHash },
      });

      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: 'ADMIN_RESET_MANAGER_PASSWORD',
          details: {
            managerId: targetUser.id,
            managerEmail: targetUser.email,
            managerName: targetUser.name,
          },
        },
      });
    });

    return NextResponse.json(
      {
        message: `Nova senha gerada para ${targetUser.name} (${targetUser.email}).`,
        managerId: targetUser.id,
        newPassword,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Erro em POST /api/owner/managers/[id]/reset-password:', error);
    return NextResponse.json(
      { error: 'Erro interno ao regerar senha do agente.' },
      { status: 500 }
    );
  }
}