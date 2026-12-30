import SwaggerParser from '@apidevtools/swagger-parser';
const methods = new Set([
  'get',
  'post',
  'patch',
  'put',
  'delete',
  'options',
  'head',
]);
export async function draftReconciliation(document) {
  const result = [];
  for (const file of [
    'openapi-integration-baseline.yaml',
    'communications-openapi-addon.yaml',
  ]) {
    const draft = await SwaggerParser.parse('docs/contracts/' + file),
      rows = [];
    for (const [original, operations] of Object.entries(draft.paths ?? {}))
      for (const [method, operation] of Object.entries(operations)) {
        if (!methods.has(method)) continue;
        const path = original.startsWith('/api/v1')
          ? original
          : '/api/v1' + original;
        const current = document.paths[path]?.[method];
        rows.push({
          method,
          path,
          implemented: !!current,
          draftSuccess: Object.keys(operation.responses ?? {}).filter((n) =>
            n.startsWith('2'),
          ),
          implementedSuccess: current
            ? Object.keys(current.responses).filter((n) => n.startsWith('2'))
            : [],
          draftHasRequestSchema: !!operation.requestBody?.content,
          draftHasSuccessSchema: Object.entries(operation.responses ?? {})
            .filter(([n]) => n.startsWith('2'))
            .some(([, r]) => !!r.content),
          currentOperationId: current?.operationId ?? null,
        });
      }
    result.push({
      source: 'docs/contracts/' + file,
      status: 'historical/planned draft; never a deployed API assertion',
      operations: rows.length,
      implementedMatches: rows.filter((r) => r.implemented).length,
      unimplementedReferences: rows.filter((r) => !r.implemented).length,
      rows,
    });
  }
  return result;
}
