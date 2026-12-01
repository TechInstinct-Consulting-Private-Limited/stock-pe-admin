import type { ApiRequest } from "@/services/api-client";

export type Tutorial = {
  id?: string;
  key: string;
  title: string;
  description: string;
  icon: string;
  accent: string;
  background: string;
  displayOrder: number;
  isPublished: boolean;
  hasVideo: boolean;
  videoDurationSeconds?: number | null;
  updatedAt?: string;
};

export function listTutorials(request: ApiRequest) {
  return request<{ tutorials?: Tutorial[] }>("/admin/tutorials");
}

export function saveTutorial(request: ApiRequest, tutorial: Tutorial) {
  return request<{ tutorial: Tutorial }>(`/admin/tutorials/${encodeURIComponent(tutorial.key)}`, {
    method: "PUT",
    body: JSON.stringify(tutorial),
  });
}

export function createTutorialVideoUpload(request: ApiRequest, key: string, file: File) {
  return request<{ upload: { objectKey: string; uploadUrl: string; contentType: string; contentLength: number } }>(`/admin/tutorials/${encodeURIComponent(key)}/video-upload`, {
    method: "POST",
    body: JSON.stringify({ filename: file.name, contentType: file.type, contentLength: file.size }),
  });
}

export function completeTutorialVideoUpload(request: ApiRequest, key: string, upload: { objectKey: string; contentType: string; contentLength: number }) {
  return request<{ tutorial: Tutorial }>(`/admin/tutorials/${encodeURIComponent(key)}/video-upload/complete`, {
    method: "POST",
    body: JSON.stringify(upload),
  });
}
