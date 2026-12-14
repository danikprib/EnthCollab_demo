import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { API_URL } from '../../app.config';
import type { Project, ProjectStatus, ProjectVisibility } from '../../shared/models/project';
import { ProjectService, UpdateProjectPayload } from './project.service';

describe('ProjectService', () => {
  let service: ProjectService;
  let httpMock: HttpTestingController;

  const mockApiUrl = 'https://test-api.example.com';
  const baseUrl = `${mockApiUrl}/api/Projects`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ProjectService,
        { provide: API_URL, useValue: mockApiUrl },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(ProjectService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetches all projects via GET', () => {
    const mockProjects = [{ id: 1, name: 'Collab App' }] as unknown as Project[];
    let actual: Project[] | undefined;

    service.getProjects().subscribe((res) => (actual = res));

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('GET');
    req.flush(mockProjects);

    expect(actual).toEqual(mockProjects);
  });

  it('fetches a project by ID via GET', () => {
    const mockProject = { id: 5, name: 'API Gateway' } as unknown as Project;
    let actual: Project | undefined;

    service.getProjectById(5).subscribe((res) => (actual = res));

    const req = httpMock.expectOne(`${baseUrl}/5`);
    expect(req.request.method).toBe('GET');
    req.flush(mockProject);

    expect(actual).toEqual(mockProject);
  });

  it('fetches liked projects via GET', () => {
    const mockLiked = [{ id: 2, name: 'Liked Project' }] as unknown as Project[];
    let actual: Project[] | undefined;

    service.getLikedProjects().subscribe((res) => (actual = res));

    const req = httpMock.expectOne(`${baseUrl}/liked`);
    expect(req.request.method).toBe('GET');
    req.flush(mockLiked);

    expect(actual).toEqual(mockLiked);
  });

  it('fetches projects by user ID via GET', () => {
    const mockUserProjects = [{ id: 8, name: 'User Project' }] as unknown as Project[];
    let actual: Project[] | undefined;

    service.getProjectsByUser(12).subscribe((res) => (actual = res));

    const req = httpMock.expectOne(`${baseUrl}/user/12`);
    expect(req.request.method).toBe('GET');
    req.flush(mockUserProjects);

    expect(actual).toEqual(mockUserProjects);
  });

  it('creates a project via POST', () => {
    const payload = { name: 'New Project', description: 'Desc' };
    const created = { id: 20, ...payload } as unknown as Project;
    let actual: Project | undefined;

    service.createProject(payload).subscribe((res) => (actual = res));

    const req = httpMock.expectOne(baseUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);
    req.flush(created);

    expect(actual).toEqual(created);
  });

  it('updates a project via PUT', () => {
    const payload: UpdateProjectPayload = {
      name: 'Updated Name',
      description: 'Updated description',
      status: 'Active' as ProjectStatus,
      visibility: 'Public' as ProjectVisibility,
      hazard: 'None',
      tagIds: [1, 3],
    };
    const updated = { id: 7, ...payload } as unknown as Project;
    let actual: Project | undefined;

    service.updateProject(7, payload).subscribe((res) => (actual = res));

    const req = httpMock.expectOne(`${baseUrl}/7`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(payload);
    req.flush(updated);

    expect(actual).toEqual(updated);
  });

  it('deletes a project via DELETE', () => {
    let completed = false;

    service.deleteProject(7).subscribe({
      complete: () => (completed = true),
    });

    const req = httpMock.expectOne(`${baseUrl}/7`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);

    expect(completed).toBe(true);
  });

  it('likes a project via PUT with an empty body', () => {
    let completed = false;

    service.likeProject(15).subscribe({
      complete: () => (completed = true),
    });

    const req = httpMock.expectOne(`${baseUrl}/15/like`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({});
    req.flush(null);

    expect(completed).toBe(true);
  });

  it('unlikes a project via DELETE', () => {
    let completed = false;

    service.unlikeProject(15).subscribe({
      complete: () => (completed = true),
    });

    const req = httpMock.expectOne(`${baseUrl}/15/like`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);

    expect(completed).toBe(true);
  });
});
