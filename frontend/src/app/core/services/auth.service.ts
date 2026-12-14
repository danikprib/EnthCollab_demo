import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, finalize, Observable, of, shareReplay, tap, throwError } from 'rxjs';
import { API_URL } from '../../app.config';

export interface AuthResponse {
  token: string;
  refreshToken: string;
  userId: number;
  username: string;
  role?: string;
}

export interface CurrentUser {
  userId: number;
  username: string;
  role?: string;
}

const TOKEN_KEY = 'enthcollab_token';
const REFRESH_TOKEN_KEY = 'enthcollab_refresh_token';
const USER_KEY = 'enthcollab_user';
const CLOCK_SKEW_MS = 10_000;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly apiUrl = inject(API_URL);

  private readonly baseUrl = `${this.apiUrl}/api/auth`;

  private readonly _currentUser = signal<CurrentUser | null>(this.loadUser());
  readonly currentUser = this._currentUser.asReadonly();
  readonly isLoggedIn = computed(() => this._currentUser() !== null);

  private refreshInFlight$: Observable<AuthResponse> | null = null;

  register(username: string, email: string, password: string): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.baseUrl}/register`, { username, email, password })
      .pipe(tap((res) => this.saveSession(res)));
  }

  login(email: string, password: string): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.baseUrl}/login`, { email, password })
      .pipe(tap((res) => this.saveSession(res)));
  }

  refreshTokens(): Observable<AuthResponse> {
    if (this.refreshInFlight$) {
      return this.refreshInFlight$;
    }

    const refreshToken = this.getRefreshToken();
    if (!refreshToken) {
      this.forceLocalLogout(false);
      return throwError(() => new Error('No refresh token available'));
    }

    const request$ = this.http.post<AuthResponse>(`${this.baseUrl}/refresh`, { refreshToken }).pipe(
      tap((res) => this.saveSession(res)),
      catchError((err) => {
        this.forceLocalLogout(false);
        return throwError(() => err);
      }),
      finalize(() => {
        this.refreshInFlight$ = null;
      }),
      shareReplay(1),
    );

    this.refreshInFlight$ = request$;
    return request$;
  }

  logout(): void {
    const refreshToken = this.getRefreshToken();
    this.forceLocalLogout(true);

    if (refreshToken) {
      this.http
        .post<void>(`${this.baseUrl}/logout`, { refreshToken })
        .pipe(catchError(() => of(undefined)))
        .subscribe();
    }
  }

  getToken(): string | null {
    const token = this.readStorage(TOKEN_KEY);
    if (!token) {
      return null;
    }

    if (this.isTokenExpired(token)) {
      return null;
    }

    return token;
  }

  getRefreshToken(): string | null {
    return this.readStorage(REFRESH_TOKEN_KEY);
  }

  hasExpiredAccessToken(): boolean {
    const token = this.readStorage(TOKEN_KEY);
    return Boolean(token && this.isTokenExpired(token));
  }

  isTokenExpired(token: string, nowMs: number = Date.now()): boolean {
    try {
      const parts = token.split('.');
      if (parts.length !== 3 || !parts[1]) {
        return true;
      }

      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const payload = JSON.parse(atob(padded)) as { exp?: unknown };

      if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
        return true;
      }

      return payload.exp * 1000 <= nowMs + CLOCK_SKEW_MS;
    } catch {
      return true;
    }
  }

  updateCurrentUserUsername(username: string): void {
    const current = this._currentUser();
    if (!current) {
      return;
    }

    const updated: CurrentUser = { ...current, username };
    this._currentUser.set(updated);

    if (this.readStorage(REFRESH_TOKEN_KEY) || this.readStorage(TOKEN_KEY)) {
      this.writeStorage(USER_KEY, JSON.stringify(updated));
    }
  }

  private saveSession(res: AuthResponse): void {
    const user: CurrentUser = {
      userId: res.userId,
      username: res.username,
      role: res.role,
    };
    this.writeStorage(TOKEN_KEY, res.token);
    if (res.refreshToken) {
      this.writeStorage(REFRESH_TOKEN_KEY, res.refreshToken);
    }
    this.writeStorage(USER_KEY, JSON.stringify(user));
    this._currentUser.set(user);
  }

  private forceLocalLogout(navigateToLogin: boolean): void {
    this.clearSession();
    this._currentUser.set(null);
    if (navigateToLogin) {
      void this.router.navigate(['/login']);
    }
  }

  private clearSession(): void {
    this.removeStorage(TOKEN_KEY);
    this.removeStorage(REFRESH_TOKEN_KEY);
    this.removeStorage(USER_KEY);
  }

  private loadUser(): CurrentUser | null {
    const refreshToken = this.readStorage(REFRESH_TOKEN_KEY);
    const raw = this.readStorage(USER_KEY);

    if (!refreshToken || !raw) {
      this.clearSession();
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<CurrentUser>;
      if (typeof parsed.userId !== 'number' || typeof parsed.username !== 'string') {
        this.clearSession();
        return null;
      }
      return {
        userId: parsed.userId,
        username: parsed.username,
        role: typeof parsed.role === 'string' ? parsed.role : undefined,
      };
    } catch {
      this.clearSession();
      return null;
    }
  }

  private readStorage(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private writeStorage(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch { 
      // handled upstream
    }
  }

  private removeStorage(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // handled upstream
    }
  }
}
