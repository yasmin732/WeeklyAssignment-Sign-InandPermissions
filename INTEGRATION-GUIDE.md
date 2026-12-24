# Integration guide

## 1. Install packages

Run in the project terminal:

```bash
npm install @nestjs/config @nestjs/jwt @nestjs/passport passport passport-jwt bcrypt cookie-parser
npm install -D @types/passport-jwt @types/bcrypt @types/cookie-parser @types/express
```

## 2. Add User fields

In your existing `src/core/users/schemas/user.schema.ts`, add these fields to the
existing User class. Keep all existing profile/skills fields:

```ts
@Prop({ select: false })
passwordHash: string;

@Prop({ select: false })
refreshTokenHash?: string;
```

Ensure `Prop` is imported from `@nestjs/mongoose`.

## 3. Add auth module to AppModule

Import `ConfigModule` and `AuthModule`. Configure global environment loading:

```ts
ConfigModule.forRoot({ isGlobal: true }),
AuthModule,
```

Register the global guard in the existing `providers` array:

```ts
{
  provide: APP_GUARD,
  useClass: JwtAuthGuard,
},
```

The `AuthModule` exports the strategy provider. Add the `JwtAuthGuard` import from
`./common/guards/jwt-auth.guard` and `APP_GUARD` from `@nestjs/core`.

The `CommunityRolesGuard` in this pack is registered locally on the PATCH endpoint,
because it needs the Membership model. This avoids accidentally applying role checks
to every route.

## 4. Add cookie parser and global prefix

In `src/main.ts`:

```ts
import * as cookieParser from 'cookie-parser';

// inside bootstrap(), after NestFactory.create(...)
app.use(cookieParser());
app.setGlobalPrefix('api');
```

Keep your existing validation pipe and other middleware.

## 5. Protect community update route

In your existing communities controller, add:

```ts
import { UseGuards, Patch, Param, Body } from '@nestjs/common';
import { CommunityRoles } from '../../common/decorators/community-roles.decorator';
import { CommunityRolesGuard } from '../../common/guards/community-roles.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
```

Then protect your existing update method:

```ts
@Patch(':id')
@UseGuards(CommunityRolesGuard)
@CommunityRoles('admin')
update(
  @Param('id') id: string,
  @Body() dto: UpdateCommunityDto,
  @CurrentUser() user: { id: string; email: string },
) {
  return this.communitiesService.update(id, dto);
}
```

If your controller already has a PATCH method, modify it rather than adding a duplicate.

## 6. Remove client-supplied acting user IDs

For create-community and join-community endpoints, remove `userId` / `createdBy`
from request DTOs and obtain the acting user from `@CurrentUser()`.

Example:

```ts
@Post()
create(
  @Body() dto: CreateCommunityDto,
  @CurrentUser() user: { id: string; email: string },
) {
  return this.communitiesService.create(dto, user.id);
}
```

For joining:

```ts
@Post(':id/members')
join(
  @Param('id') id: string,
  @CurrentUser() user: { id: string; email: string },
) {
  return this.communitiesService.join(id, user.id);
}
```

Your service must create the creator's membership with role `admin`. Ensure this
happens in the same operation/transaction where possible.

## 7. Environment variables

Create `.env` in the project root:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/umoja-community
JWT_ACCESS_SECRET=replace-with-a-long-random-secret
JWT_REFRESH_SECRET=replace-with-a-different-long-random-secret
NODE_ENV=development
```

Use long, different random secrets in real deployment. Ensure `.env` is in `.gitignore`.

## 8. Test

```bash
npm run build
npm run start:dev
```

Use these endpoints:
- POST /api/auth/register
- POST /api/auth/login
- POST /api/auth/refresh
- POST /api/auth/logout
- PATCH /api/communities/:id (admin membership required)

Register/login returns an accessToken in JSON and sets an httpOnly refreshToken cookie.
For protected endpoints send `Authorization: Bearer <accessToken>`.
For refresh, send the cookie. For logout, send the access token and cookie.

## 9. Important security note

The refresh endpoint rotates the refresh token and stores only its bcrypt hash.
If a refresh token is replayed after rotation, it is rejected. Logout revokes the
stored refresh token. Access tokens remain valid until their 15-minute expiry unless
you add a separate access-token revocation mechanism.
