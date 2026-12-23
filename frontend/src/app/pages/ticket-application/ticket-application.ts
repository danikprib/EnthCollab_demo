import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import {
  LucideSend,
  LucideArrowLeft,
  LucideDoorOpen,
  LucideDoorClosed,
  LucideCircleCheckBig,
} from '@lucide/angular';
import {
  Ticket as TicketModel,
  TicketDifficulty,
  TicketStatus,
  TicketTag,
} from '../../shared/models/ticket';
import { environment } from '../../../environments/environment';


@Component({
  selector: 'app-ticket-application',
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    LucideSend,
    LucideArrowLeft,
    LucideDoorOpen,
    LucideDoorClosed,
    LucideCircleCheckBig,
  ],
  templateUrl: './ticket-application.html',
  styleUrl: './ticket-application.css',
})
export class TicketApplication implements OnInit {

  private readonly apiBaseUrl = environment.apiUrl.replace(/\/+$/, '');
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private http = inject(HttpClient);

  readonly TicketStatus = TicketStatus;
  readonly TicketDifficulty = TicketDifficulty;

  readonly ticketId = signal<number | null>(null);
  readonly projectId = signal<number | null>(null);
  readonly ticket = signal<TicketModel | null>(null);
  readonly isLoadingTicket = signal<boolean>(false);
  readonly ticketError = signal<string | null>(null);

  message = '';
  readonly maxMessageLength = 1000;
  readonly remainingChars = computed<number>(() => this.maxMessageLength - this.message.length);

  readonly isSubmitting = signal<boolean>(false);
  readonly submitError = signal<string | null>(null);

  ngOnInit(): void {
    const rawTicketId =
      this.route.snapshot.queryParamMap.get('ticketId') ??
      this.route.snapshot.paramMap.get('ticketId') ??
      this.route.snapshot.paramMap.get('id');

    const parsedTicketId = Number(rawTicketId);
    if (rawTicketId && Number.isInteger(parsedTicketId) && parsedTicketId > 0) {
      this.ticketId.set(parsedTicketId);
      this.fetchTicket(parsedTicketId);
    }

    const rawProjectId = this.route.snapshot.queryParamMap.get('projectId');
    const parsedProjectId = Number(rawProjectId);
    if (rawProjectId && Number.isInteger(parsedProjectId) && parsedProjectId > 0) {
      this.projectId.set(parsedProjectId);
    }
  }

  private fetchTicket(id: number): void {
    this.isLoadingTicket.set(true);
    this.ticketError.set(null);

    this.http.get<TicketModel>(`${this.apiBaseUrl}/api/Tickets/${id}`).subscribe({
      next: (data) => {
        this.ticket.set(data);
        if (!this.projectId() && data.projectId) {
          this.projectId.set(data.projectId);
        }
        this.isLoadingTicket.set(false);
      },
      error: (err) => {
        console.error('Failed to load ticket details:', err);
        this.ticketError.set(
          err?.status === 404 ? 'Ticket not found.' : 'Failed to load ticket details.',
        );
        this.isLoadingTicket.set(false);
      },
    });
  }

  getTagName(tag: TicketTag): string {
    return typeof tag === 'string' ? tag : tag.name;
  }

  onTicketIdInput(value: string | number | null): void {
    const parsed = Number(value);
    if (Number.isInteger(parsed) && parsed > 0) {
      this.ticketId.set(parsed);
      this.fetchTicket(parsed);
    } else {
      this.ticketId.set(null);
      this.ticket.set(null);
    }
  }

  onSubmit(): void {
    const targetTicketId = this.ticketId() ?? this.ticket()?.id ?? null;
    const trimmedMessage = this.message.trim();

    this.submitError.set(null);

    if (!targetTicketId) {
      this.submitError.set('Please provide a valid Ticket ID.');
      return;
    }

    if (!trimmedMessage) {
      this.submitError.set('Please enter an application message.');
      return;
    }

    if (trimmedMessage.length > this.maxMessageLength) {
      this.submitError.set(
        `Application message must not exceed ${this.maxMessageLength} characters.`,
      );
      return;
    }

    this.isSubmitting.set(true);

    const payload = {
      ticketId: targetTicketId,
      message: trimmedMessage,
    };

    this.http
      .post(`${this.apiBaseUrl}/api/Tickets/${targetTicketId}/applications`, payload)
      .subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.router.navigate(['/ticket', targetTicketId]);
        },
        error: (err) => {
          console.error('Failed to submit application:', err);
          this.isSubmitting.set(false);
          this.submitError.set(
            err?.error?.message ?? err?.error?.title ?? 'Failed to submit ticket application.',
          );
        },
      });
  }
}
