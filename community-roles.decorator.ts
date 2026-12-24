import { SetMetadata } from '@nestjs/common';

export const COMMUNITY_ROLES_KEY = 'community_roles';
export const CommunityRoles = (...roles: string[]) =>
  SetMetadata(COMMUNITY_ROLES_KEY, roles);
