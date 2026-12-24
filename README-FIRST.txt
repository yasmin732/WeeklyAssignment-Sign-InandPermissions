UMOJA COMMUNITY — AUTHENTICATION ASSIGNMENT PACK

IMPORTANT
This is an implementation pack for the authentication/authorization assignment.
It is not a replacement for your existing project. Copy these files into the matching
locations in your existing `umoja-community` project, then follow INTEGRATION-GUIDE.md.

Assumptions that must match your existing project:
- User schema exports User and UserSchema from src/core/users/schemas/user.schema.ts
- Membership schema exports Membership and MembershipSchema from
  src/core/memberships/schemas/membership.schema.ts
- Membership fields are `user`, `community`, and `role`
- User has `email` and `fullName`
- Membership role for an administrator is the string `admin`

If your existing schema uses different names, adjust those names in the guard/service
before running the app. Your earlier uploaded files did not include the src folder,
so the existing schema/controller names could not be verified.

Do not commit `.env` to GitHub.
