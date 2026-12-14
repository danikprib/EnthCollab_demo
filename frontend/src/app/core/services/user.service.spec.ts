import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { API_URL } from '../../app.config';
import type { User } from '../../shared/models/user';
import { UserService } from './user.service';

describe('UserService', () => {
  let service: UserService;
  let httpMock: HttpTestingController;

  const mockApiUrl = 'https://test-api.example.com';
  const usersUrl = `${mockApiUrl}/api/Users`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        UserService,
        { provide: API_URL, useValue: mockApiUrl },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(UserService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetches a user by ID via GET using injected API_URL', () => {
    const mockUser = { id: 42, username: 'alice' } as unknown as User;
    let actualUser: User | undefined;

    service.getUser(42).subscribe((res) => {
      actualUser = res;
    });

    const req = httpMock.expectOne(`${usersUrl}/42`);
    expect(req.request.method).toBe('GET');
    req.flush(mockUser);

    expect(actualUser).toEqual(mockUser);
  });
});
