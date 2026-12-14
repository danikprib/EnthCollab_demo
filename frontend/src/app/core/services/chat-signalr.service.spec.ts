import { TestBed } from '@angular/core/testing';
import * as signalR from '@microsoft/signalr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HUB_URL } from '../../app.config';
import type { ChatMessage } from '../../shared/models/chat';
import { AuthService } from './auth.service';
import { ChatSignalrService } from './chat-signalr.service';

type EventHandler = (...args: unknown[]) => void;

class FakeHubConnection {
  state: signalR.HubConnectionState = signalR.HubConnectionState.Disconnected;
  readonly handlers = new Map<string, EventHandler>();
  private reconnectedHandler: EventHandler | null = null;
  private closeHandler: EventHandler | null = null;

  start = vi.fn(async () => {
    this.state = signalR.HubConnectionState.Connected;
  });

  stop = vi.fn(async () => {
    this.state = signalR.HubConnectionState.Disconnected;
  });

  invoke = vi.fn(async () => undefined);

  on(methodName: string, callback: EventHandler): void {
    this.handlers.set(methodName, callback);
  }

  onreconnected(callback: EventHandler): void {
    this.reconnectedHandler = callback;
  }

  onclose(callback: EventHandler): void {
    this.closeHandler = callback;
  }

  emitEvent(methodName: string, payload: unknown): void {
    this.handlers.get(methodName)?.(payload);
  }

  triggerReconnected(): void {
    this.reconnectedHandler?.();
  }

  triggerClose(): void {
    this.closeHandler?.();
  }
}

const builderMocks = vi.hoisted(() => ({
  withUrlMock: vi.fn(),
  withAutomaticReconnectMock: vi.fn(),
  buildMock: vi.fn(),
  lastUrl: '',
  lastOptions: undefined as signalR.IHttpConnectionOptions | undefined,
  lastConnection: null as FakeHubConnection | null,
}));

vi.mock('@microsoft/signalr', async (importOriginal) => {
  const actual = await importOriginal<typeof signalR>();

  class MockHubConnectionBuilder {
    withUrl(url: string, options?: signalR.IHttpConnectionOptions) {
      builderMocks.lastUrl = url;
      builderMocks.lastOptions = options;
      builderMocks.withUrlMock(url, options);
      return this;
    }

    withAutomaticReconnect() {
      builderMocks.withAutomaticReconnectMock();
      return this;
    }

    build() {
      const conn = new FakeHubConnection();
      builderMocks.lastConnection = conn;
      builderMocks.buildMock(conn);
      return conn;
    }
  }

  return {
    ...actual,
    HubConnectionBuilder: MockHubConnectionBuilder,
  };
});

describe('ChatSignalrService', () => {
  let service: ChatSignalrService;
  let getTokenMock: ReturnType<typeof vi.fn>;
  const mockHubUrl = 'https://test-api.example.com/hubs/collab';

  beforeEach(() => {
    vi.clearAllMocks();
    builderMocks.lastUrl = '';
    builderMocks.lastOptions = undefined;
    builderMocks.lastConnection = null;

    getTokenMock = vi.fn<() => string | null>(() => 'jwt-token-123');

    TestBed.configureTestingModule({
      providers: [
        ChatSignalrService,
        { provide: HUB_URL, useValue: mockHubUrl },
        { provide: AuthService, useValue: { getToken: getTokenMock } },
      ],
    });

    service = TestBed.inject(ChatSignalrService);
  });

  afterEach(() => {
    service.ngOnDestroy();
  });

  it('starts disconnected with empty event streams', () => {
    expect(service.isConnected()).toBe(false);
  });

  it('builds hub connection using injected HUB_URL and starts it', async () => {
    await service.connect();

    expect(builderMocks.lastUrl).toBe(mockHubUrl);
    expect(builderMocks.withAutomaticReconnectMock).toHaveBeenCalledTimes(1);
    expect(builderMocks.lastConnection?.start).toHaveBeenCalledTimes(1);
    expect(service.isConnected()).toBe(true);
    expect(builderMocks.lastOptions?.accessTokenFactory?.()).toBe('jwt-token-123');
  });

  it('does not start again if already connected', async () => {
    await service.connect();
    await service.connect();

    expect(builderMocks.lastConnection?.start).toHaveBeenCalledTimes(1);
  });

  it('emits ReceiveMessage and ChatListUpdated payloads on hub events', async () => {
    const receivedMessages: ChatMessage[] = [];
    const receivedUpdates: Array<{ chatId: number }> = [];

    service.messages$.subscribe((m) => receivedMessages.push(m));
    service.chatListUpdated$.subscribe((u) => receivedUpdates.push(u));

    await service.connect();

    const sampleMsg = { id: 1, chatId: 10, body: 'Hello!' } as unknown as ChatMessage;
    builderMocks.lastConnection?.emitEvent('ReceiveMessage', sampleMsg);
    builderMocks.lastConnection?.emitEvent('ChatListUpdated', { chatId: 10 });

    expect(receivedMessages).toEqual([sampleMsg]);
    expect(receivedUpdates).toEqual([{ chatId: 10 }]);
  });

  it('updates isConnected on reconnect and close events', async () => {
    await service.connect();
    expect(service.isConnected()).toBe(true);

    builderMocks.lastConnection?.triggerClose();
    expect(service.isConnected()).toBe(false);

    builderMocks.lastConnection?.triggerReconnected();
    expect(service.isConnected()).toBe(true);
  });

  it('connects and invokes JoinChat with chatId, and invokes LeaveChat when connected', async () => {
    await service.joinChat(99);
    expect(builderMocks.lastConnection?.start).toHaveBeenCalledTimes(1);
    expect(builderMocks.lastConnection?.invoke).toHaveBeenCalledWith('JoinChat', 99);

    await service.leaveChat(99);
    expect(builderMocks.lastConnection?.invoke).toHaveBeenCalledWith('LeaveChat', 99);
  });

  it('stops the hub connection on destroy', async () => {
    await service.connect();
    service.ngOnDestroy();

    expect(builderMocks.lastConnection?.stop).toHaveBeenCalledTimes(1);
  });
});
