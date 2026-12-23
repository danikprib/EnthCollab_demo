import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { LucideArrowLeft, LucideSend } from '@lucide/angular';
import { ChatDetail, ChatMessage, ChatUser } from '../../shared/models/chat';
import { ChatSignalrService } from '../../core/services/chat-signalr.service';
import { AuthService } from '../../core/services/auth.service';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-chat',
  imports: [CommonModule, DatePipe, FormsModule, RouterLink, LucideArrowLeft, LucideSend],
  templateUrl: './chat.html',
  styleUrl: './chat.css',
})
export class Chat implements OnInit, OnDestroy {

  private readonly apiBaseUrl = environment.apiUrl.replace(/\/+$/, '');
  private route = inject(ActivatedRoute);
  private http = inject(HttpClient);
  private chatSignalr = inject(ChatSignalrService);
  private authService = inject(AuthService);

  readonly maxMessageLength = 1000;
  readonly chatId = signal<number | null>(null);
  readonly otherUser = signal<ChatUser | null>(null);
  readonly messages = signal<ChatMessage[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly isSending = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  readonly draftMessage = signal<string>('');
  readonly remainingChars = computed<number>(
    () => this.maxMessageLength - this.draftMessage().length,
  );

  private routeSub?: Subscription;
  private msgSub?: Subscription;
  private activeJoinedChatId: number | null = null;

  readonly currentUserId = computed<number | undefined>(() => {
    const user = this.authService.currentUser?.() as
      { userId?: number; id?: number } | null | undefined;
    return user?.userId ?? user?.id;
  });

  ngOnInit(): void {
    this.msgSub = this.chatSignalr.messages$.subscribe((msg) => {
      if (msg.chatId === this.chatId()) {
        this.messages.update((current) =>
          current.some((m) => m.id === msg.id) ? current : [...current, msg],
        );
      }
    });

    this.routeSub = this.route.paramMap.subscribe(async (params) => {
      if (this.activeJoinedChatId !== null) {
        await this.chatSignalr.leaveChat(this.activeJoinedChatId);
        this.activeJoinedChatId = null;
      }

      const id = Number(params.get('id'));
      if (!Number.isInteger(id) || id <= 0) {
        this.errorMessage.set('Invalid chat ID.');
        this.isLoading.set(false);
        return;
      }

      this.chatId.set(id);
      this.loadChat(id);

      try {
        await this.chatSignalr.joinChat(id);
        this.activeJoinedChatId = id;
      } catch (err) {
        console.error('Failed to join SignalR chat group:', err);
      }
    });
  }

  private loadChat(id: number): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.http.get<ChatDetail>(`${this.apiBaseUrl}/api/chats/${id}`).subscribe({
      next: (detail) => {
        this.otherUser.set(detail.otherUser);
        this.messages.set(detail.messages ?? []);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Failed to load chat:', err);
        if (err?.status === 403) {
          this.errorMessage.set('You do not have permission to access this chat.');
        } else if (err?.status === 404) {
          this.errorMessage.set('Chat not found.');
        } else {
          this.errorMessage.set(err?.error?.message ?? 'Failed to load chat.');
        }
        this.isLoading.set(false);
      },
    });
  }

  sendMessage(): void {
    const id = this.chatId();
    const content = this.draftMessage().trim();
    if (!id || !content || content.length > this.maxMessageLength || this.isSending()) {
      return;
    }

    this.isSending.set(true);
    this.errorMessage.set(null);

    this.http
      .post<ChatMessage>(`${this.apiBaseUrl}/api/chats/${id}/messages`, { content })
      .subscribe({
        next: (saved) => {
          this.draftMessage.set('');
          this.isSending.set(false);
          this.messages.update((current) =>
            current.some((m) => m.id === saved.id) ? current : [...current, saved],
          );
        },
        error: (err) => {
          console.error('Failed to send message:', err);
          this.isSending.set(false);
          this.errorMessage.set(err?.error?.message ?? 'Failed to send message.');
        },
      });
  }

  ngOnDestroy(): void {
    this.msgSub?.unsubscribe();
    this.routeSub?.unsubscribe();
    if (this.activeJoinedChatId !== null) {
      this.chatSignalr.leaveChat(this.activeJoinedChatId).catch(() => {});
    }
  }
}
