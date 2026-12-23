import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { LucideMessageSquare, LucideTrash2, LucidePlus } from '@lucide/angular';
import { ChatSummary } from '../../shared/models/chat';
import { ChatSignalrService } from '../../core/services/chat-signalr.service';
import { environment } from '../../../environments/environment';


@Component({
  selector: 'app-chats',
  imports: [
    CommonModule,
    DatePipe,
    FormsModule,
    RouterLink,
    LucideMessageSquare,
    LucideTrash2,
    LucidePlus,
  ],
  templateUrl: './chats.html',
  styleUrl: './chats.css',
})
export class Chats implements OnInit, OnDestroy {
  private readonly apiBaseUrl = environment.apiUrl.replace(/\/+$/, '');
  private http = inject(HttpClient);
  private router = inject(Router);
  private chatSignalr = inject(ChatSignalrService);

  readonly chats = signal<ChatSummary[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly isStarting = signal<boolean>(false);

  targetUserIdInput: number | null = null;
  private listSub?: Subscription;

  ngOnInit(): void {
    this.loadChats();
    this.chatSignalr.connect().catch((err) => console.error('SignalR connect failed:', err));

    this.listSub = this.chatSignalr.chatListUpdated$.subscribe(() => {
      this.loadChats(false);
    });
  }

  loadChats(showSpinner = true): void {
    if (showSpinner) {
      this.isLoading.set(true);
    }
    this.errorMessage.set(null);

    this.http.get<ChatSummary[]>(`${this.apiBaseUrl}/api/chats`).subscribe({
      next: (list) => {
        this.chats.set(list ?? []);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Failed to load chats:', err);
        this.errorMessage.set(err?.error?.message ?? 'Failed to load chats.');
        this.isLoading.set(false);
      },
    });
  }

  startChat(): void {
    const targetUserId = Number(this.targetUserIdInput);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      this.errorMessage.set('Please enter a valid target User ID.');
      return;
    }

    this.isStarting.set(true);
    this.errorMessage.set(null);

    this.http.post<{ id: number }>(`${this.apiBaseUrl}/api/chats`, { targetUserId }).subscribe({
      next: (created) => {
        this.isStarting.set(false);
        this.targetUserIdInput = null;
        this.router.navigate(['/chats', created.id]);
      },
      error: (err) => {
        console.error('Failed to start chat:', err);
        this.isStarting.set(false);
        this.errorMessage.set(err?.error?.message ?? 'Failed to start chat.');
      },
    });
  }

  deleteChat(chatId: number, event: Event): void {
    event.preventDefault();
    event.stopPropagation();

    this.http.delete(`${this.apiBaseUrl})/api/chats/${chatId}`).subscribe({
      next: () => {
        this.chats.update((prev) => prev.filter((c) => c.id !== chatId));
      },
      error: (err) => {
        console.error('Failed to delete chat:', err);
        this.errorMessage.set(err?.error?.message ?? 'Failed to delete chat.');
      },
    });
  }

  ngOnDestroy(): void {
    this.listSub?.unsubscribe();
  }
}
