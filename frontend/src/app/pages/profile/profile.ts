import { Component, computed, inject, OnInit, signal, HostListener } from '@angular/core';
import {
  LucideUser,
  LucideCircleUserRound,
  LucideTriangle,
  LucideCircleCheckBig,
  LucideCirclePause,
  LucideSquareX,
  LucideMail,
  LucideIdCard,
  LucideThumbsUp,
  LucideCalendar,
  LucideHammer,
  LucideCirclePlus,
  LucideCopy,
  LucideCheck,
  LucideTags
} from '@lucide/angular';
import { Project, ProjectStatus, ProjectVisibility } from '../../shared/models/project';
import { Tag } from '../../shared/models/tag';
import { Router, RouterLink } from '@angular/router';
import { CommonModule, DatePipe } from '@angular/common';
import { catchError, forkJoin, of } from 'rxjs';
import { UserService } from '../../core/services/user.service';
import { AuthService } from '../../core/services/auth.service';
import { ProjectService } from '../../core/services/project.service';
import { User } from '../../shared/models/user';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import {
  ApplicationStatus,
  Ticket as TicketModel,
  TicketApplication,
  TicketDifficulty,
  TicketStatus,
  TicketTag,
} from '../../shared/models/ticket';
export interface OwnerTicketSummary {
  id: number;
  name: string;
  status: string;
  difficulty?: string;
  projectId: number;
  projectName: string;
  assignedUserId?: number | null;
}
export interface UserApplicationSummary {
  applicationId?: number;
  id?: number;
  ticketId: number;
  ticketName: string;
  projectId: number;
  projectName: string;
  status: string;
  message?: string;
  decisionNote?: string | null;
  createdAt?: string;
}
@Component({
  selector: 'app-profile',
  imports: [
    CommonModule,
    DatePipe,
    RouterLink,
    LucideUser,
    LucideCircleUserRound,
    LucideTriangle,
    LucideCircleCheckBig,
    LucideCirclePause,
    LucideSquareX,
    LucideMail,
    LucideIdCard,
    LucideThumbsUp,
    LucideCalendar,
    LucideHammer,
    LucideCirclePlus,
    LucideCopy,
    LucideCheck,
    LucideTags
  ],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class Profile implements OnInit {
  private router = inject(Router);
  private readonly apiBaseUrl = environment.apiUrl.replace(/\/+$/, '');
  private http = inject(HttpClient);
  private userService = inject(UserService);
  private authService = inject(AuthService);
  private projectService = inject(ProjectService);
  readonly confirmDeleteAccount = signal<boolean>(false);
  readonly isDeletingAccount = signal<boolean>(false);
  readonly deleteAccountError = signal<string | null>(null);
  readonly tagModalOpen = signal<boolean>(false);
  readonly tagModalSearch = signal<string>('');
  readonly draftProjectTagNames = signal<Set<string>>(new Set());
  toggleDraftProjectTag(tagName: string): void {
    const next = new Set(this.draftProjectTagNames());
    if (next.has(tagName)) {
      next.delete(tagName);
    } else {
      next.add(tagName);
    }
    this.draftProjectTagNames.set(next);
  }
  clearDraftProjectTags(): void {
    this.draftProjectTagNames.set(new Set());
  }
  applyTagModal(): void {
    this.selectedProjectTagNames.set(new Set(this.draftProjectTagNames()));
    this.closeTagModal();
  }
  readonly filteredModalTags = computed<string[]>(() => {
    const q = this.tagModalSearch().trim().toLowerCase();
    const tags = this.availableProjectTags();
    if (!q) return tags;
    return tags.filter((tag) => tag.toLowerCase().includes(q));
  });
  openTagModal(): void {
    this.draftProjectTagNames.set(new Set(this.selectedProjectTagNames()));
    this.tagModalSearch.set('');
    this.tagModalOpen.set(true);
  }
  closeTagModal(): void {
    this.tagModalOpen.set(false);
    this.tagModalSearch.set('');
  }
  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.profileTagModalOpen()) {
      this.closeProfileTagModal();
    }
    if (this.tagModalOpen()) {
      this.closeTagModal();
    }
  }
  openDeleteAccountConfirm(): void {
    const currentUser = this.profile();
    if (!currentUser || this.isDeletingAccount()) return;
    this.deleteAccountError.set(null);
    this.confirmDeleteAccount.set(true);
  }
  closeDeleteAccountConfirm(): void {
    if (this.isDeletingAccount()) return;
    this.confirmDeleteAccount.set(false);
  }
  deleteAccount(): void {
    const currentUser = this.profile();
    if (!currentUser || this.isDeletingAccount()) return;
    this.isDeletingAccount.set(true);
    this.deleteAccountError.set(null);
    this.http
      .delete<void>(`${this.apiBaseUrl}/api/Users/${currentUser.id}`)
      .subscribe({
        next: () => {
          this.isDeletingAccount.set(false);
          this.confirmDeleteAccount.set(false);
          this.authService.logout?.();
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          this.router.navigate(['/login']);
        },
        error: (err) => {
          console.error('Failed to delete account:', err);
          this.isDeletingAccount.set(false);
          this.deleteAccountError.set(
            err?.error?.message ?? 'Failed to delete account. Please try again.',
          );
        },
      });
  }
  readonly portfolioProjects = signal<Project[]>([]);
  readonly portfolioTickets = signal<TicketModel[]>([]);
  readonly portfolioProjectQuery = signal<string>('');
  readonly portfolioTicketQuery = signal<string>('');
  // Tickets on projects owned by this user ("Tickets" tab)
  readonly myTickets = signal<OwnerTicketSummary[]>([]);
  readonly isLoadingMyTickets = signal<boolean>(false);
  // Applications submitted by this user (Pending, Accepted, Rejected)
  readonly myApplications = signal<UserApplicationSummary[]>([]);
  readonly isLoadingApplications = signal<boolean>(false);
  readonly pendingApplications = computed(() =>
    this.myApplications().filter((a) => String(a.status).toLowerCase() === 'pending'),
  );
  readonly acceptedApplications = computed(() =>
    this.myApplications().filter((a) => String(a.status).toLowerCase() === 'accepted'),
  );
  readonly rejectedApplications = computed(() =>
    this.myApplications().filter((a) => String(a.status).toLowerCase() === 'rejected'),
  );
  readonly selectedPortfolioProjectId = signal<number | null>(null);
  readonly filteredPortfolioProjects = computed(() => {
    const q = this.portfolioProjectQuery().trim().toLowerCase();
    return this.portfolioProjects().filter(
      (p) => !q || p.name.toLowerCase().includes(q) || String(p.id).includes(q),
    );
  });
  readonly filteredPortfolioTickets = computed(() => {
    const selectedId = this.selectedPortfolioProjectId();
    const q = this.portfolioTicketQuery().trim().toLowerCase();
    return this.portfolioTickets().filter((t) => {
      const matchesProject = selectedId === null || t.projectId === selectedId;
      const matchesQuery =
        !q ||
        t.name.toLowerCase().includes(q) ||
        String(t.projectId).includes(q.replace(/^#?project\s\*id:\s\*/i, ''));
      return matchesProject && matchesQuery;
    });
  });
  readonly profile = signal<User | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly usernameInput = signal<string>('');
  readonly firstNameInput = signal<string>('');
  readonly lastNameInput = signal<string>('');
  readonly bioInput = signal<string>('');
  readonly isSaving = signal<boolean>(false);
  readonly saveSuccess = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);
  readonly allTags = signal<Tag[]>([]);
  selectedTagIds: number[] = [];
  // Profile tag editor modal state. Draft selections are only committed on Apply.
  readonly profileTagModalOpen = signal<boolean>(false);
  readonly profileTagSearch = signal<string>('');
  readonly draftProfileTagIds = signal<Set<number>>(new Set());
  readonly filteredProfileTags = computed<Tag[]>(() => {
    const query = this.profileTagSearch().trim().toLowerCase();
    const tags = this.allTags();
    if (!query) return tags;
    return tags.filter((tag) => tag.name.toLowerCase().includes(query));
  });
  openProfileTagModal(): void {
    this.draftProfileTagIds.set(new Set(this.selectedTagIds));
    this.profileTagSearch.set('');
    this.profileTagModalOpen.set(true);
  }
  closeProfileTagModal(): void {
    this.profileTagModalOpen.set(false);
    this.profileTagSearch.set('');
  }
  toggleDraftProfileTag(tagId: number): void {
    const next = new Set(this.draftProfileTagIds());
    if (next.has(tagId)) {
      next.delete(tagId);
    } else {
      next.add(tagId);
    }
    this.draftProfileTagIds.set(next);
  }
  clearDraftProfileTags(): void {
    this.draftProfileTagIds.set(new Set());
  }
  applyProfileTagModal(): void {
    this.selectedTagIds = Array.from(this.draftProfileTagIds());
    this.closeProfileTagModal();
  }
  readonly copiedKey = signal<'id' | 'username' | 'email' | 'identity' | null>(null);
  private copyTimeout: ReturnType<typeof setTimeout> | null = null;
  readonly ProjectStatus = ProjectStatus;
  readonly TicketStatus = TicketStatus;
  readonly TicketDifficulty = TicketDifficulty;
  readonly ApplicationStatus = ApplicationStatus;
  activeTab: 'account' | 'liked' | 'projects' | 'tickets' | 'portfolio' = 'account';
  readonly projects = signal<Project[]>([]);
  readonly likedProjects = signal<Project[]>([]);
  readonly projectSearchQuery = signal<string>('');
  readonly projectSortOrder = signal<'newest' | 'oldest'>('newest');
  readonly selectedProjectStatus = signal<string>('ALL');
  readonly selectedProjectVisibility = signal<string>('ALL');
  readonly selectedProjectTagNames = signal<Set<string>>(new Set());
  readonly projectStatusOptions = [
    { label: 'All Statuses', value: 'ALL' },
    { label: 'WIP', value: ProjectStatus.WIP },
    { label: 'Finished', value: ProjectStatus.Finished },
    { label: 'Frozen', value: ProjectStatus.Frozen },
    { label: 'Cancelled', value: ProjectStatus.Cancelled },
  ];
  readonly projectVisibilityOptions = [
    { label: 'All Visibilities', value: 'ALL' },
    { label: 'Public', value: ProjectVisibility.Public },
    { label: 'Private', value: ProjectVisibility.Private },
  ];
  getProjectTagName(tag: Tag | string): string {
    return typeof tag === 'string' ? tag : tag.name;
  }
  readonly availableProjectTags = computed<string[]>(() => {
    const names = new Set<string>();
    for (const tag of this.allTags()) {
      if (tag?.name) names.add(tag.name);
    }
    for (const project of this.projects()) {
      for (const rawTag of project.tags ?? []) {
        const tagName = this.getProjectTagName(rawTag);
        if (tagName) names.add(tagName);
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  });
  readonly filteredProjects = computed<Project[]>(() => {
    const query = this.projectSearchQuery().trim().toLowerCase();
    const statusFilter = this.selectedProjectStatus();
    const visibilityFilter = this.selectedProjectVisibility();
    const activeTags = this.selectedProjectTagNames();
    const sortOrder = this.projectSortOrder();
    const matches = this.projects().filter((project) => {
      const nameMatch = !query || (project.name ?? '').toLowerCase().includes(query);
      const statusMatch =
        statusFilter === 'ALL' ||
        String(project.status ?? '').toLowerCase() === String(statusFilter).toLowerCase();
      const visibilityMatch =
        visibilityFilter === 'ALL' ||
        String(project.visibility ?? '').toLowerCase() === String(visibilityFilter).toLowerCase();
      const projectTagNames = (project.tags ?? [])
        .map((t) => this.getProjectTagName(t))
        .filter(Boolean);
      const tagMatch =
        activeTags.size === 0 || projectTagNames.some((tagName) => activeTags.has(tagName));
      return nameMatch && statusMatch && visibilityMatch && tagMatch;
    });
    return [...matches].sort((a, b) => {
      const aDate = a.id || 0;
      const bDate = b.id || 0;
      return sortOrder === 'newest' ? bDate - aDate : aDate - bDate;
    });
  });
  toggleProjectTag(tagName: string): void {
    const next = new Set(this.selectedProjectTagNames());
    if (next.has(tagName)) {
      next.delete(tagName);
    } else {
      next.add(tagName);
    }
    this.selectedProjectTagNames.set(next);
  }
  clearProjectFilters(): void {
    this.projectSearchQuery.set('');
    this.projectSortOrder.set('newest');
    this.selectedProjectStatus.set('ALL');
    this.selectedProjectVisibility.set('ALL');
    this.selectedProjectTagNames.set(new Set());
  }
  selectPortfolioProject(projectId: number | null): void {
    this.selectedPortfolioProjectId.set(projectId);
  }
  copyField(key: 'id' | 'username' | 'email', value: string | number | undefined): void {
    if (value === undefined || value === null) return;
    this.writeToClipboard(key, String(value));
  }
  copyIdentity(): void {
    const user = this.profile();
    if (!user) return;
    const text = [`ID: ${user.id}`, `Username: ${user.username}`, `Email: ${user.email}`].join(
      '\n',
    );
    this.writeToClipboard('identity', text);
  }
  private writeToClipboard(key: 'id' | 'username' | 'email' | 'identity', text: string): void {
    if (!navigator.clipboard?.writeText) {
      console.warn('Clipboard API unavailable in this browser context.');
      return;
    }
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
  ngOnInit(): void {
    const currentUserId = this.authService.currentUser()?.userId;
    if (!currentUserId) {
      this.errorMessage.set('User is not logged in.');
      this.isLoading.set(false);
      return;
    }
    this.userService.getUser(currentUserId).subscribe({
      next: (data) => {
        this.profile.set(data);
        this.usernameInput.set(data.username ?? '');
        this.firstNameInput.set(data.firstName ?? '');
        this.lastNameInput.set(data.lastName ?? '');
        this.bioInput.set(data.bio ?? '');
        this.syncSelectedTagIdsFromProfile();
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Failed to fetch user profile:', err);
        this.errorMessage.set('Failed to load user profile information.');
        this.isLoading.set(false);
      },
    });
    this.projectService.getProjectsByUser(currentUserId).subscribe({
      next: (projectsData) => {
        this.projects.set(projectsData ?? []);
        this.loadMyTickets(currentUserId, projectsData ?? []);
      },
      error: (err) => {
        console.error('Failed to fetch user projects:', err);
        this.myTickets.set([]);
      },
    });
    this.projectService.getLikedProjects().subscribe({
      next: (likedData) => {
        this.likedProjects.set(likedData ?? []);
      },
      error: (err) => {
        console.error('Failed to fetch liked projects:', err);
      },
    });
    this.isLoadingApplications.set(true);
    this.http
      .get<UserApplicationSummary[]>(`${this.apiBaseUrl}/api/Tickets/applications/user/${currentUserId}`)
      .pipe(catchError(() => of([] as UserApplicationSummary[])))
      .subscribe({
        next: (apps) => {
          const safeApps = apps ?? [];
          this.myApplications.set(safeApps);
          this.syncPortfolioFromApplications(safeApps);
          this.isLoadingApplications.set(false);
        },
      });
    this.fetchTags();
  }
  private syncPortfolioFromApplications(apps: UserApplicationSummary[]): void {
    const accepted = apps.filter((a) => String(a.status).toLowerCase() === 'accepted');
    const projectMap = new Map<number, Project>();
    for (const app of accepted) {
      if (!projectMap.has(app.projectId)) {
        projectMap.set(app.projectId, {
          id: app.projectId,
          name: app.projectName,
          description: '',
          status: ProjectStatus.WIP,
          visibility: ProjectVisibility.Public,
          createdByUserId: 0,
          tags: [],
        } as unknown as Project);
      }
    }
    this.portfolioProjects.set(Array.from(projectMap.values()));
    const fallbackTickets = accepted.map(
      (app) =>
        ({
          id: app.ticketId,
          name: app.ticketName,
          projectId: app.projectId,
          status: TicketStatus.Taken,
          difficulty: TicketDifficulty.Medium,
          description: app.decisionNote ?? '',
          tags: [] as TicketTag[],
          applications: [] as TicketApplication[],
        }) as unknown as TicketModel,
    );
    this.portfolioTickets.set(fallbackTickets);
    if (accepted.length === 0) return;
    const uniqueTicketIds = Array.from(new Set(accepted.map((a) => a.ticketId)));
    forkJoin(
      uniqueTicketIds.map((ticketId) =>
        this.http
          .get<TicketModel>(`${this.apiBaseUrl}/api/Tickets/${ticketId}`)
          .pipe(catchError(() => of(null))),
      ),
    ).subscribe({
      next: (fetchedTickets) => {
        const byId = new Map<number, TicketModel>();
        for (const t of fetchedTickets) {
          if (t && typeof t.id === 'number') {
            byId.set(t.id, {
              ...t,
              // status: this.normalizeTicketStatus(t.status),
            });
          }
        }
        const hydrated = fallbackTickets.map((stub) => byId.get(stub.id) ?? stub);
        this.portfolioTickets.set(hydrated);
      },
    });
  }
  private loadMyTickets(_userId: number, _ownedProjects: Project[]): void {
    this.isLoadingMyTickets.set(true);
    this.http
      .get<OwnerTicketSummary[]>(`${this.apiBaseUrl}/api/Tickets/mine`)
      .pipe(catchError(() => of([] as OwnerTicketSummary[])))
      .subscribe({
        next: (list) => {
          this.myTickets.set(list ?? []);
          this.isLoadingMyTickets.set(false);
        },
      });
  }
  fetchTags() {
    this.http.get<Tag[]>(`${this.apiBaseUrl}/api/Tags`).subscribe({
      next: (tags) => {
        this.allTags.set(tags);
        this.syncSelectedTagIdsFromProfile();
      },
      error: (err) => {
        console.error('Failed to load tags from backend:', err);
      },
    });
  }
  private syncSelectedTagIdsFromProfile(): void {
    const currentProfile = this.profile() as (User & { tagIds?: number[] }) | null;
    const catalog = this.allTags();
    if (!currentProfile || catalog.length === 0) return;
    const validCatalogIds = new Set(catalog.map((t) => t.id));
    if (Array.isArray(currentProfile.tagIds)) {
      const ids = currentProfile.tagIds
        .map((id) => Number(id))
        .filter((id) => validCatalogIds.has(id));
      this.selectedTagIds = Array.from(new Set(ids));
      return;
    }
    const userTags = currentProfile.tags ?? [];
    const tagNameToId = new Map<string, number>(catalog.map((t) => [t.name.toLowerCase(), t.id]));
    const resolvedIds = userTags
      .map((name) => tagNameToId.get(name.toLowerCase()))
      .filter((id): id is number => typeof id === 'number');
    this.selectedTagIds = Array.from(new Set(resolvedIds));
  }
  getTagName(id: number): string {
    const tag = this.allTags().find((t) => t.id === id);
    return tag ? tag.name : '';
  }
  removeTag(tagIdToRemove: number) {
    this.selectedTagIds = this.selectedTagIds.filter((id) => id !== tagIdToRemove);
  }
  clearTags() {
    this.selectedTagIds = [];
  }
  saveChanges(): void {
    const currentUser = this.profile();
    if (!currentUser || this.isSaving()) return;
    const trimmedUsername = this.usernameInput().trim();
    if (!trimmedUsername) {
      this.saveError.set('Username cannot be empty.');
      this.saveSuccess.set(null);
      return;
    }
    const numericTagIds = this.selectedTagIds
      .map((id) => Number(id))
      .filter((id) => Number.isInteger(id) && id > 0);
    this.isSaving.set(true);
    this.saveSuccess.set(null);
    this.saveError.set(null);
    const payload = {
      username: trimmedUsername,
      firstName: this.firstNameInput().trim(),
      lastName: this.lastNameInput().trim(),
      bio: this.bioInput(),
      tagIds: numericTagIds,
    };
    this.http
      .put<User & { tagIds?: number[] }>(
        `${this.apiBaseUrl}/api/Users/${currentUser.id}`,
        payload,
      )
      .subscribe({
        next: (updatedUser) => {
          const resolvedIds = Array.isArray(updatedUser.tagIds)
            ? updatedUser.tagIds.map((id) => Number(id))
            : numericTagIds;
          const updatedTagNames = resolvedIds
            .map((id) => this.allTags().find((t) => t.id === id)?.name)
            .filter((name): name is string => Boolean(name));
          const mergedUser: User & { tagIds?: number[] } = {
            ...currentUser,
            ...updatedUser,
            tagIds: resolvedIds,
            tags: updatedUser.tags ?? updatedTagNames,
          };
          this.profile.set(mergedUser);
          if (mergedUser.username) {
            this.authService.updateCurrentUserUsername(mergedUser.username);
          }
          this.usernameInput.set(mergedUser.username ?? '');
          this.firstNameInput.set(mergedUser.firstName ?? '');
          this.lastNameInput.set(mergedUser.lastName ?? '');
          this.bioInput.set(mergedUser.bio ?? '');
          this.selectedTagIds = resolvedIds;
          this.isSaving.set(false);
          this.saveSuccess.set('Profile changes saved.');
        },
        error: (err) => {
          console.error('Failed to update profile:', err);
          this.isSaving.set(false);
          this.saveError.set(err?.error?.message ?? 'Failed to save changes.');
        },
      });
  }
  private normalizeTicketStatus(status: unknown): TicketStatus {
    const s = String(status ?? '').toLowerCase();
    if (s === 'done') return TicketStatus.Done;
    if (s === 'inreview' || s === 'in_review' || s === 'in review') return TicketStatus.InReview;
    if (s === 'open') return TicketStatus.Open;
    return TicketStatus.Taken;
  }
}
