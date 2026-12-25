import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { PassportStrategy } from '@nestjs/passport';

import {
  ExtractJwt,
  Strategy,
} from 'passport-jwt';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(
  Strategy,
) {
  constructor(
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest:
        ExtractJwt.fromAuthHeaderAsBearerToken(),

      ignoreExpiration: false,

      secretOrKey:
        process.env.JWT_SECRET!,
    });
  }

  async validate(payload: any) {
    if (!payload?.sub || !payload?.sid) {
      throw new UnauthorizedException();
    }

    const [user, session] = await Promise.all([
      this.prisma.user.findUnique({
        where: {
          id: payload.sub,
        },
        include: {
          role: true,
        },
      }),
      this.prisma.userActivityLog.findUnique({
        where: { id: payload.sid },
      }),
    ]);

    if (
      !user ||
      !user.isActive ||
      !session ||
      session.userId !== user.id ||
      session.action !== 'LOGIN' ||
      session.logoutAt
    ) {
      throw new UnauthorizedException();
    }

    const {
      password,
      ...userData
    } = user;

    return { ...userData, sessionId: session.id };
  }
}
