import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { API_URL } from '../../app.config';
import type { Tag } from '../../shared/models/tag';
import { TagService } from './tag.service';

describe('TagService', () => {
  let service: TagService;
  let httpMock: HttpTestingController;

  const mockApiUrl = 'https://test-api.example.com';
  const baseUrl = `${mockApiUrl}/api/Tags`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        TagService,
        { provide: API_URL, useValue: mockApiUrl },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(TagService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetches tags via GET using injected API_URL', () => {
    const mockTags = [
      { id: 1, name: 'Angular' },
      { id: 2, name: '.NET' },
    ] as unknown as Tag[];
    let actualTags: Tag[] | undefined;

    service.getTags().subscribe((res) => {
      actualTags = res;
    });

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('GET');
    req.flush(mockTags);

    expect(actualTags).toEqual(mockTags);
  });
});
