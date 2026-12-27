import { Tag } from './tag';

export enum TicketStatus {
  Open = 'Open',
  Taken = 'Taken',
  InReview = 'InReview',
  Done = 'Done',
}

export enum TicketDifficulty {
  Easy = 'Easy',
  Medium = 'Medium',
  Hard = 'Hard',
  Advanced = 'Advanced',
}

export enum ApplicationStatus {
  Pending = 'Pending',
  Accepted = 'Accepted',
  Rejected = 'Rejected',
}

export interface TicketAssignee {
  id: number;
  username: string;
}

export interface TicketApplication {
  id: number;
  ticketId: number;
  applicantUserId: number;
  applicantUser?: TicketAssignee | null;
  message: string;
  status: ApplicationStatus;
  decisionNote?: string | null;
  createdAt?: string;
  reviewedAt?: string | null;
}

export type TicketTag = Tag | string;

export interface Ticket {
  id: number;
  projectOwnerId?: number;
  name: string;
  status: TicketStatus;
  difficulty: TicketDifficulty;
  description: string;
  projectId: number;
  assignedUserId?: number | null;
  assignedUser?: TicketAssignee | null;
  deliverableUrl?: string | null;
  deliverableNote?: string | null;
  ownerFeedback?: string | null;
  tags: TicketTag[];
  applications?: TicketApplication[];
}
