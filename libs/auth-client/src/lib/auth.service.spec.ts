import { AuthClientService } from './auth.service';

function createStorage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial));
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key: string) => values.get(key) ?? null,
    key: (index: number) => [...values.keys()][index] ?? null,
    removeItem: (key: string) => {
      values.delete(key);
    },
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

const testSession = {
  accessToken: 'access',
  refreshToken: 'rt.business.session.secret',
  expiresInSeconds: 900,
  tokenType: 'Bearer',
  user: {
    id: 'u',
    businessId: 'b',
    email: 'e',
    displayName: 'D',
    status: 'active',
  },
  workspace: { id: 'b', slug: 'demo', name: 'Demo' },
};

describe('AuthClientService', () => {
  it('starts with no session', () => {
    expect(new AuthClientService(createStorage()).session()).toBeNull();
  });

  it('restores persisted tokens', () => {
    const storage = createStorage({
      'pos.auth.accessToken': 'access',
      'pos.auth.refreshToken': 'rt.business.session.secret',
    });

    expect(new AuthClientService(storage).session()?.accessToken).toBe(
      'access',
    );
  });

  it('persists a successful login', async () => {
    const storage = createStorage();
    const service = new AuthClientService(storage);
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => testSession,
      }) as Response;

    try {
      const session = await service.login('http://localhost:3333/api', {
        workspaceSlug: 'demo',
        email: 'e',
        password: 'p',
      });
      expect(session.workspace.slug).toBe('demo');
      expect(service.session()?.accessToken).toBe('access');
      expect(storage.getItem('pos.auth.accessToken')).toBe('access');
      expect(storage.getItem('pos.auth.refreshToken')).toBe(
        'rt.business.session.secret',
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('persists a successful PIN login', async () => {
    const storage = createStorage();
    const service = new AuthClientService(storage);
    const originalFetch = globalThis.fetch;
    const calls: string[] = [];
    globalThis.fetch = async (input: string | URL | Request) => {
      calls.push(String(input));
      return {
        ok: true,
        json: async () => testSession,
      } as Response;
    };

    try {
      const session = await service.pinLogin('/api', {
        workspaceSlug: 'demo',
        email: 'e',
        pin: '4821',
      });
      expect(session.workspace.slug).toBe('demo');
      expect(calls).toEqual(['/api/auth/pin/login']);
      expect(service.session()?.accessToken).toBe('access');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('hydrates a persisted session from /auth/me', async () => {
    const storage = createStorage({
      'pos.auth.accessToken': 'access',
      'pos.auth.refreshToken': 'rt.business.session.secret',
    });
    const service = new AuthClientService(storage);
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          user: testSession.user,
          workspace: testSession.workspace,
        }),
      }) as Response;

    try {
      const restored = await service.restore('/api');
      expect(restored?.user.displayName).toBe('D');
      expect(service.session()?.workspace.slug).toBe('demo');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('retries an authenticated request after refreshing an expired token', async () => {
    const storage = createStorage();
    const service = new AuthClientService(storage);
    const originalFetch = globalThis.fetch;
    const calls: string[] = [];

    globalThis.fetch = async (input: string | URL | Request) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith('/auth/login')) {
        return { ok: true, json: async () => testSession } as Response;
      }
      if (url.endsWith('/auth/refresh')) {
        return {
          ok: true,
          json: async () => ({
            accessToken: 'access-2',
            refreshToken: 'rt.business.session.secret-2',
            expiresInSeconds: 900,
            user: testSession.user,
          }),
        } as Response;
      }
      return calls.filter((entry) => entry.endsWith('/admin/users')).length ===
        1
        ? ({ ok: false, status: 401, json: async () => ({}) } as Response)
        : ({ ok: true, status: 200, json: async () => [] } as Response);
    };

    try {
      await service.login('/api', {
        workspaceSlug: 'demo',
        email: 'e',
        password: 'p',
      });
      const response = await service.apiFetch('/api', '/admin/users');
      expect(response.ok).toBe(true);
      expect(service.session()?.accessToken).toBe('access-2');
      expect(
        calls.filter((entry) => entry.endsWith('/admin/users')),
      ).toHaveLength(2);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('clears the session after a failed logout request', async () => {
    const storage = createStorage();
    const service = new AuthClientService(storage);
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({ ok: true, json: async () => testSession }) as Response;

    try {
      await service.login('/api', {
        workspaceSlug: 'demo',
        email: 'e',
        password: 'p',
      });
      globalThis.fetch = async () => {
        throw new Error('offline');
      };
      await expect(service.logout('/api')).rejects.toThrow('offline');
      expect(service.session()).toBeNull();
      expect(storage.getItem('pos.auth.accessToken')).toBeNull();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
