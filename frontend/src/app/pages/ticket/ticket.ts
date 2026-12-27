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
import { Tag } from '../../shared/models/tag';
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

  readonly allTags = signal<Tag[]>([]);
  readonly isEditing = signal<boolean>(false);
  readonly nameInput = signal<string>('');
  readonly descriptionInput = signal<string>('');
  readonly selectedTagIds = signal<number[]>([]);
  readonly isSaving = signal<boolean>(false);
  readonly saveSuccess = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);

  // Deliverable submission modal state (assignee-only)
  readonly showDeliverableModal = signal<boolean>(false);
  readonly deliverableUrlInput = signal<string>('');
  readonly deliverableNoteInput = signal<string>('');
  readonly isSubmittingDeliverable = signal<boolean>(false);
  readonly deliverableError = signal<string | null>(null);
  readonly deliverableSuccess = signal<string | null>(null);

  readonly activeReviewApp = signal<TicketApplication | null>(null);
  readonly reviewDecision = signal<ApplicationStatus.Accepted | ApplicationStatus.Rejected | null>(null);
  readonly reviewNoteInput = signal<string>('');
  readonly isReviewing = signal<boolean>(false);
  readonly reviewError = signal<string | null>(null);
  readonly reviewSuccess = signal<string | null>(null);

  readonly currentUserId = computed<number | undefined>(
    () => this.authService.currentUser()?.userId,
  );

  readonly isAssignee = computed<boolean>(() => {
    const uid = this.currentUserId();
    const assignedId = this.ticket()?.assignedUserId;
    return uid !== undefined && assignedId !== null && assignedId !== undefined && uid === assignedId;
  });

  readonly canSubmitDeliverable = computed<boolean>(() => {
    const current = this.ticket();
    if (!current || !this.isAssignee()) return false;
    return current.status === TicketStatus.Taken || current.status === TicketStatus.InReview;
  });

  openDeliverableModal(): void {
    const current = this.ticket();
    if (!current || !this.canSubmitDeliverable() || this.isSubmittingDeliverable()) return;
    this.deliverableUrlInput.set(current.deliverableUrl ?? '');
    this.deliverableNoteInput.set(current.deliverableNote ?? '');
    this.deliverableError.set(null);
    this.showDeliverableModal.set(true);
  }

  closeDeliverableModal(): void {
    if (this.isSubmittingDeliverable()) return;
    this.showDeliverableModal.set(false);
    this.deliverableError.set(null);
  }

  submitDeliverable(): void {
    const current = this.ticket();
    if (!current || !this.canSubmitDeliverable() || this.isSubmittingDeliverable()) return;

    const note = this.deliverableNoteInput().trim();
    const url = this.deliverableUrlInput().trim();

    if (!note) {
      this.deliverableError.set('Deliverable note is required.');
      return;
    }

    if (note.length > 2000) {
      this.deliverableError.set('Deliverable note cannot exceed 2000 characters.');
      return;
    }

    this.isSubmittingDeliverable.set(true);
    this.deliverableError.set(null);
    this.deliverableSuccess.set(null);

    this.http
      .post<TicketModel>(`${this.apiBaseUrl}/api/Tickets/${current.id}/deliverable`, {
        deliverableUrl: url || null,
        deliverableNote: note,
      })
      .subscribe({
        next: (updated) => {
          this.ticket.set({
            ...current,
            ...updated,
            status: TicketStatus.InReview,
            deliverableUrl: updated?.deliverableUrl ?? (url || undefined),
            deliverableNote: updated?.deliverableNote ?? note,
          });
          this.isSubmittingDeliverable.set(false);
          this.showDeliverableModal.set(false);
          this.deliverableSuccess.set('Deliverable submitted. Ticket is now In Review.');
        },
        error: (err) => {
          console.error('Failed to submit deliverable:', err);
          this.isSubmittingDeliverable.set(false);
          this.deliverableError.set(err?.error?.message ?? 'Failed to submit deliverable.');
        },
      });
  }

  openReviewModal(
    app: TicketApplication,
    decision: ApplicationStatus.Accepted | ApplicationStatus.Rejected,
  ): void {
    if (!this.isProjectOwner() || this.isReviewing()) return;
    this.activeReviewApp.set(app);
    this.reviewDecision.set(decision);
    this.reviewNoteInput.set(app.decisionNote ?? '');
    this.reviewError.set(null);
  }

  closeReviewModal(): void {
    if (this.isReviewing()) return;
    this.activeReviewApp.set(null);
    this.reviewDecision.set(null);
    this.reviewNoteInput.set('');
    this.reviewError.set(null);
  }

  submitApplicationReview(): void {
    const currentTicket = this.ticket();
    const app = this.activeReviewApp();
    const decision = this.reviewDecision();
    if (!currentTicket || !app || !decision || !this.isProjectOwner() || this.isReviewing()) return;

    const trimmedNote = this.reviewNoteInput().trim();
    const decisionNote = trimmedNote.length > 0 ? trimmedNote : null;

    this.isReviewing.set(true);
    this.reviewError.set(null);
    this.reviewSuccess.set(null);

    this.http
      .put<{
        applicationId: number;
        status: string;
        decisionNote?: string | null;
        reviewedAt?: string;
      }>(`${this.apiBaseUrl}/api/Tickets/applications/${app.id}/review`, {
        status: decision,
        decisionNote,
      })
      .subscribe({
        next: (res) => {
          const nextStatus =
            res.status === 'Accepted'
              ? ApplicationStatus.Accepted
              : ApplicationStatus.Rejected;

          const updatedApps = (currentTicket.applications ?? []).map((item) =>
            item.id === app.id
              ? {
                ...item,
                status: nextStatus,
                decisionNote: res.decisionNote ?? decisionNote ?? undefined,
                reviewedAt: res.reviewedAt ?? new Date().toISOString(),
              }
              : item,
          );

          const isAccepted = nextStatus === ApplicationStatus.Accepted;

          this.ticket.set({
            ...currentTicket,
            status: isAccepted ? TicketStatus.Taken : currentTicket.status,
            assignedUserId: isAccepted ? app.applicantUserId : currentTicket.assignedUserId,
            assignedUser: isAccepted
              ? {
                id: app.applicantUserId,
                username: app.applicantUser?.username ?? `User #${app.applicantUserId}`,
              }
              : currentTicket.assignedUser,
            applications: updatedApps,
          });

          this.isReviewing.set(false);
          this.reviewSuccess.set(
            isAccepted
              ? `Accepted ${app.applicantUser?.username ?? 'User #' + app.applicantUserId}.`
              : `Rejected ${app.applicantUser?.username ?? 'User #' + app.applicantUserId}.`,
          );
          this.closeReviewModal();
        },
        error: (err) => {
          console.error('Failed to review application:', err);
          this.isReviewing.set(false);
          this.reviewError.set(err?.error?.message ?? 'Failed to submit application review.');
        },
      });
  }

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

  readonly isProjectOwner = computed<boolean>(() => {
    const uid = this.currentUserId();
    const ownerId = this.ticket()?.projectOwnerId;
    return uid !== undefined && ownerId !== undefined && uid === ownerId;
  });

  readonly isApplyDisabled = computed<boolean>(
    () => this.alreadyApplied() || this.isProjectOwner(),
  );

  readonly availableTags = computed<Tag[]>(() => {
    const selected = new Set(this.selectedTagIds());
    return this.allTags().filter((t) => !selected.has(t.id));
  });

  ngOnInit(): void {
    this.fetchTags();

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
      this.isEditing.set(false);
      this.saveError.set(null);
      this.saveSuccess.set(null);
      this.deliverableError.set(null);
      this.deliverableSuccess.set(null);

      this.http.get<TicketModel>(`${this.apiBaseUrl}/api/Tickets/${ticketId}`).subscribe({
        next: (data) => {
          this.ticket.set(data);
          this.syncEditInputsFromTicket(data);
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

  private fetchTags(): void {
    this.http.get<Tag[]>(`${this.apiBaseUrl}/api/Tags`).subscribe({
      next: (tags) => {
        this.allTags.set(tags);
        const current = this.ticket();
        if (current && !this.isEditing()) {
          this.syncEditInputsFromTicket(current);
        }
      },
      error: (err) => {
        console.error('Failed to load tags:', err);
      },
    });
  }

  private syncEditInputsFromTicket(current: TicketModel): void {
    this.nameInput.set(current.name ?? '');
    this.descriptionInput.set(current.description ?? '');

    const catalog = this.allTags();
    const nameToId = new Map<string, number>(
      catalog.map((t) => [t.name.toLowerCase(), t.id]),
    );

    const ids = (current.tags ?? [])
      .map((tag) => {
        if (typeof tag !== 'string' && typeof tag.id === 'number') return tag.id;
        const name = this.getTagName(tag).toLowerCase();
        return nameToId.get(name);
      })
      .filter((id): id is number => typeof id === 'number');

    this.selectedTagIds.set(Array.from(new Set(ids)));
  }

  startEdit(): void {
    const current = this.ticket();
    if (!current || !this.isProjectOwner()) return;
    this.saveError.set(null);
    this.saveSuccess.set(null);
    this.syncEditInputsFromTicket(current);
    this.isEditing.set(true);
  }

  cancelEdit(): void {
    const current = this.ticket();
    if (current) {
      this.syncEditInputsFromTicket(current);
    }
    this.saveError.set(null);
    this.isEditing.set(false);
  }

  getTagNameById(id: number): string {
    return this.allTags().find((t) => t.id === id)?.name ?? '';
  }

  addTag(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const tagId = Number(select.value);
    if (tagId && !this.selectedTagIds().includes(tagId)) {
      this.selectedTagIds.set([...this.selectedTagIds(), tagId]);
    }
    select.value = '';
  }

  removeTag(tagId: number): void {
    this.selectedTagIds.set(this.selectedTagIds().filter((id) => id !== tagId));
  }

  clearTags(): void {
    this.selectedTagIds.set([]);
  }

  saveTicketChanges(): void {
    const current = this.ticket();
    if (!current || !this.isProjectOwner() || this.isSaving()) return;

    const trimmedName = this.nameInput().trim();
    if (!trimmedName) {
      this.saveError.set('Ticket name cannot be empty.');
      this.saveSuccess.set(null);
      return;
    }

    this.isSaving.set(true);
    this.saveError.set(null);
    this.saveSuccess.set(null);

    const payload = {
      name: trimmedName,
      status: current.status,
      difficulty: current.difficulty,
      description: this.descriptionInput(),
      assignedUserId: current.assignedUserId ?? null,
      deliverableUrl: current.deliverableUrl ?? null,
      deliverableNote: current.deliverableNote ?? null,
      ownerFeedback: current.ownerFeedback ?? null,
      tagIds: this.selectedTagIds(),
    };

    this.http
      .put<TicketModel>(`${this.apiBaseUrl}/api/Tickets/${current.id}`, payload)
      .subscribe({
        next: (updated) => {
          const updatedTagNames = this.selectedTagIds()
            .map((id) => this.getTagNameById(id))
            .filter(Boolean);

          const merged: TicketModel = {
            ...current,
            ...updated,
            projectOwnerId: current.projectOwnerId,
            assignedUser: current.assignedUser,
            applications: current.applications,
            tags: (updated.tags?.length ? updated.tags : updatedTagNames) as TicketTag[],
          };

          this.ticket.set(merged);
          this.syncEditInputsFromTicket(merged);
          this.isSaving.set(false);
          this.isEditing.set(false);
          this.saveSuccess.set('Ticket changes saved.');
        },
        error: (err) => {
          console.error('Failed to update ticket:', err);
          this.isSaving.set(false);
          this.saveError.set(err?.error?.message ?? 'Failed to save ticket changes.');
        },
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

  readonly canUnassignTicket = computed<boolean>(() => {
    const current = this.ticket();
    if (!current || current.assignedUserId == null) return false;
    if (current.status === TicketStatus.Done) return false;
    return this.isProjectOwner() || this.isAssignee();
  });

  readonly isUnassigning = signal<boolean>(false);
  readonly unassignError = signal<string | null>(null);

  unassignTicket(): void {
    const current = this.ticket();
    if (!current || !this.canUnassignTicket() || this.isUnassigning()) return;

    this.isUnassigning.set(true);
    this.unassignError.set(null);

    this.http
      .post<TicketModel>(`${this.apiBaseUrl}/api/Tickets/${current.id}/unassign`, {})
      .subscribe({
        next: (updated) => {
          this.ticket.set({
            ...current,
            ...updated,
            status: TicketStatus.Open,
            assignedUserId: null,
            assignedUser: undefined,
            deliverableUrl: undefined,
            deliverableNote: undefined,
          });
          this.isUnassigning.set(false);
        },
        error: (err) => {
          console.error('Failed to unassign ticket:', err);
          this.isUnassigning.set(false);
          this.unassignError.set(err?.error?.message ?? 'Failed to unassign ticket.');
        },
      });
  }


  readonly canWriteFeedback = computed<boolean>(() => {
    const current = this.ticket();
    return Boolean(current && this.isProjectOwner() && current.status === TicketStatus.InReview);
  });

  readonly showFeedbackModal = signal<boolean>(false);
  readonly feedbackNoteInput = signal<string>('');
  readonly feedbackTargetStatus = signal<TicketStatus.Done | TicketStatus.Taken>(TicketStatus.Done);
  readonly isSubmittingFeedback = signal<boolean>(false);
  readonly feedbackError = signal<string | null>(null);
  readonly feedbackSuccess = signal<string | null>(null);

  openFeedbackModal(): void {
    const current = this.ticket();
    if (!current || !this.canWriteFeedback() || this.isSubmittingFeedback()) return;
    this.feedbackNoteInput.set(current.ownerFeedback ?? '');
    this.feedbackTargetStatus.set(TicketStatus.Done);
    this.feedbackError.set(null);
    this.showFeedbackModal.set(true);
  }

  closeFeedbackModal(): void {
    if (this.isSubmittingFeedback()) return;
    this.showFeedbackModal.set(false);
    this.feedbackError.set(null);
  }

  submitFeedback(): void {
    const current = this.ticket();
    if (!current || !this.canWriteFeedback() || this.isSubmittingFeedback()) return;

    const feedback = this.feedbackNoteInput().trim();
    const targetStatus = this.feedbackTargetStatus();

    if (!feedback) {
      this.feedbackError.set('Owner feedback is required.');
      return;
    }
    if (feedback.length > 2000) {
      this.feedbackError.set('Owner feedback cannot exceed 2000 characters.');
      return;
    }

    this.isSubmittingFeedback.set(true);
    this.feedbackError.set(null);
    this.feedbackSuccess.set(null);

    this.http
      .post<TicketModel>(`${this.apiBaseUrl}/api/Tickets/${current.id}/feedback`, {
        ownerFeedback: feedback,
        targetStatus,
      })
      .subscribe({
        next: (updated) => {
          this.ticket.set({
            ...current,
            ...updated,
            status: updated?.status ?? targetStatus,
            ownerFeedback: updated?.ownerFeedback ?? feedback,
          });
          this.isSubmittingFeedback.set(false);
          this.showFeedbackModal.set(false);
          this.feedbackSuccess.set(
            targetStatus === TicketStatus.Done
              ? 'Feedback submitted. Ticket marked as Done.'
              : 'Feedback submitted. Ticket moved back to Taken.',
          );
        },
        error: (err) => {
          console.error('Failed to submit feedback:', err);
          this.isSubmittingFeedback.set(false);
          this.feedbackError.set(err?.error?.message ?? 'Failed to submit feedback.');
        },
      });
  }
}