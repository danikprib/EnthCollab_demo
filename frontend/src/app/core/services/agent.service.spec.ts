import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { API_URL } from '../../app.config';
import type {
  AgentChatRequestDto,
  AgentMessageDto,
  AgentStructuredReplyDto,
  ProjectDraftState,
} from '../../shared/models/agent';
import { AgentService } from './agent.service';

describe('AgentService', () => {
  let service: AgentService;
  let httpMock: HttpTestingController;

  const mockApiUrl = 'https://test-api.example.com';
  const baseUrl = `${mockApiUrl}/api/Agent`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        AgentService,
        { provide: API_URL, useValue: mockApiUrl },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(AgentService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetches the current conversation via GET using injected API_URL', () => {
    const mockMessages = [
      { id: '1', role: 'assistant', content: 'Hi!' },
    ] as unknown as AgentMessageDto[];
    let actualMessages: AgentMessageDto[] | undefined;

    service.getCurrentConversation().subscribe((res) => {
      actualMessages = res;
    });

    const req = httpMock.expectOne(`${baseUrl}/current`);
    expect(req.request.method).toBe('GET');
    req.flush(mockMessages);

    expect(actualMessages).toEqual(mockMessages);
  });

  it('sends a chat message via POST using injected API_URL and returns the structured reply', () => {
    const payload = { message: 'Create a project draft' } as unknown as AgentChatRequestDto;
    const mockReply = { reply: 'Draft ready' } as unknown as AgentStructuredReplyDto;
    let actualReply: AgentStructuredReplyDto | undefined;

    service.sendMessage(payload).subscribe((res) => {
      actualReply = res;
    });

    const req = httpMock.expectOne(`${baseUrl}/chat`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);
    req.flush(mockReply);

    expect(actualReply).toEqual(mockReply);
  });

  it('clears the current conversation via DELETE using injected API_URL', () => {
    let completed = false;

    service.clearCurrentConversation().subscribe({
      complete: () => {
        completed = true;
      },
    });

    const req = httpMock.expectOne(`${baseUrl}/current`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);

    expect(completed).toBe(true);
  });

  it('stores and consumes a pending draft once, resetting pendingDraft to null', () => {
    const draft = { title: 'New Collab Project' } as unknown as ProjectDraftState;

    expect(service.pendingDraft()).toBeNull();

    service.setPendingDraft(draft);
    expect(service.pendingDraft()).toEqual(draft);

    const consumed = service.consumePendingDraft();
    expect(consumed).toEqual(draft);
    expect(service.pendingDraft()).toBeNull();
    expect(service.consumePendingDraft()).toBeNull();
  });
});
