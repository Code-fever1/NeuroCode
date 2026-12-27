export type EndpointSource = 'openapi' | 'express' | 'manual';

export interface ApiParameter {
  name: string;
  in: string;
  required: boolean;
  schema?: unknown;
}

export interface ApiEndpoint {
  source: EndpointSource;
  method: string;
  path: string;
  file: string;
  line: number;
  operationId?: string;
  parameters: ApiParameter[];
  requestBody?: unknown;
  responses: Record<string, unknown>;
  security: string[];
  handler?: string;
  services: string[];
  /** Why static analysis could not fully resolve this route. It is kept, not dropped. */
  unresolved?: string;
}

export const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

export function endpointSymbol(endpoint: Pick<ApiEndpoint, 'method' | 'path'>): string {
  return `${endpoint.method} ${endpoint.path}`;
}

/** `/orders/:id` and `/orders/{orderId}` describe the same route. */
export function routeShape(method: string, path: string): string {
  const shape = path.replace(/\{[^}]*\}|:[A-Za-z0-9_]+/g, '{}').replace(/\/+$/, '');
  return `${method.toUpperCase()} ${shape || '/'}`;
}
