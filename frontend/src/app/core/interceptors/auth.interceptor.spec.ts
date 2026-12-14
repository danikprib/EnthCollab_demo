import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../services/auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let getTokenMock: ReturnType<typeof vi.fn>;
  let getRefreshTokenMock: ReturnType<typeof vi.fn>;
  let refreshTokensMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    getTokenMock = vi.fn<() => string | null>(() => null);
    getRefreshTokenMock = vi.fn<() => string | null>(() => null);
    refreshTokensMock = vi.fn(() =>
      of({
        token: 'refreshed-jwt-token',
        refreshToken: 'new-refresh-token',
        userId: 1,
        username: 'alice',
      }),
    );

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            getToken: getTokenMock,
            getRefreshToken: getRefreshTokenMock,
            refreshTokens: refreshTokensMock,
          },
        },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('adds an Authorization Bearer header when a token is present', () => {
    getTokenMock.mockReturnValue('sample-jwt-token');

    http.get('/api/projects').subscribe();

    const req = httpMock.expectOne('/api/projects');
    expect(req.request.headers.get('Authorization')).toBe('Bearer sample-jwt-token');
    expect(getTokenMock).toHaveBeenCalledTimes(1);

    req.flush([]);
  });

  it('leaves the request unchanged when no token is present', () => {
    getTokenMock.mockReturnValue(null);

    http.get('/api/projects').subscribe();

    const req = httpMock.expectOne('/api/projects');
    expect(req.request.headers.has('Authorization')).toBe(false);
    expect(getTokenMock).toHaveBeenCalledTimes(1);

    req.flush([]);
  });

  it('leaves the request unchanged when the token is an empty string', () => {
    getTokenMock.mockReturnValue('');

    http.get('/api/projects').subscribe();

    const req = httpMock.expectOne('/api/projects');
    expect(req.request.headers.has('Authorization')).toBe(false);

    req.flush([]);
  });

  it('refreshes tokens and retries the original request on a 401 response', () => {
    getTokenMock.mockReturnValue('expired-jwt-token');
    getRefreshTokenMock.mockReturnValue('valid-refresh-token');

    let result: unknown;
    http.get('/api/projects').subscribe((res) => {
      result = res;
    });

    const firstReq = httpMock.expectOne('/api/projects');
    expect(firstReq.request.headers.get('Authorization')).toBe('Bearer expired-jwt-token');
    firstReq.flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    expect(refreshTokensMock).toHaveBeenCalledTimes(1);

    const retryReq = httpMock.expectOne('/api/projects');
    expect(retryReq.request.headers.get('Authorization')).toBe('Bearer refreshed-jwt-token');
    retryReq.flush([{ id: 1 }]);

    expect(result).toEqual([{ id: 1 }]);
  });

  it('does not attempt token refresh on 401 for auth endpoints', () => {
    getRefreshTokenMock.mockReturnValue('valid-refresh-token');
    refreshTokensMock.mockReturnValue(throwError(() => new Error('Should not be called')));

    let statusError: number | undefined;
    http.post('/api/auth/login', { email: 'a@b.com', password: 'pw' }).subscribe({
      error: (err) => {
        statusError = err.status;
      },
    });

    const req = httpMock.expectOne('/api/auth/login');
    req.flush({ message: 'Invalid credentials' }, { status: 401, statusText: 'Unauthorized' });

    expect(statusError).toBe(401);
    expect(refreshTokensMock).not.toHaveBeenCalled();
  });
});
