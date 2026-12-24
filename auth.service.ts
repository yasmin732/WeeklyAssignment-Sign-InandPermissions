import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { User } from '../users/schemas/user.schema';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private async issueTokens(user: any) {
    const payload = { sub: user._id.toString(), email: user.email };
    const accessSecret = this.config.get<string>('JWT_ACCESS_SECRET');
    const refreshSecret = this.config.get<string>('JWT_REFRESH_SECRET');
    if (!accessSecret || !refreshSecret) {
      throw new Error('JWT secrets are not configured');
    }

    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(payload, { secret: accessSecret, expiresIn: '15m' }),
      this.jwt.signAsync(payload, { secret: refreshSecret, expiresIn: '7d' }),
    ]);

    const refreshTokenHash = await bcrypt.hash(refreshToken, 12);
    await this.users.updateOne(
      { _id: user._id },
      { $set: { refreshTokenHash } },
    );

    return { accessToken, refreshToken };
  }

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.users.findOne({ email }).lean();
    if (existing) throw new ConflictException('Email is already registered');

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.users.create({
      fullName: dto.fullName.trim(),
      email,
      passwordHash,
    });

    const tokens = await this.issueTokens(user);
    return {
      user: { id: user._id.toString(), fullName: user.fullName, email: user.email },
      ...tokens,
    };
  }

  async login(dto: LoginDto) {
    const user = await this.users
      .findOne({ email: dto.email.trim().toLowerCase() })
      .select('+passwordHash');

    if (!user?.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Invalid email or password');

    const tokens = await this.issueTokens(user);
    return {
      user: { id: user._id.toString(), fullName: user.fullName, email: user.email },
      ...tokens,
    };
  }

  async refresh(rawToken: string) {
    if (!rawToken) throw new UnauthorizedException('Refresh token is missing');

    const refreshSecret = this.config.get<string>('JWT_REFRESH_SECRET');
    if (!refreshSecret) throw new Error('JWT_REFRESH_SECRET is not configured');

    let payload: { sub: string; email: string };
    try {
      payload = await this.jwt.verifyAsync(rawToken, { secret: refreshSecret });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const user = await this.users
      .findById(payload.sub)
      .select('+refreshTokenHash');

    if (!user?.refreshTokenHash) {
      throw new UnauthorizedException('Refresh token has been revoked');
    }

    const matches = await bcrypt.compare(rawToken, user.refreshTokenHash);
    if (!matches) {
      throw new UnauthorizedException('Refresh token is invalid or already rotated');
    }

    // issueTokens stores a new hash, rotating the refresh token.
    return this.issueTokens(user);
  }

  async logout(userId: string) {
    await this.users.updateOne(
      { _id: userId },
      { $unset: { refreshTokenHash: 1 } },
    );
    return { message: 'Logged out successfully' };
  }
}
