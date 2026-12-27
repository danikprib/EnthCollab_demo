import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import {
  LucideAlertTriangle,
  LucideHammer,
  LucideIdCard,
  LucideUser,
  LucideThumbsUp,
  LucideCircleCheckBig,
  LucideCirclePause,
  LucideTriangle,
  LucideSquareX,
  LucideDoorOpen,
  LucideDoorClosed,
  LucideTrash,
  LucideCopy,
  LucideCheck,
  LucideCirclePlus,
  LucideLink,
} from '@lucide/angular';
import {
  Project as ProjectModel,
  ProjectStatus,
  ProjectTag,
  ProjectVisibility,
} from '../../shared/models/project';
import { Tag } from '../../shared/models/tag';
import { Ticket, TicketDifficulty, TicketStatus, TicketTag } from '../../shared/models/ticket';
import { ProjectService } from '../../core/services/project.service';
import { AuthService } from '../../core/services/auth.service';
import { environment } from '../../../environments/environment';


type CopyKey = 'identity' | 'name' | 'description' | 'statusNote' | 'hazard';

@Component({
  selector: 'app-project',
  imports: [
    CommonModule,
    RouterLink,
    FormsModule,
    LucideHammer,
    LucideIdCard,
    LucideUser,
    LucideThumbsUp,
    LucideCircleCheckBig,
    LucideCirclePause,
    LucideTriangle,
    LucideSquareX,
    LucideDoorOpen,
    LucideDoorClosed,
    LucideTrash,
    LucideCopy,
    LucideCheck,
    LucideAlertTriangle,
    LucideCirclePlus,
    LucideLink,
  ],
  templateUrl: './project.html',
  styleUrl: './project.css',
})
export class Project implements OnInit {
  private readonly apiBaseUrl = environment.apiUrl.replace(/\/+$/, '');
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private http = inject(HttpClient);
  private projectService = inject(ProjectService);
  private authService = inject(AuthService);

  readonly ProjectStatus = ProjectStatus;
  readonly ProjectVisibility = ProjectVisibility;
  readonly TicketStatus = TicketStatus;
  readonly TicketDifficulty = TicketDifficulty;

  readonly project = signal<(ProjectModel & { tickets?: Ticket[] }) | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  activeTab: 'details' | 'tickets' | 'settings' = 'details';

  readonly isOwner = computed<boolean>(() => {
    const currentUserId = this.authService.currentUser()?.userId;
    const ownerId = this.project()?.createdByUserId;
    return currentUserId !== undefined && ownerId !== undefined && currentUserId === ownerId;
  });

  readonly nameInput = signal<string>('');
  readonly descriptionInput = signal<string>('');
  readonly statusInput = signal<ProjectStatus>(ProjectStatus.WIP);
  readonly statusNoteInput = signal<string>('');
  readonly hazardInput = signal<string>('');
  readonly allTags = signal<Tag[]>([]);
  selectedTagIds: number[] = [];

  readonly isSaving = signal<boolean>(false);
  readonly saveSuccess = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);

  readonly isUpdatingVisibility = signal<boolean>(false);
  readonly isDeleting = signal<boolean>(false);
  readonly confirmDelete = signal<boolean>(false)
  readonly isTogglingLike = signal<boolean>(false);

  readonly copiedKey = signal<CopyKey | null>(null);
  private copyTimeout: ReturnType<typeof setTimeout> | null = null;

  readonly statusOptions = [
    { label: 'Work In Progress', value: ProjectStatus.WIP },
    { label: 'Finished', value: ProjectStatus.Finished },
    { label: 'Frozen', value: ProjectStatus.Frozen },
    { label: 'Cancelled', value: ProjectStatus.Cancelled },
  ];

  // Tickets & Ticket Filters (reusing profile.ts filter + collapsible tag logic)
  readonly tickets = signal<Ticket[]>([]);
  readonly ticketSearchQuery = signal<string>('');
  readonly ticketSortOrder = signal<'newest' | 'oldest'>('newest');
  readonly selectedTicketStatus = signal<string>('ALL');
  readonly selectedTicketDifficulty = signal<string>('ALL');
  readonly selectedTicketTagNames = signal<Set<string>>(new Set());
  readonly showAllTicketTags = signal<boolean>(false);
  readonly ticketTagsPreviewLimit = 12;

  readonly ticketStatusOptions = [
    { label: 'All Statuses', value: 'ALL' },
    { label: 'Open', value: TicketStatus.Open },
    { label: 'Taken', value: TicketStatus.Taken },
    { label: 'Done', value: TicketStatus.Done },
  ];

  readonly ticketDifficultyOptions = [
    { label: 'All Difficulties', value: 'ALL' },
    { label: 'Easy', value: TicketDifficulty.Easy },
    { label: 'Medium', value: TicketDifficulty.Medium },
    { label: 'Hard', value: TicketDifficulty.Hard },
    { label: 'Advanced', value: TicketDifficulty.Advanced },
  ];

  getTicketTagName(tag: TicketTag): string {
    return typeof tag === 'string' ? tag : tag.name;
  }

  readonly availableTicketTags = computed<string[]>(() => {
    const names = new Set<string>();
    for (const tag of this.allTags()) {
      if (tag?.name) names.add(tag.name);
    }
    for (const ticket of this.tickets()) {
      for (const rawTag of ticket.tags ?? []) {
        const tagName = this.getTicketTagName(rawTag);
        if (tagName) names.add(tagName);
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  });

  readonly visibleTicketTags = computed<string[]>(() => {
    const all = this.availableTicketTags();
    if (this.showAllTicketTags() || all.length <= this.ticketTagsPreviewLimit) {
      return all;
    }
    return all.slice(0, this.ticketTagsPreviewLimit);
  });

  readonly filteredTickets = computed<Ticket[]>(() => {
    const query = this.ticketSearchQuery().trim().toLowerCase();
    const statusFilter = this.selectedTicketStatus();
    const difficultyFilter = this.selectedTicketDifficulty();
    const activeTags = this.selectedTicketTagNames();
    const sortOrder = this.ticketSortOrder();

    const matches = this.tickets().filter((ticket) => {
      const nameMatch =
        !query ||
        (ticket.name ?? '').toLowerCase().includes(query) ||
        (ticket.description ?? '').toLowerCase().includes(query);

      const statusMatch =
        statusFilter === 'ALL' ||
        String(ticket.status ?? '').toLowerCase() === String(statusFilter).toLowerCase();

      const difficultyMatch =
        difficultyFilter === 'ALL' ||
        String(ticket.difficulty ?? '').toLowerCase() === String(difficultyFilter).toLowerCase();

      const ticketTagNames = (ticket.tags ?? [])
        .map((t) => this.getTicketTagName(t))
        .filter(Boolean);

      const tagMatch =
        activeTags.size === 0 || ticketTagNames.some((tagName) => activeTags.has(tagName));

      return nameMatch && statusMatch && difficultyMatch && tagMatch;
    });

    return [...matches].sort((a, b) => {
      const aId = a.id || 0;
      const bId = b.id || 0;
      return sortOrder === 'newest' ? bId - aId : aId - bId;
    });
  });

  toggleShowAllTicketTags(): void {
    this.showAllTicketTags.update((prev) => !prev);
  }

  toggleTicketTag(tagName: string): void {
    const next = new Set(this.selectedTicketTagNames());
    if (next.has(tagName)) {
      next.delete(tagName);
    } else {
      next.add(tagName);
    }
    this.selectedTicketTagNames.set(next);
  }

  clearTicketFilters(): void {
    this.ticketSearchQuery.set('');
    this.ticketSortOrder.set('newest');
    this.selectedTicketStatus.set('ALL');
    this.selectedTicketDifficulty.set('ALL');
    this.selectedTicketTagNames.set(new Set());
    this.showAllTicketTags.set(false);
  }

  ngOnInit(): void {
    this.fetchTags();

    this.route.paramMap.subscribe((params) => {
      const rawId = params.get('projectId') ?? params.get('id');
      const projectId = Number(rawId);

      if (!rawId || !Number.isInteger(projectId) || projectId <= 0) {
        this.errorMessage.set('Invalid project ID.');
        this.isLoading.set(false);
        return;
      }

      this.isLoading.set(true);
      this.errorMessage.set(null);
      this.saveSuccess.set(null);
      this.saveError.set(null);
      this.clearTicketFilters();

      this.projectService.getProjectById(projectId).subscribe({
        next: (data: ProjectModel & { tickets?: Ticket[] }) => {
          this.project.set(data);
          this.tickets.set(data.tickets ?? []);
          this.populateFormFromProject(data);

          if (!this.isOwner() && this.activeTab === 'settings') {
            this.activeTab = 'details';
          }

          this.isLoading.set(false);
        },
        error: (err) => {
          console.error('Failed to load project:', err);
          this.errorMessage.set(
            err?.status === 404 ? 'Project not found.' : 'Failed to load project.',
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
        const current = this.project();
        if (current) {
          this.syncSelectedTagIds(current);
        }
      },
      error: (err) => console.error('Failed to load tags:', err),
    });
  }

  private populateFormFromProject(proj: ProjectModel): void {
    this.nameInput.set(proj.name ?? '');
    this.descriptionInput.set(proj.description ?? '');
    this.statusInput.set(proj.status ?? ProjectStatus.WIP);
    this.statusNoteInput.set(proj.statusNote ?? '');
    this.hazardInput.set(proj.hazard ?? '');
    this.syncSelectedTagIds(proj);
  }

  private syncSelectedTagIds(proj: ProjectModel): void {
    const catalog = this.allTags();
    if (catalog.length === 0) return;

    const nameToId = new Map<string, number>(catalog.map((t) => [t.name.toLowerCase(), t.id]));

    const ids = (proj.tags ?? [])
      .map((t) => (typeof t === 'string' ? nameToId.get(t.toLowerCase()) : t.id))
      .filter((id): id is number => typeof id === 'number');

    this.selectedTagIds = Array.from(new Set(ids));
  }

  getProjectTagName(tag: ProjectTag): string {
    return typeof tag === 'string' ? tag : tag.name;
  }

  get availableTags(): Tag[] {
    return this.allTags().filter((t) => !this.selectedTagIds.includes(t.id));
  }

  getTagNameById(id: number): string {
    return this.allTags().find((t) => t.id === id)?.name ?? '';
  }

  copyIdentity(): void {
    const proj = this.project();
    if (!proj) return;

    const text = [`ID: ${proj.id}`, `Name: ${proj.name}`].join('\n');

    this.writeToClipboard('identity', text);
  }

  copyName(): void {
    const proj = this.project();
    const value = this.isOwner() ? this.nameInput() : (proj?.name ?? '');
    if (!value) return;
    this.writeToClipboard('name', value);
  }

  copyDescription(): void {
    const proj = this.project();
    const value = this.isOwner() ? this.descriptionInput() : (proj?.description ?? '');
    if (!value) return;
    this.writeToClipboard('description', value);
  }

  copyStatusNote(): void {
    const proj = this.project();
    const value = this.isOwner() ? this.statusNoteInput() : (proj?.statusNote ?? '');
    if (!value) return;
    this.writeToClipboard('statusNote', value);
  }

  copyHazard(): void {
    const proj = this.project();
    const value = this.isOwner() ? this.hazardInput() : (proj?.hazard ?? '');
    if (!value) return;
    this.writeToClipboard('hazard', value);
  }

  private writeToClipboard(key: CopyKey, text: string): void {
    if (!navigator.clipboard?.writeText) return;

    navigator.clipboard
      .writeText(text)
      .then(() => {
        this.copiedKey.set(key);
        if (this.copyTimeout) {
          clearTimeout(this.copyTimeout);
        }
        this.copyTimeout = setTimeout(() => {
          this.copiedKey.set(null);
        }, 1500);
      })
      .catch((err) => {
        console.error('Failed to copy to clipboard:', err);
      });
  }

  addTag(event: Event): void {
    if (!this.isOwner()) return;
    const select = event.target as HTMLSelectElement;
    const tagId = Number(select.value);
    if (tagId && !this.selectedTagIds.includes(tagId)) {
      this.selectedTagIds = [...this.selectedTagIds, tagId];
      select.value = '';
    }
  }

  removeTag(tagIdToRemove: number): void {
    if (!this.isOwner()) return;
    this.selectedTagIds = this.selectedTagIds.filter((id) => id !== tagIdToRemove);
  }

  clearTags(): void {
    if (!this.isOwner()) return;
    this.selectedTagIds = [];
  }

  saveChanges(): void {
    const currentProj = this.project();
    if (!currentProj || !this.isOwner() || this.isSaving()) return;

    const trimmedName = this.nameInput().trim();
    if (!trimmedName) {
      this.saveError.set('Project name cannot be empty.');
      this.saveSuccess.set(null);
      return;
    }

    this.isSaving.set(true);
    this.saveSuccess.set(null);
    this.saveError.set(null);

    const payload = {
      name: trimmedName,
      description: this.descriptionInput(),
      status: this.statusInput(),
      statusNote: this.statusNoteInput(),
      visibility: currentProj.visibility ?? ProjectVisibility.Public,
      hazard: this.hazardInput(),
      tagIds: this.selectedTagIds,
    };

    this.http
      .put<ProjectModel>(`${this.apiBaseUrl}/api/Projects/${currentProj.id}`, payload)
      .subscribe({
        next: (updated) => {
          const merged = {
            ...currentProj,
            ...updated,
            statusNote: updated.statusNote ?? this.statusNoteInput(),
            tickets: this.tickets(),
          };
          this.project.set(merged);
          this.populateFormFromProject(merged);
          this.isSaving.set(false);
          this.saveSuccess.set('Project changes saved.');
        },
        error: (err) => {
          console.error('Failed to update project:', err);
          this.isSaving.set(false);
          this.saveError.set(err?.error?.message ?? 'Failed to save changes.');
        },
      });
  }

  toggleLike(): void {
    const currentProj = this.project();
    if (!currentProj || this.isTogglingLike()) return;

    this.isTogglingLike.set(true);
    const request$ = currentProj.likedByMe
      ? this.http.delete<void>(`${this.apiBaseUrl}/api/Projects/${currentProj.id}/like`)
      : this.http.put<void>(`${this.apiBaseUrl}/api/Projects/${currentProj.id}/like`, {});

    request$.subscribe({
      next: () => {
        const likedByMe = !currentProj.likedByMe;
        const delta = likedByMe ? 1 : -1;
        this.project.set({
          ...currentProj,
          likedByMe,
          likesCount: Math.max(0, (currentProj.likesCount ?? 0) + delta),
        });
        this.isTogglingLike.set(false);
      },
      error: (err) => {
        console.error('Failed to toggle like:', err);
        this.isTogglingLike.set(false);
      },
    });
  }

  toggleVisibility(): void {
    const currentProj = this.project();
    if (!currentProj || !this.isOwner() || this.isUpdatingVisibility()) return;

    const nextVisibility =
      currentProj.visibility === ProjectVisibility.Private
        ? ProjectVisibility.Public
        : ProjectVisibility.Private;

    this.isUpdatingVisibility.set(true);

    const tagIdsFromProject =
      this.selectedTagIds.length > 0
        ? this.selectedTagIds
        : (currentProj.tags ?? [])
          .map((t) => (typeof t === 'string' ? undefined : t.id))
          .filter((id): id is number => typeof id === 'number');

    const payload = {
      name: currentProj.name,
      description: currentProj.description ?? '',
      status: currentProj.status ?? ProjectStatus.WIP,
      statusNote: currentProj.statusNote ?? this.statusNoteInput(),
      visibility: nextVisibility,
      hazard: currentProj.hazard ?? '',
      tagIds: tagIdsFromProject,
    };

    this.http
      .put<ProjectModel>(`${this.apiBaseUrl}/api/Projects/${currentProj.id}`, payload)
      .subscribe({
        next: (updated) => {
          this.project.set({
            ...currentProj,
            ...updated,
            visibility: updated.visibility ?? nextVisibility,
            tickets: this.tickets(),
          });
          this.isUpdatingVisibility.set(false);
        },
        error: (err) => {
          console.error('Failed to update visibility:', err);
          this.isUpdatingVisibility.set(false);
        },
      });
  }

  openDeleteConfirm(): void {
    if (!this.project() || !this.isOwner() || this.isDeleting()) return;
    this.confirmDelete.set(true);
  }

  closeDeleteConfirm(): void {
    if (this.isDeleting()) return;
    this.confirmDelete.set(false);
  }

  deleteProject(): void {
    const currentProj = this.project();
    if (!currentProj || !this.isOwner() || this.isDeleting()) return;

    this.isDeleting.set(true);
    this.http.delete<void>(`${this.apiBaseUrl}/api/Projects/${currentProj.id}`).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.confirmDelete.set(false);
        this.router.navigate(['/projects']);
      },
      error: (err) => {
        console.error('Failed to delete project:', err);
        this.isDeleting.set(false);
      },
    });
  }


}
