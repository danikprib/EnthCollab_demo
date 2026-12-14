import { Tag } from './tag';
import { Ticket } from './ticket';

export enum ProjectStatus {
  WIP = 'WIP',
  Finished = 'Finished',
  Cancelled = 'Cancelled',
  Frozen = 'Frozen',
}

export enum ProjectVisibility {
  Public = 'Public',
  Private = 'Private',
}

export type ProjectTag = Tag | string;

export interface Project {
  id: number;
  name: string;
  description: string;
  statusNote?: string | null;
  status: ProjectStatus;
  visibility?: ProjectVisibility;
  hazard?: string;
  createdByUserId?: number;
  ownerUsername?: string;
  likesCount?: number;
  likedByMe?: boolean;
  tags: ProjectTag[];
  tickets?: Ticket[];
}
