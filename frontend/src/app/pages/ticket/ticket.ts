import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import {
  LucideCircleCheckBig,
  LucideDoorClosed,
  LucideDoorOpen,
  LucideLink,
  LucideUser,
  LucideSend,
  LucideCopy,
  LucideCheck,
} from '@lucide/angular';
import {
  ApplicationStatus,
  Ticket as TicketModel,
  TicketApplication,
  TicketDifficulty,
  TicketStatus,
  TicketTag,
} from '../../shared/models/ticket';
import { AuthService } from '../../core/services/auth.service';
import { environment } from '../../../environments/environment';


@Component({
  selector: 'app-ticket',
  imports: [
    CommonModule,
    DatePipe,
    RouterLink,
    LucideCircleCheckBig,
    LucideDoorClosed,
    LucideDoorOpen,
    LucideLink,
    LucideUser,
    LucideSend,
    LucideCopy,
    LucideCheck,
  ],
  templateUrl: './ticket.html',
  styleUrl: './ticket.css',
})
export class Ticket implements OnInit {
  private readonly apiBaseUrl = environment.apiUrl.replace(/\/+$/, '');
  private route = inject(ActivatedRoute);
  private http = inject(HttpClient);
  private authService = inject(AuthService);

  readonly TicketStatus = TicketStatus;
  readonly TicketDifficulty = TicketDifficulty;
  readonly ApplicationStatus = ApplicationStatus;

  readonly ticket = signal<TicketModel | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly copied = signal<boolean>(false);
  private copyTimeout: ReturnType<typeof setTimeout> | null = null;

  readonly currentUserId = computed<number | undefined>(
    () => this.authService.currentUser()?.userId,
  );

  readonly alreadyApplied = computed<boolean>(() => {
    const uid = this.currentUserId();
    const apps = this.ticket()?.applications ?? [];
    return uid !== undefined && apps.some((a) => a.applicantUserId === uid);
  });

  readonly canApply = computed<boolean>(() => {
    const current = this.ticket();
    if (!current) return false;
    return current.status === TicketStatus.Open && !this.alreadyApplied();
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const rawId = params.get('ticketId') ?? params.get('id');
      const ticketId = Number(rawId);

      if (!rawId || !Number.isInteger(ticketId) || ticketId <= 0) {
        this.errorMessage.set('Invalid ticket ID.');
        this.isLoading.set(false);
        return;
      }

      this.isLoading.set(true);
      this.errorMessage.set(null);

      this.http.get<TicketModel>(`${this.apiBaseUrl}/api/Tickets/${ticketId}`).subscribe({
        next: (data) => {
          this.ticket.set(data);
          this.isLoading.set(false);
        },
        error: (err) => {
          console.error('Failed to load ticket:', err);
          this.errorMessage.set(
            err?.status === 404 ? 'Ticket not found.' : 'Failed to load ticket.',
          );
          this.isLoading.set(false);
        },
      });
    });
  }

  getTagName(tag: TicketTag): string {
    return typeof tag === 'string' ? tag : tag.name;
  }

  copyDeliverableUrl(): void {
    const url = this.ticket()?.deliverableUrl;
    if (!url || !navigator.clipboard?.writeText) return;

    navigator.clipboard.writeText(url).then(() => {
      this.copied.set(true);
      if (this.copyTimeout) {
        clearTimeout(this.copyTimeout);
      }
      this.copyTimeout = setTimeout(() => {
        this.copied.set(false);
      }, 1500);
    });
  }

  trackApplication(_index: number, app: TicketApplication): number {
    return app.id;
  }
}
