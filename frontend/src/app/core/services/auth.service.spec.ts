import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_URL } from '../../app.config';
import { AuthResponse, AuthService } from './auth.service';

function createJwt(expSecondsFromNow: number): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + expSecondsFromNow;
  const payload = btoa(JSON.stringify({ exp }));
  return `${header}.${payload}.signature`;
}

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  let navigateMock: ReturnType<typeof vi.fn>;

  const mockApiUrl = 'https://test-api.example.com';
  const baseUrl = `${mockApiUrl}/api/auth`;

  beforeEach(() => {
    localStorage.clear();
    navigateMock = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        AuthService,
        { provide: API_URL, useValue: mockApiUrl },
        { provide: Router, useValue: { navigate: navigateMock } },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('starts logged out when no session exists in localStorage', () => {
    expect(service.currentUser()).toBeNull();
    expect(service.isLoggedIn()).toBe(false);
    expect(service.getToken()).toBeNull();
    expect(service.getRefreshToken()).toBeNull();
  });

  it('restores user session from localStorage when refresh token and user exist', () => {
    const validToken = createJwt(900);
    localStorage.setItem('enthcollab_token', validToken);
    localStorage.setItem('enthcollab_refresh_token', 'refresh-token-1');
    localStorage.setItem(
      'enthcollab_user',
      JSON.stringify({ userId: 42, username: 'danii', role: 'User' }),
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        AuthService,
        { provide: API_URL, useValue: mockApiUrl },
        { provide: Router, useValue: { navigate: vi.fn() } },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    const restoredService = TestBed.inject(AuthService);
    const restoredHttpMock = TestBed.inject(HttpTestingController);

    expect(restoredService.currentUser()).toEqual({
      userId: 42,
      username: 'danii',
      role: 'User',
    });
    expect(restoredService.isLoggedIn()).toBe(true);
    expect(restoredService.getToken()).toBe(validToken);
    expect(restoredService.getRefreshToken()).toBe('refresh-token-1');

    restoredHttpMock.verify();
  });

  it('registers via POST and persists both token and refreshToken', () => {
    const validToken = createJwt(900);
    const mockResponse: AuthResponse = {
      token: validToken,
      refreshToken: 'reg-refresh-token',
      userId: 7,
      username: 'newuser',
      role: 'User',
    };

    service.register('newuser', 'new@example.com', 'Secret123!').subscribe();

    const req = httpMock.expectOne(`${baseUrl}/register`);
    expect(req.request.method).toBe('POST');
    req.flush(mockResponse);

    expect(service.currentUser()).toEqual({ userId: 7, username: 'newuser', role: 'User' });
    expect(service.isLoggedIn()).toBe(true);
    expect(service.getToken()).toBe(validToken);
    expect(service.getRefreshToken()).toBe('reg-refresh-token');
  });

  it('logs in via POST and persists both token and refreshToken', () => {
    const validToken = createJwt(900);
    const mockResponse: AuthResponse = {
      token: validToken,
      refreshToken: 'login-refresh-token',
      userId: 11,
      username: 'alice',
      role: 'User',
    };

    service.login('alice@example.com', 'Password123!').subscribe();

    const req = httpMock.expectOne(`${baseUrl}/login`);
    expect(req.request.method).toBe('POST');
    req.flush(mockResponse);

    expect(service.currentUser()).toEqual({ userId: 11, username: 'alice', role: 'User' });
    expect(service.getToken()).toBe(validToken);
    expect(service.getRefreshToken()).toBe('login-refresh-token');
  });

  it('refreshes tokens via POST /api/auth/refresh and rotates stored tokens', () => {
    const newAccessToken = createJwt(900);
    localStorage.setItem('enthcollab_token', createJwt(-10));
    localStorage.setItem('enthcollab_refresh_token', 'old-refresh-token');
    localStorage.setItem('enthcollab_user', JSON.stringify({ userId: 11, username: 'alice' }));

    let refreshedRes: AuthResponse | undefined;
    service.refreshTokens().subscribe((res) => {
      refreshedRes = res;
    });

    const req = httpMock.expectOne(`${baseUrl}/refresh`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ refreshToken: 'old-refresh-token' });

    req.flush({
      token: newAccessToken,
      refreshToken: 'new-refresh-token',
      userId: 11,
      username: 'alice',
      role: 'User',
    } satisfies AuthResponse);

    expect(refreshedRes?.token).toBe(newAccessToken);
    expect(service.getToken()).toBe(newAccessToken);
    expect(service.getRefreshToken()).toBe('new-refresh-token');
    expect(service.isLoggedIn()).toBe(true);
  });

  it('clears session when refresh endpoint rejects with 401', () => {
    localStorage.setItem('enthcollab_refresh_token', 'invalid-refresh-token');
    localStorage.setItem('enthcollab_user', JSON.stringify({ userId: 11, username: 'alice' }));

    let caught = false;
    service.refreshTokens().subscribe({
      error: () => {
        caught = true;
      },
    });

    const req = httpMock.expectOne(`${baseUrl}/refresh`);
    req.flush({ message: 'Invalid refresh token.' }, { status: 401, statusText: 'Unauthorized' });

    expect(caught).toBe(true);
    expect(service.currentUser()).toBeNull();
    expect(service.isLoggedIn()).toBe(false);
    expect(service.getRefreshToken()).toBeNull();
  });

  it('logs out by calling /api/auth/logout with refreshToken, clearing storage, and navigating to /login', () => {
    localStorage.setItem('enthcollab_token', createJwt(900));
    localStorage.setItem('enthcollab_refresh_token', 'logout-refresh-token');
    localStorage.setItem('enthcollab_user', JSON.stringify({ userId: 11, username: 'alice' }));

    service.logout();

    const req = httpMock.expectOne(`${baseUrl}/logout`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ refreshToken: 'logout-refresh-token' });
    req.flush(null);

    expect(service.currentUser()).toBeNull();
    expect(service.isLoggedIn()).toBe(false);
    expect(service.getToken()).toBeNull();
    expect(service.getRefreshToken()).toBeNull();
    expect(navigateMock).toHaveBeenCalledWith(['/login']);
  });
});
