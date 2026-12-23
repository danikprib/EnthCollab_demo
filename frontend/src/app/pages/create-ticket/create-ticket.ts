import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Tag } from '../../shared/models/tag';
import { TicketDifficulty, TicketStatus } from '../../shared/models/ticket';
import { environment } from '../../../environments/environment';


@Component({
  selector: 'app-create-ticket',
  imports: [CommonModule, FormsModule],
  templateUrl: './create-ticket.html',
  styleUrl: './create-ticket.css',
})
export class CreateTicket implements OnInit {
  private readonly apiBaseUrl = environment.apiUrl.replace(/\/+$/, '');
  private http = inject(HttpClient);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  projectId: number | null = null;
  ticketName = '';
  ticketStatus: TicketStatus = TicketStatus.Open;
  ticketDifficulty: TicketDifficulty = TicketDifficulty.Medium;
  description = '';
  assignedUserId: number | null = null;
  deliverableUrl = '';
  deliverableNote = '';
  ownerFeedback = '';

  readonly statusOptions = [
    { label: 'Open', value: TicketStatus.Open },
    { label: 'Taken', value: TicketStatus.Taken },
    { label: 'Done', value: TicketStatus.Done },
  ];

  readonly difficultyOptions = [
    { label: 'Easy', value: TicketDifficulty.Easy },
    { label: 'Medium', value: TicketDifficulty.Medium },
    { label: 'Hard', value: TicketDifficulty.Hard },
    { label: 'Advanced', value: TicketDifficulty.Advanced },
  ];

  readonly allTags = signal<Tag[]>([]);
  selectedTagIds: number[] = [];

  ngOnInit(): void {
    const rawProjectId =
      this.route.snapshot.queryParamMap.get('projectId') ??
      this.route.snapshot.paramMap.get('projectId') ??
      this.route.snapshot.paramMap.get('id');
    const parsedId = Number(rawProjectId);
    if (rawProjectId && Number.isInteger(parsedId) && parsedId > 0) {
      this.projectId = parsedId;
    }

    this.fetchTags();
  }

  fetchTags(): void {
    this.http.get<Tag[]>(`${this.apiBaseUrl}/api/Tags`).subscribe({
      next: (tags) => {
        console.log('Tags fetched successfully:', tags);
        this.allTags.set(tags);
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

  addTag(event: Event): void {
    const selectElement = event.target as HTMLSelectElement;
    const tagId = Number(selectElement.value);

    if (tagId && !this.selectedTagIds.includes(tagId)) {
      this.selectedTagIds.push(tagId);
      selectElement.value = '';
    }
  }

  removeTag(tagIdToRemove: number): void {
    this.selectedTagIds = this.selectedTagIds.filter((id) => id !== tagIdToRemove);
  }

  clearTags(): void {
    this.selectedTagIds = [];
  }

  onSubmit(): void {
    if (!this.projectId) {
      alert('Missing project ID.');
      return;
    }

    const payload = {
      projectId: this.projectId,
      name: this.ticketName,
      status: this.ticketStatus,
      difficulty: this.ticketDifficulty,
      description: this.description,
      assignedUserId: this.assignedUserId,
      deliverableUrl: this.deliverableUrl.trim() || null,
      deliverableNote: this.deliverableNote.trim() || null,
      ownerFeedback: this.ownerFeedback.trim() || null,
      tagIds: this.selectedTagIds,
    };

    this.http.post(`${this.apiBaseUrl}/api/Tickets`, payload).subscribe({
      next: (response) => {
        console.log('Ticket created successfully!', response);
        this.router.navigate(['/project', this.projectId]);
      },
      error: (err) => {
        console.error('Error creating ticket:', err);
        alert(err.error?.title || err.error?.message || 'Failed to create ticket.');
      },
    });
  }
}
