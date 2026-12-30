import 'reflect-metadata';
import { ModulesContainer } from '@nestjs/core';
import { RequestMethod } from '@nestjs/common';
import {
  PATH_METADATA,
  METHOD_METADATA,
  GUARDS_METADATA,
  HTTP_CODE_METADATA,
  ROUTE_ARGS_METADATA,
} from '@nestjs/common/constants.js';
function pathJoin(...parts) {
  return (
    '/' +
    parts
      .flatMap((s) => String(s).split('/'))
      .filter(Boolean)
      .join('/')
  );
}
function array(v) {
  return Array.isArray(v) ? v : [v ?? ''];
}
export function controllerRoutes(app) {
  const routes = [];
  for (const module of app.get(ModulesContainer).values())
    for (const controller of module.controllers.values()) {
      const type = controller.metatype;
      if (!type) continue;
      for (const name of Object.getOwnPropertyNames(type.prototype)) {
        const handler = type.prototype[name],
          method = Reflect.getMetadata(METHOD_METADATA, handler ?? {});
        if (method === undefined) continue;
        const guards = [
          ...(Reflect.getMetadata(GUARDS_METADATA, type) ?? []),
          ...(Reflect.getMetadata(GUARDS_METADATA, handler) ?? []),
        ].map((g) => g.name);
        const scheme = guards.includes('ManagementGuard')
          ? 'staffBearer'
          : guards.includes('CustomerGuard')
            ? 'customerBearer'
            : null;
        const types =
          Reflect.getMetadata('design:paramtypes', type.prototype, name) ?? [];
        const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, type, name) ?? {};
        const inputs = Object.entries(args).map(([key, arg]) => ({
          kind: Number(key.split(':')[0]),
          name: arg.data,
          type: types[arg.index],
          pipes: arg.pipes ?? [],
        }));
        for (const prefix of array(Reflect.getMetadata(PATH_METADATA, type)))
          for (const leaf of array(
            Reflect.getMetadata(PATH_METADATA, handler),
          )) {
            const health = type.name === 'HealthController';
            const path = pathJoin(health ? '' : 'api/v1', prefix, leaf).replace(
              /:([A-Za-z0-9_]+)/g,
              '{$1}',
            );
            routes.push({
              method: RequestMethod[method].toLowerCase(),
              path,
              controller: type.name,
              handler: name,
              type,
              fn: handler,
              inputs,
              guards,
              scheme,
              status:
                Reflect.getMetadata(HTTP_CODE_METADATA, handler) ??
                (method === RequestMethod.POST ? 201 : 200),
              permissions:
                Reflect.getMetadata('management:permissions', handler) ?? [],
              health,
            });
          }
      }
    }
  return routes.sort((a, b) =>
    (a.path + ' ' + a.method).localeCompare(b.path + ' ' + b.method),
  );
}
export function registeredRoutes(app) {
  const instance = app.getHttpAdapter().getInstance();
  return instance.router.stack
    .flatMap((layer) =>
      layer.route
        ? Object.keys(layer.route.methods)
            .filter((m) => layer.route.methods[m])
            .flatMap((method) =>
              array(layer.route.path).map((path) => ({
                method,
                path: path.replace(/:([A-Za-z0-9_]+)/g, '{$1}'),
              })),
            )
        : [],
    )
    .sort((a, b) =>
      (a.path + ' ' + a.method).localeCompare(b.path + ' ' + b.method),
    );
}
export function operationId(method, path) {
  return (
    method +
    '_' +
    path
      .replace(/\{([^}]+)\}/g, 'by_$1')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
  );
}
export function authorization(route) {
  if (route.health)
    return 'Public liveness only; no database readiness or privileged diagnostics.';
  if (!route.scheme)
    return route.path.includes('/management/')
      ? 'No staff access JWT; endpoint-specific password, challenge, refresh or invitation proof is required in the strict body. Setup/login proofs do not grant dashboard access.'
      : 'Public credential endpoint; body proof, email/token binding, rate limiting and generic enumeration-safe behavior apply.';
  if (
    route.handler === 'declineOwnershipTransfer' &&
    route.controller === 'WorkspacesController'
  )
    return 'Live verified ACTIVE customer and designated eligible recipient only; ACTIVE GROUP/BUSINESS, exact workspace/transfer, unexpired PENDING decision under existing locks. OWNER/ADMIN/staff do not substitute for recipient consent. Exact eligible DECLINED replay has no new effects; no lifecycle or ownership mutation.';
  if (route.controller === 'PrivacyReviewController')
    return 'Synthetic disposable-test activation only; live verified ACTIVE customer/session, SQL subject scoping, immutable non-executing review receipts and transactional minimized audit. No cancellation, staff privacy capability, export or lifecycle mutation.';
  if (route.controller === 'ManagementModerationController')
    return (
      'CU-MOD-001/002 and BR-MOD-008: live independent staff session, verified MFA and current explicit permission ' +
      route.permissions.join(', ') +
      '. Required allowlisted purpose; case/report scope only; immutable audit. OPS metadata only; CUSTOMER_SERVICE intake/escalation; ADMIN/SUPER_ADMIN supported case evidence/actions. Appeal evidence/resolution restricted to an assigned independent eligible reviewer; no general private inbox, files or surrounding history; blocked/closed/deleted exceptions fail closed.'
    );
  if (route.controller === 'CustomerModerationController')
    return 'BR-MOD-008: live verified CUSTOMER session, own content-author/original-reporter case interests only. Minimal own-case decisions and own appeals, no counterpart identity, private evidence, unrelated PII or staff rationale. No automatic reversal; one appeal per decision/user/party.';
  if (route.controller === 'DiscussionsController')
    return 'CU-TDISC-001: all active workspace members read; task creator, current assignee, active explicit collaborators and workspace OWNER/ADMIN write. Current task/plan/workspace lifecycle; own edits strictly before 15 minutes with optimistic version, own soft deletion, READY-only owned task files under unchanged narrower task-file permissions. No extra task mutation powers.';
  if (route.permissions.length)
    return (
      'Active MFA-verified staff; current SUPER_ADMIN permission: ' +
      route.permissions.join(', ') +
      '. Transactional privilege rechecks apply to operational mutations.'
    );
  if (route.scheme === 'staffBearer')
    return 'Own active MFA-verified staff identity/session only; independent management audience.';
  if (route.controller === 'DmController')
    return 'CU-DM-001–008, approved v3.5: live verified CUSTOMER session, exact request/conversation participant, both accounts eligible, no block and explicit accepted consent for message content. Workspace roles and staff grant no DM access. Creation/acceptance recheck shared active workspace; accepted continuation does not. Reopening fails closed; separately approved v3.7 platform evidence requires a concrete report case, explicit purpose, current privileged staff MFA and immutable audit.';
  if (route.controller === 'ChatController')
    return (
      {
        changePolicy:
          'Active workspace OWNER only; optimistic policy version, immutable prospective epochs and member disclosure.',
        evidence:
          'Active workspace OWNER/ADMIN; reported-message-only evidence, purpose-bound audited access.',
        decision:
          'Active workspace OWNER/ADMIN; reported-message hide/unhide/close only, optimistic version and audited decision.',
        edit: 'Own visible active text message; DB-time 15-minute window and optimistic version.',
        remove:
          'Own history-visible message; active workspace, optimistic version; tombstone only.',
      }[route.handler] ??
      'Verified ACTIVE customer and current active membership in GROUP/BUSINESS; shared epoch/admission/history evaluator; archived reads only, deleted inaccessible; no staff/DM access.'
    );
  if (route.controller === 'IdentityController')
    return 'Own verified ACTIVE customer identity/profile only.';
  if (route.controller === 'NotificationsController')
    return 'Verified ACTIVE customer, live session and recipient-owned records/preferences only; mandatory categories cannot be disabled.';
  if (
    route.controller === 'WorkspaceInvitationsController' &&
    ['inspectInvitation', 'acceptInvitation'].includes(route.handler)
  )
    return 'Verified ACTIVE customer with matching normalized email and invitation secret; pre-membership onboarding exception; active shared destination required.';
  if (['FilesController', 'TaskFilesController'].includes(route.controller))
    return 'Verified live customer/session only; current chat history epoch/admission or accepted unblocked DM participants, or task creator/admin/assignee/active collaborator. Exact immutable parent context; active parent for uploads/binding/deletion, archived readable, deleted/moderated hidden. Unbound files, upload/finalize/delete/restore are uploader-only. No staff bypass; READY-only downloads with per-chunk authorization; five/message, 25,000,000 bytes/file and 500,000,000 bytes/account. Task count and external providers remain operationally gated.';
  if (route.controller === 'PlansController')
    return ['archive', 'restore', 'remove'].includes(route.handler)
      ? 'ACTIVE workspace membership plus plan creator/OWNER/ADMIN; explicit lifecycle restore/delete exceptions.'
      : 'Any ACTIVE workspace member; active parent for writes; archived readable, deleted hidden.';
  if (route.controller === 'TasksController')
    return (
      {
        assignment:
          'Task creator/OWNER/ADMIN for initial known-unassigned assignment; OWNER/ADMIN for reassignment or unknown history.',
        status: 'Primary assignee/OWNER/ADMIN only; unassigned remains TODO.',
        collaborators:
          'Task creator/OWNER/ADMIN; direct eligible collaborator list management.',
      }[route.handler] ??
      (['update', 'remove', 'restore'].includes(route.handler)
        ? 'Task creator/OWNER/ADMIN; active workspace/plan and eligible task lifecycle.'
        : 'Any ACTIVE member of the exact workspace/plan; active parents required for creation, archived readable, deleted hidden.')
    );
  if (route.controller === 'AssistanceController')
    return (
      {
        claim:
          'ACTIVE workspace member; known never-assigned task only; single winner.',
        request: 'Current primary assignee; a different eligible helper.',
        accept: 'Intended eligible helper only.',
        decline: 'Intended helper only.',
        approve: 'Task creator/OWNER/ADMIN reviewing PENDING_APPROVAL.',
        reject:
          'Task creator/OWNER/ADMIN reviewing PENDING_APPROVAL; rejection is final.',
        cancel: 'Pending request participant, task creator, OWNER or ADMIN.',
      }[route.handler] ??
      'ACTIVE member of the exact workspace/plan/task; response contains minimized status metadata.'
    );
  if (route.controller === 'WorkspacesController')
    return (
      {
        createWorkspace:
          'Verified ACTIVE customer; shared workspace creator becomes OWNER atomically.',
        listWorkspaces:
          'Own ACTIVE memberships only; deleted workspaces excluded.',
        updateWorkspace: 'Workspace OWNER/ADMIN; ACTIVE workspace.',
        updateMemberRole: 'OWNER only; non-owner ADMIN/MEMBER targets.',
        removeMember: 'OWNER removes non-owner; ADMIN removes MEMBER only.',
        leaveWorkspace: 'Non-owner only; active shared workspace.',
        archiveWorkspace: 'OWNER only; shared workspace lifecycle.',
        restoreWorkspace:
          'OWNER with retained active membership; explicit archived/deleted restore.',
        deleteWorkspace:
          'OWNER only; shared soft deletion, never physical erasure.',
        initiateOwnershipTransfer:
          'OWNER only; eligible member recipient, explicit expiry.',
        acceptOwnershipTransfer:
          'Intended eligible member recipient; explicit consent, atomic owner change.',
        cancelOwnershipTransfer: 'Current OWNER only.',
      }[route.handler] ??
      'ACTIVE membership in the exact workspace; lifecycle eligibility and scoped reads.'
    );
  return 'Verified ACTIVE customer and exact current workspace membership; OWNER/ADMIN invitation administration unless authenticated matching-email inspect/accept. Active parent required for mutations.';
}
