import { Injectable, signal } from '@angular/core';

const ACCESS_TOKEN_KEY = 'pos.auth.accessToken';
const REFRESH_TOKEN_KEY = 'pos.auth.refreshToken';

export interface AuthUser {
  id: string;
  businessId: string;
  email: string;
  displayName: string;
  status: string;
}

export interface WorkspaceInfo {
  id: string;
  slug: string;
  name: string;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  user: AuthUser;
  workspace: WorkspaceInfo;
}

interface MeResponse {
  user: AuthUser;
  workspace: WorkspaceInfo;
}

interface RefreshResponse {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  user: AuthUser;
}

export interface LoginRequest {
  workspaceSlug: string;
  email: string;
  password: string;
}

export interface PinLoginRequest {
  workspaceSlug: string;
  email: string;
  pin: string;
}

export function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function stored(storage: Storage | null, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function persist(
  storage: Storage | null,
  key: string,
  value: string | null,
): void {
  try {
    if (!storage) return;
    if (value) storage.setItem(key, value);
    else storage.removeItem(key);
  } catch {
    // Storage may be unavailable; session still works for the current tab.
  }
}

/**
 * Angular client for the tenant-scoped auth API. Auth state is exposed as a
 * signal so each shell can react to login/logout without duplicating session
 * handling. Storage is injectable through the constructor so tests can run
 * without a browser and kiosks can supply an alternative store.
 */
@Injectable({
  providedIn: 'root',
  useFactory: () => new AuthClientService(browserStorage()),
})
export class AuthClientService {
  private readonly sessionState = signal<Session | null>(null);

  readonly session = this.sessionState.asReadonly();

  constructor(private readonly storage: Storage | null = browserStorage()) {
    const accessToken = stored(this.storage, ACCESS_TOKEN_KEY);
    const refreshToken = stored(this.storage, REFRESH_TOKEN_KEY);
    if (accessToken && refreshToken) {
      this.sessionState.set({
        accessToken,
        refreshToken,
        expiresInSeconds: 0,
        user: {
          id: '',
          businessId: '',
          email: '',
          displayName: '',
          status: 'active',
        },
        workspace: { id: '', slug: '', name: '' },
      });
    }
  }

  async login(apiBaseUrl: string, request: LoginRequest): Promise<Session> {
    const response = await fetch(`${apiBaseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      throw await this.errorFrom(response, 'LOGIN_FAILED');
    }

    const session = (await response.json()) as Session;
    this.setSession(session);
    return session;
  }

  async pinLogin(
    apiBaseUrl: string,
    request: PinLoginRequest,
  ): Promise<Session> {
    const response = await fetch(`${apiBaseUrl}/auth/pin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      throw await this.errorFrom(response, 'PIN_LOGIN_FAILED');
    }

    const session = (await response.json()) as Session;
    this.setSession(session);
    return session;
  }

  async setPin(
    apiBaseUrl: string,
    input: { currentPassword: string; pin: string },
  ): Promise<void> {
    const response = await this.apiFetch(apiBaseUrl, '/auth/pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!response.ok) throw await this.errorFrom(response, 'SET_PIN_FAILED');
  }

  async clearPin(apiBaseUrl: string, currentPassword: string): Promise<void> {
    const response = await this.apiFetch(apiBaseUrl, '/auth/pin', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword }),
    });
    if (!response.ok) throw await this.errorFrom(response, 'CLEAR_PIN_FAILED');
  }

  async logout(apiBaseUrl: string): Promise<void> {
    const session = this.sessionState();
    if (!session) return;

    try {
      await fetch(`${apiBaseUrl}/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: session.refreshToken }),
      });
    } finally {
      this.setSession(null);
    }
  }

  /**
   * Rehydrates a persisted session by calling /auth/me. If the access token
   * expired, the stored refresh token is rotated once before retrying.
   */
  async restore(apiBaseUrl: string): Promise<Session | null> {
    const current = this.sessionState();
    if (!current) return null;
    if (current.user.id && current.workspace.id) return current;

    const me = await this.fetchMe(apiBaseUrl, current.accessToken);
    if (me) {
      const restored = { ...current, ...me };
      this.setSession(restored);
      return restored;
    }

    const refreshed = await this.refresh(apiBaseUrl, current.refreshToken);
    if (refreshed) {
      const meAfterRefresh = await this.fetchMe(
        apiBaseUrl,
        refreshed.accessToken,
      );
      if (meAfterRefresh) {
        const restored = { ...current, ...refreshed, ...meAfterRefresh };
        this.setSession(restored);
        return restored;
      }
    }

    this.clear();
    return null;
  }

  /**
   * Sends an authenticated API request, rotating the refresh token once on a
   * 401. Callers handle the returned response (including error envelopes).
   */
  async apiFetch(
    apiBaseUrl: string,
    path: string,
    init: RequestInit = {},
  ): Promise<Response> {
    const current = this.sessionState();
    if (!current) throw new Error('NOT_AUTHENTICATED');

    const send = (token: string): Promise<Response> =>
      fetch(`${apiBaseUrl}${path}`, {
        ...init,
        headers: {
          ...(init.headers ?? {}),
          Authorization: `Bearer ${token}`,
        },
      });

    let response = await send(current.accessToken);
    if (response.status === 401 && current.refreshToken) {
      const refreshed = await this.refresh(apiBaseUrl, current.refreshToken);
      if (refreshed) {
        this.setSession({ ...current, ...refreshed });
        response = await send(refreshed.accessToken);
      }
    }
    return response;
  }

  clear(): void {
    this.setSession(null);
  }

  private async fetchMe(
    apiBaseUrl: string,
    accessToken: string,
  ): Promise<MeResponse | null> {
    try {
      const response = await fetch(`${apiBaseUrl}/auth/me`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) return null;
      return (await response.json()) as MeResponse;
    } catch {
      return null;
    }
  }

  private async refresh(
    apiBaseUrl: string,
    refreshToken: string,
  ): Promise<RefreshResponse | null> {
    try {
      const response = await fetch(`${apiBaseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) return null;
      return (await response.json()) as RefreshResponse;
    } catch {
      return null;
    }
  }

  private setSession(session: Session | null): void {
    this.sessionState.set(session);
    persist(this.storage, ACCESS_TOKEN_KEY, session?.accessToken ?? null);
    persist(this.storage, REFRESH_TOKEN_KEY, session?.refreshToken ?? null);
  }

  private async errorFrom(
    response: Response,
    fallback: string,
  ): Promise<Error> {
    try {
      const body = (await response.json()) as { message?: string | string[] };
      const message = Array.isArray(body.message)
        ? body.message[0]
        : body.message;
      return new Error(message || fallback);
    } catch {
      return new Error(fallback);
    }
  }
}
