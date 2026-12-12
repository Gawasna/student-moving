import { io, Socket } from 'socket.io-client';
import { presenceService } from '../../services/presence.service';
import { authFetch } from '../../services/http';
import { getSocketOrigin } from '../../services/api-url';
import type {
  ApiResponse,
  ChatAttachmentUploadResponse,
  ChatMessageDTO,
  ChatMessagePageDTO,
  ChatReadReceiptEvent,
  ChatRoomDTO,
  CoordinatorAssignmentDTO,
  CoordinatorInboxContactDTO,
  CoordinatorQueueItemDTO,
  JobStatus,
  SendChatMessageRequest,
} from '@student-moving/shared';

async function requestJson<T>(
  url: string,
  token: string,
  init?: RequestInit
): Promise<T> {
  const res = await authFetch(url, {
    fallbackToken: token,
    init: {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    },
  });
  const json = (await res.json()) as ApiResponse<T>;
  if (!res.ok || !json.success) {
    throw new Error(json.error?.message || `Request failed (${res.status})`);
  }
  return json.data as T;
}

let socketInstance: Socket | null = null;
let socketToken: string | null = null;
const attachmentBlobCache = new Map<string, Promise<string>>();

export function clearAttachmentBlobCache(): void {
  for (const promise of attachmentBlobCache.values()) {
    void promise.then((url) => URL.revokeObjectURL(url)).catch(() => {});
  }
  attachmentBlobCache.clear();
}

export function connectRealtimeSocket(token: string): Socket {
  if (socketInstance && socketToken === token) {
    if (socketInstance.disconnected) {
      socketInstance.connect();
    }
    return socketInstance;
  }
  if (socketInstance) {
    socketInstance.disconnect();
  }
  socketToken = token;
  socketInstance = io(getSocketOrigin(), {
    auth: { token, clientKind: 'WINDOW' },
    transports: ['websocket', 'polling'],
    autoConnect: true,
  });
  presenceService.attach(socketInstance, token);
  return socketInstance;
}

export function disconnectRealtimeSocket(): void {
  presenceService.detach();
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
    socketToken = null;
  }
  clearAttachmentBlobCache();
}

export function getRealtimeSocket(): Socket | null {
  return socketInstance;
}

export const chatService = {
  getOrCreateMyRoom(token: string): Promise<ChatRoomDTO> {
    return requestJson<ChatRoomDTO>('/api/chat/rooms/me', token);
  },

  listRooms(token: string): Promise<ChatRoomDTO[]> {
    return requestJson<ChatRoomDTO[]>('/api/chat/rooms', token);
  },

  listCoordinatorInbox(token: string): Promise<CoordinatorInboxContactDTO[]> {
    return requestJson<CoordinatorInboxContactDTO[]>('/api/chat/coordinator/inbox', token);
  },

  listStaffContacts(token: string): Promise<CoordinatorInboxContactDTO[]> {
    return requestJson<CoordinatorInboxContactDTO[]>('/api/chat/staff/contacts', token);
  },

  openDirectRoom(token: string, targetStaffId: string): Promise<ChatRoomDTO> {
    return requestJson<ChatRoomDTO>('/api/chat/rooms/direct', token, {
      method: 'POST',
      body: JSON.stringify({ targetStaffId }),
    });
  },

  async listMessagesPage(
    token: string,
    roomId: string,
    limit = 50,
    before?: string
  ): Promise<ChatMessagePageDTO> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (before) {
      params.set('before', before);
    }
    const res = await authFetch(
      `/api/chat/rooms/${encodeURIComponent(roomId)}/messages?${params.toString()}`,
      {
        fallbackToken: token,
        init: {
          headers: {
            'Content-Type': 'application/json',
          },
        },
      }
    );
    const json = (await res.json()) as ApiResponse<ChatMessageDTO[]>;
    if (!res.ok || !json.success) {
      throw new Error(json.error?.message || `Request failed (${res.status})`);
    }
    return {
      items: json.data ?? [],
      hasMore: Boolean(json.meta?.hasMore),
      nextCursor: typeof json.meta?.nextCursor === 'string' ? json.meta.nextCursor : null,
    };
  },

  listMessages(token: string, roomId: string, limit = 50): Promise<ChatMessageDTO[]> {
    return requestJson<ChatMessageDTO[]>(
      `/api/chat/rooms/${encodeURIComponent(roomId)}/messages?limit=${limit}`,
      token
    );
  },

  sendMessage(
    token: string,
    roomId: string,
    payload: SendChatMessageRequest
  ): Promise<ChatMessageDTO> {
    return requestJson<ChatMessageDTO>(
      `/api/chat/rooms/${encodeURIComponent(roomId)}/messages`,
      token,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  listCoordinatorQueue(token: string): Promise<CoordinatorQueueItemDTO[]> {
    return requestJson<CoordinatorQueueItemDTO[]>('/api/chat/coordinator/queue', token);
  },

  claimRoom(token: string, roomId: string): Promise<CoordinatorAssignmentDTO> {
    return requestJson<CoordinatorAssignmentDTO>(
      `/api/chat/rooms/${encodeURIComponent(roomId)}/claim`,
      token,
      { method: 'POST' }
    );
  },

  releaseRoom(token: string, roomId: string): Promise<{ released: boolean }> {
    return requestJson<{ released: boolean }>(
      `/api/chat/rooms/${encodeURIComponent(roomId)}/release`,
      token,
      { method: 'POST' }
    );
  },

  markRoomAsRead(token: string, roomId: string): Promise<ChatReadReceiptEvent> {
    return requestJson<ChatReadReceiptEvent>(
      `/api/chat/rooms/${encodeURIComponent(roomId)}/read`,
      token,
      { method: 'POST' }
    );
  },

  async uploadAttachment(
    token: string,
    roomId: string,
    file: File
  ): Promise<ChatAttachmentUploadResponse> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await authFetch(`/api/chat/rooms/${encodeURIComponent(roomId)}/attachments`, {
      fallbackToken: token,
      init: {
        method: 'POST',
        body: formData,
      },
    });
    const json = (await res.json()) as ApiResponse<ChatAttachmentUploadResponse>;
    if (!res.ok || !json.success || !json.data) {
      throw new Error(json.error?.message || `Upload failed (${res.status})`);
    }
    return json.data;
  },

  fetchAttachmentBlobUrl(token: string, storageKey: string): Promise<string> {
    const cacheKey = `${token}:${storageKey}`;
    const existing = attachmentBlobCache.get(cacheKey);
    if (existing) {
      return existing;
    }

    const safePath = storageKey
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');

    const pending = authFetch(`/api/files/${safePath}`, {
      fallbackToken: token,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Failed to load image (${res.status})`);
        }
        const blob = await res.blob();
        return URL.createObjectURL(blob);
      })
      .catch((err) => {
        attachmentBlobCache.delete(cacheKey);
        throw err;
      });

    attachmentBlobCache.set(cacheKey, pending);
    return pending;
  },

  confirmJobCompletion(
    token: string,
    jobId: string
  ): Promise<{ status: JobStatus; version: number }> {
    return requestJson<{ status: JobStatus; version: number }>(
      `/api/jobs/${encodeURIComponent(jobId)}/confirm-completion`,
      token,
      { method: 'POST' }
    );
  },

  closeJob(
    token: string,
    jobId: string
  ): Promise<{ status: JobStatus; version: number }> {
    return requestJson<{ status: JobStatus; version: number }>(
      `/api/jobs/${encodeURIComponent(jobId)}/close`,
      token,
      { method: 'POST' }
    );
  },

  reopenJob(
    token: string,
    jobId: string,
    reopenedReason: string,
    targetStatus?: JobStatus
  ): Promise<{ status: JobStatus; version: number }> {
    return requestJson<{ status: JobStatus; version: number }>(
      `/api/jobs/${encodeURIComponent(jobId)}/reopen`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({ reopenedReason, targetStatus }),
      }
    );
  },
};
