type D1BindValue = string | number | null | ArrayBuffer | ArrayBufferView;
interface D1Result<T = unknown> { results: T[]; success: boolean; meta: Record<string, unknown>; }
interface D1PreparedStatement {
  bind(...values: D1BindValue[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(columnName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}
interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}
interface R2ObjectBody {
  body: ReadableStream<Uint8Array>;
  httpEtag: string;
  text(): Promise<string>;
  writeHttpMetadata(headers: Headers): void;
}
interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  put(key: string, value: ReadableStream | string | ArrayBuffer, options?: { httpMetadata?: { contentType?: string; cacheControl?: string } }): Promise<unknown>;
  delete(key: string): Promise<void>;
}
interface Fetcher { fetch(request: Request): Promise<Response>; }

declare module "cloudflare:workers" {
  export const env: Record<string, unknown>;
}
