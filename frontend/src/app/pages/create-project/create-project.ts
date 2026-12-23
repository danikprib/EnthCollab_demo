import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Tag } from '../../shared/models/tag';
import { ProjectStatus, ProjectVisibility } from '../../shared/models/project';
import { ProjectDraftState } from '../../shared/models/agent';
import { AgentService } from '../../core/services/agent.service';
import { API_URL } from '../../app.config';
import {
  LucideChevronLeft,
  LucideChevronRight,
  LucideUpload,
  LucideAlertTriangle,
  LucidePlus,
  LucideX,
} from '@lucide/angular';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-create-project',
  imports: [
    CommonModule,
    FormsModule,
    LucideChevronLeft,
    LucideChevronRight,
    LucideUpload,
    LucideAlertTriangle,
    LucidePlus,
    LucideX,
  ],
  templateUrl: './create-project.html',
  styleUrl: './create-project.css',
})
export class CreateProject implements OnInit {
  private http = inject(HttpClient);
  private router = inject(Router);
  private agentService = inject(AgentService);
  private apiUrl = inject(API_URL);

  projectName = '';
  projectStatus = ProjectStatus.WIP;
  projectVisibility = ProjectVisibility.Public;
  description = '';
  hazard = '';
  statusNote = '';

  readonly statusOptions = [
    { label: 'Work In Progress', value: ProjectStatus.WIP },
    { label: 'Finished', value: ProjectStatus.Finished },
    { label: 'Frozen', value: ProjectStatus.Frozen },
    { label: 'Cancelled', value: ProjectStatus.Cancelled },
  ];

  readonly visibilityOptions = [
    { label: 'Public', value: ProjectVisibility.Public },
    { label: 'Private', value: ProjectVisibility.Private },
  ];

  readonly allTags = signal<Tag[]>([]);
  selectedTagIds: number[] = [];

  private draftTagNames: string[] = [];

  ngOnInit() {
    this.loadDraft();
    this.fetchTags();
  }

  private loadDraft() {
    const draft =
      this.agentService.consumePendingDraft() ??
      (history.state?.draft as ProjectDraftState | undefined) ??
      null;
    if (!draft) return;

    this.projectName = draft.name ?? '';
    this.description = draft.description ?? '';
    this.hazard = draft.hazard ?? '';
    this.draftTagNames = draft.tags ?? [];
  }

  private applyDraftTags() {
    if (this.draftTagNames.length === 0) return;

    const wanted = new Set(this.draftTagNames.map((n) => n.toLowerCase()));
    this.selectedTagIds = this.allTags()
      .filter((tag) => wanted.has(tag.name.toLowerCase()))
      .map((tag) => tag.id);
    this.draftTagNames = [];
  }

  fetchTags() {
    this.http.get<Tag[]>(`${this.apiUrl}/api/Tags`).subscribe({
      next: (tags) => {
        this.allTags.set(tags);
        this.applyDraftTags();
      },
      error: (err) => {
        console.error('Failed to load tags from backend. Check CORS or backend URL.', err);
      },
    });
  }

  get availableTags(): Tag[] {
    return this.allTags().filter((tag) => !this.selectedTagIds.includes(tag.id));
  }

  getTagName(id: number): string {
    const tag = this.allTags().find((t) => t.id === id);
    return tag ? tag.name : '';
  }

  addTag(event: Event) {
    const selectElement = event.target as HTMLSelectElement;
    const tagId = Number(selectElement.value);

    if (tagId && !this.selectedTagIds.includes(tagId)) {
      this.selectedTagIds.push(tagId);
      selectElement.value = '';
    }
  }

  removeTag(tagIdToRemove: number) {
    this.selectedTagIds = this.selectedTagIds.filter((id) => id !== tagIdToRemove);
  }

  clearTags() {
    this.selectedTagIds = [];
  }

  onSubmit() {
    const payload = {
      name: this.projectName,
      status: this.projectStatus,
      visibility: this.projectVisibility,
      description: this.description,
      statusNote: this.statusNote,
      hazard: this.hazard,
      tagIds: this.selectedTagIds,
    };

    this.http.post(`${this.apiUrl}/api/Projects`, payload).subscribe({
      next: (response) => {
        console.log('Project created successfully!', response);
        this.router.navigate(['/projects']);
      },
      error: (err) => {
        console.error('Error creating project:', err);
        alert(err.error?.title || 'Failed to create project.');
      },
    });
  }
}