// Shared fixtures for route tests. Ids are real UUIDs because the routes
// reject anything else before touching the database.
export const IDS = {
  admin: '00000000-0000-4000-8000-000000000001',
  admin2: '00000000-0000-4000-8000-000000000002',
  student: '00000000-0000-4000-8000-000000000003',
  student2: '00000000-0000-4000-8000-000000000004',
  course: '10000000-0000-4000-8000-000000000001',
  material: '20000000-0000-4000-8000-000000000001',
} as const;

export const adminUser = {
  id: IDS.admin,
  email: 'admin@neei.online',
  role: 'ADMIN' as const,
  createdAt: new Date('2026-01-01T00:00:00Z'),
};

export const studentUser = {
  id: IDS.student,
  email: 'a12345@ualg.pt',
  role: 'STUDENT' as const,
  createdAt: new Date('2026-02-01T00:00:00Z'),
};

export function jsonRequest(
  body: unknown,
  { method = 'POST', url = 'http://localhost/api', raw = false } = {}
): Request {
  return new Request(url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: raw ? String(body) : JSON.stringify(body),
  });
}

export function params<T>(value: T) {
  return { params: Promise.resolve(value) };
}
