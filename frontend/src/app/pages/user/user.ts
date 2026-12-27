import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CommonModule, DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { catchError, of } from 'rxjs';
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
  LucideCopy,
  LucideCheck,
} from '@lucide/angular';
import { Project, ProjectStatus, ProjectVisibility } from '../../shared/models/project';
import { Tag } from '../../shared/models/tag';
import { User as UserModel } from '../../shared/models/user';
import { UserService } from '../../core/services/user.service';
import { ProjectService } from '../../core/services/project.service';
import { AuthService } from '../../core/services/auth.service';
import { environment } from '../../../environments/environment';

export type PublicProfileTab = 'overview' | 'projects' | 'liked' | 'tickets' | 'portfolio';

export interface PublicTicketItem {
  id: number;
  name: string;
  status: string;
  difficulty?: string;
  projectId: number;
  projectName: string;
  assignedUserId?: number | null;
}

export interface PublicApplicationItem {
  id?: number;
  applicationId?: number;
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
  selector: 'app-user',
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
    LucideCopy,
    LucideCheck,
  ],
  templateUrl: './user.html',
  styleUrl: './user.css',
})
export class User implements OnInit {
  private readonly apiBaseUrl = environment.apiUrl.replace(/\/+$/, '');
  private route = inject(ActivatedRoute);
  private http = inject(HttpClient);
  private userService = inject(UserService);
  private projectService = inject(ProjectService);
  private authService = inject(AuthService);

  readonly profile = signal<(UserModel & { tagIds?: number[] }) | null>(null);
  readonly projects = signal<Project[]>([]);
  readonly visibleProjects = computed<Project[]>(() => {
    const all = this.projects();
    if (this.isOwnProfile()) {
      return all;
    }

    return all.filter((project) => String(project.visibility ?? '').toLowerCase() === 'public');
  });

  readonly likedProjects = signal<Project[]>([]);
  readonly isLoadingLiked = signal<boolean>(false);

  readonly tickets = signal<PublicTicketItem[]>([]);
  readonly isLoadingTickets = signal<boolean>(false);

  readonly applications = signal<PublicApplicationItem[]>([]);
  readonly isLoadingApplications = signal<boolean>(false);
  readonly selectedPortfolioProjectId = signal<number | null>(null);

  readonly acceptedApplications = computed(() =>
    this.applications().filter((a) => String(a.status).toLowerCase() === 'accepted'),
  );

  readonly pendingApplications = computed(() =>
    this.applications().filter((a) => String(a.status).toLowerCase() === 'pending'),
  );

  readonly rejectedApplications = computed(() =>
    this.applications().filter((a) => String(a.status).toLowerCase() === 'rejected'),
  );

  readonly portfolioProjects = computed(() => {
    const map = new Map<number, { id: number; name: string; count: number }>();
    for (const app of this.acceptedApplications()) {
      const existing = map.get(app.projectId);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(app.projectId, { id: app.projectId, name: app.projectName, count: 1 });
      }
    }
    return Array.from(map.values());
  });

  readonly filteredPortfolioTickets = computed(() => {
    const selectedId = this.selectedPortfolioProjectId();
    const accepted = this.acceptedApplications();
    if (selectedId === null) return accepted;
    return accepted.filter((a) => a.projectId === selectedId);
  });

  readonly allTags = signal<Tag[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly isOwnProfile = signal<boolean>(false);

  readonly ProjectStatus = ProjectStatus;
  readonly ProjectVisibility = ProjectVisibility;
  activeTab: PublicProfileTab = 'overview';

  readonly copiedKey = signal<'id' | 'username' | 'email' | 'identity' | null>(null);
  private copyTimeout: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.fetchTags();

    this.route.paramMap.subscribe((params) => {
      const rawId = params.get('userId');
      const targetUserId = Number(rawId);

      if (!rawId || !Number.isInteger(targetUserId) || targetUserId <= 0) {
        this.errorMessage.set('Invalid user ID.');
        this.isLoading.set(false);
        return;
      }

      const loggedInId = this.authService.currentUser()?.userId;
      const isOwn = loggedInId !== undefined && loggedInId === targetUserId;
      this.isOwnProfile.set(isOwn);

      this.activeTab = 'overview';
      this.selectedPortfolioProjectId.set(null);
      this.isLoading.set(true);
      this.errorMessage.set(null);

      this.userService.getUser(targetUserId).subscribe({
        next: (data) => {
          this.profile.set(data);
          this.isLoading.set(false);
        },
        error: (err) => {
          console.error('Failed to load user:', err);
          this.errorMessage.set(
            err?.status === 404 ? 'User not found.' : 'Failed to load user profile.',
          );
          this.isLoading.set(false);
        },
      });

      this.projectService.getProjectsByUser(targetUserId).subscribe({
        next: (projectsData) => this.projects.set(projectsData ?? []),
        error: (err) => console.error('Failed to load user projects:', err),
      });

      this.loadLikedProjects(targetUserId);
      this.loadTickets(targetUserId);
      this.loadApplications(targetUserId);
    });
  }

  private loadLikedProjects(userId: number): void {
    this.isLoadingLiked.set(true);
    this.http
      .get<Project[]>(`${this.apiBaseUrl}/api/Projects/liked/user/${userId}`)
      .pipe(catchError(() => of([] as Project[])))
      .subscribe({
        next: (likedData) => {
          this.likedProjects.set(likedData ?? []);
          this.isLoadingLiked.set(false);
        },
      });
  }

  private loadTickets(userId: number): void {
    this.isLoadingTickets.set(true);
    this.http
      .get<PublicTicketItem[]>(`${this.apiBaseUrl}/api/Tickets/owner/${userId}`)
      .pipe(catchError(() => of([] as PublicTicketItem[])))
      .subscribe({
        next: (list) => {
          this.tickets.set(list ?? []);
          this.isLoadingTickets.set(false);
        },
      });
  }

  private loadApplications(userId: number): void {
    this.isLoadingApplications.set(true);
    this.http
      .get<PublicApplicationItem[]>(`${this.apiBaseUrl}/api/Tickets/applications/user/${userId}`)
      .pipe(catchError(() => of([] as PublicApplicationItem[])))
      .subscribe({
        next: (apps) => {
          this.applications.set(apps ?? []);
          this.isLoadingApplications.set(false);
        },
      });
  }

  private fetchTags(): void {
    this.http
      .get<Tag[]>(`${this.apiBaseUrl}/api/Tags`)
      .pipe(catchError(() => of([] as Tag[])))
      .subscribe({
        next: (tags) => this.allTags.set(tags ?? []),
      });
  }

  getProjectTagName(tag: Tag | string): string {
    return typeof tag === 'string' ? tag : tag.name;
  }

  getResolvedTagNames(): string[] {
    const user = this.profile();
    if (!user) return [];

    if (Array.isArray(user.tags) && user.tags.length > 0) {
      return user.tags;
    }

    if (Array.isArray(user.tagIds) && user.tagIds.length > 0) {
      const catalog = this.allTags();
      return user.tagIds
        .map((id) => catalog.find((t) => t.id === id)?.name)
        .filter((name): name is string => Boolean(name));
    }

    return [];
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
    if (!navigator.clipboard?.writeText) return;

    navigator.clipboard
      .writeText(text)
      .then(() => {
        this.copiedKey.set(key);
        if (this.copyTimeout) clearTimeout(this.copyTimeout);
        this.copyTimeout = setTimeout(() => this.copiedKey.set(null), 1500);
      })
      .catch((err) => console.error('Failed to copy:', err));
  }
}