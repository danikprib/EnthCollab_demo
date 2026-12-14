export interface ChatUser {
  id: number;
  username: string;
}

export interface ChatSummary {
  id: number;
  otherUser: ChatUser;
  lastMessage?: string | null;
  lastMessageAt?: string;
}

export interface ChatMessage {
  id: number;
  chatId: number;
  senderUserId: number;
  senderUsername: string;
  content: string;
  sentAt: string;
}

export interface ChatDetail {
  id: number;
  otherUser: ChatUser;
  messages: ChatMessage[];
}
