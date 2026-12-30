import { getMetadataStorage } from 'class-validator';
import { controllerRoutes, authorization } from './routes.mjs';
export function normalizeDocument(document, app) {
  const routes = controllerRoutes(app);
  for (const schema of Object.values(document.components.schemas ?? {})) {
    if (schema.properties || schema.type === 'object')
      schema.additionalProperties = false;
    for (const field of Object.values(schema.properties ?? {}))
      if (field.nullable && field.enum && !field.enum.includes(null))
        field.enum.push(null);
  }
  for (const route of routes)
    for (const input of route.inputs.filter(
      (i) => [3, 4].includes(i.kind) && i.type,
    )) {
      const schema = document.components.schemas[input.type.name];
      if (!schema) continue;
      for (const m of getMetadataStorage().getTargetValidationMetadatas(
        input.type,
        '',
        false,
        false,
      )) {
        const property = schema.properties?.[m.propertyName];
        if (!property) continue;
        const field = m.each ? (property.items ??= {}) : property;
        if (m.name === 'isInt') field.type = 'integer';
        if (m.name === 'isString') field.type = 'string';
        if (m.name === 'isBoolean') field.type = 'boolean';
        if (m.name === 'isUUID' || m.name === 'isUuid') field.format = 'uuid';
        if (m.name === 'isEmail') field.format = 'email';
        if (m.name === 'arrayUnique') property.uniqueItems = true;
        for (const [validator, key] of Object.entries({
          minLength: 'minLength',
          maxLength: 'maxLength',
          min: 'minimum',
          max: 'maximum',
        }))
          if (m.name === validator) field[key] = m.constraints[0];
        if (m.name === 'matches') field.pattern = m.constraints[0].source;
        if (m.name === 'isIn') field.enum = [...m.constraints[0]];
        if (m.name === 'isNotIn') field.not = { enum: m.constraints[0] };
        if (m.name === 'isLocale')
          field.description =
            'Server-validated locale identifier; nullable when explicitly declared.';
        if (m.name === 'isTimeZone')
          field.description =
            'Server-validated IANA time-zone identifier; nullable when explicitly declared.';
      }
    }
  for (const name of [
    'WorkspaceInvitationInput',
    'TransferInput',
    'StaffInvitationInput',
  ]) {
    const field = document.components.schemas[name]?.properties.expiresAt;
    if (field) {
      delete field.format;
      field.description =
        'Explicit future ISO 8601 date or date-time, validated and converted by the server. Prefer a timezone-bearing date-time. No default duration is implied.';
    }
  }
  for (const [name, count] of Object.entries({
    UpdateWorkspaceInput: 1,
    PreferencesInput: 1,
    UpdatePlanInput: 2,
  }))
    if (document.components.schemas[name])
      document.components.schemas[name].minProperties = count;
  for (const [path, methods] of Object.entries(document.paths))
    for (const [method, op] of Object.entries(methods)) {
      const route = routes.find((r) => r.path === path && r.method === method);
      if (!route)
        throw new Error(
          `Swagger route absent from controllers: ${method} ${path}`,
        );
      const schemes = (op.security ?? []).flatMap((s) => Object.keys(s));
      if (route.scheme ? !schemes.includes(route.scheme) : schemes.length)
        throw new Error(`Guard/security metadata mismatch: ${method} ${path}`);
      op.security = route.scheme ? [{ [route.scheme]: [] }] : [];
      op['x-authorization'] = authorization(route);
      op['x-controller'] = route.controller;
      op['x-handler'] = route.handler;
      if (route.permissions.length)
        op['x-management-permissions'] = route.permissions;
      op.description = [op.description, op['x-authorization']]
        .filter(Boolean)
        .join('\n\n');
      for (const parameter of op.parameters ?? []) {
        if (parameter.in === 'path') {
          const arg = route.inputs.find(
            (a) => a.kind === 5 && a.name === parameter.name,
          );
          parameter.required = true;
          if (
            arg?.pipes.some(
              (p) =>
                p.constructor?.name === 'ParseUUIDPipe' ||
                p.name === 'ParseUUIDPipe',
            )
          )
            parameter.schema = { type: 'string', format: 'uuid' };
        }
        if (parameter.in === 'query' && parameter.name === 'limit')
          parameter.schema = {
            ...parameter.schema,
            type: 'integer',
            minimum: 1,
            maximum: 100,
            default: path.includes('/chat') || path.includes('/dm') ? 30 : 20,
          };
      }
      if (op.requestBody) {
        const ref = op.requestBody.content?.['application/json']?.schema?.$ref;
        const schema = ref
          ? document.components.schemas[ref.split('/').at(-1)]
          : null;
        if (schema)
          op.requestBody.required =
            !!schema.required?.length || !!schema.minProperties;
      }
      if (!op.responses[String(route.status)])
        throw new Error(`Success status mismatch: ${method} ${path}`);
      for (const response of Object.values(op.responses))
        response.headers = {
          ...response.headers,
          'x-request-id': {
            description: 'Server-generated correlation UUID',
            schema: { type: 'string', format: 'uuid' },
          },
        };
      if (path.startsWith('/api/v1/me/privacy/'))
        for (const response of Object.values(op.responses))
          response.headers['Cache-Control'] = {
            schema: { type: 'string', enum: ['no-store'] },
            description: 'No storage of privacy intake responses',
          };
      if (document.components.schemas.ApiErrorResponse)
        op.responses.default = {
          description:
            'Other failures use the same safe HTTP_<status> envelope; status-specific responses above remain authoritative.',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ApiErrorResponse' },
            },
          },
          headers: {
            'x-request-id': { schema: { type: 'string', format: 'uuid' } },
          },
        };
      if (op.parameters?.some((p) => p.in === 'query' && p.name === 'cursor'))
        op.description +=
          '\n\nAscending UUID keyset cursor; limit 20 by default (1–100), response {items,nextCursor}. Staff invitation listing is separately documented as a bounded array.';
      if (
        (op.requestBody &&
          JSON.stringify(op.requestBody).includes('VersionInput')) ||
        (op.requestBody &&
          route.inputs.some(
            (a) =>
              a.kind === 3 &&
              [
                'UpdatePlanInput',
                'AssignmentInput',
                'StatusInput',
                'CollaboratorsInput',
                'RequestHelpInput',
                'ReviewInput',
              ].includes(a.type?.name),
          ))
      )
        op.description +=
          '\n\nRequires the current resource version. A stale task/plan/request version returns 409; refetch before retrying. No-op requests retain existing timestamps/version where permitted.';
    }
  return document;
}
