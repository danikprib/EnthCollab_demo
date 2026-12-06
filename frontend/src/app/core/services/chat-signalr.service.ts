import { inject, Injectable, OnDestroy, signal } from '@angular/core';
import * as signalR from '@microsoft/signalr';
import { Subject } from 'rxjs';
import { AuthService } from './auth.service';
import { ChatMessage } from '../../shared/models/chat';

@Injectable({ providedIn: 'root' })
export class ChatSignalrService implements OnDestroy {
  private authService = inject(AuthService);
  private hubConnection: signalR.HubConnection | null = null;

  readonly isConnected = signal<boolean>(false);
  readonly messages$ = new Subject<ChatMessage>();
  readonly chatListUpdated$ = new Subject<{ chatId: number }>();

  private getToken(): string {
    const auth = this.authService as unknown as {
      getToken?: () => string | null;
      token?: () => string | null;
    };
    return auth.getToken?.() ?? auth.token?.() ?? localStorage.getItem('token') ?? '';
  }

  async connect(): Promise<void> {
    if (this.hubConnection?.state === signalR.HubConnectionState.Connected) {
      return;
    }

    if (!this.hubConnection) {
      this.hubConnection = new signalR.HubConnectionBuilder()
        .withUrl('https://localhost:7036/hubs/collab', {
          accessTokenFactory: () => this.getToken()
        })
        .withAutomaticReconnect()
        .build();

      this.hubConnection.on('ReceiveMessage', (msg: ChatMessage) => {
        this.messages$.next(msg);
      });

      this.hubConnection.on('ChatListUpdated', (payload: { chatId: number }) => {
        this.chatListUpdated$.next(payload);
      });

      this.hubConnection.onreconnected(() => this.isConnected.set(true));
      this.hubConnection.onclose(() => this.isConnected.set(false));
    }

    if (this.hubConnection.state === signalR.HubConnectionState.Disconnected) {
      await this.hubConnection.start();
      this.isConnected.set(true);
    }
  }

  async joinChat(chatId: number): Promise<void> {
    await this.connect();
    if (this.hubConnection?.state === signalR.HubConnectionState.Connected) {
      await this.hubConnection.invoke('JoinChat', chatId);
    }
  }

  async leaveChat(chatId: number): Promise<void> {
    if (this.hubConnection?.state === signalR.HubConnectionState.Connected) {
      await this.hubConnection.invoke('LeaveChat', chatId);
    }
  }

  ngOnDestroy(): void {
    this.hubConnection?.stop();
  }
}