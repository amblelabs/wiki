const API_BASE_URL = (
  import.meta.env.PUBLIC_EDITOR_API_URL || 'https://wiki.amblelabs.dev'
).replace(/\/+$/, '');

export interface EditorSession {
  authenticated: boolean;
  login?: string;
  canRead: boolean;
  canWrite: boolean;
  repository?: string;
}

export interface EditorFile {
  path: string;
  sha: string;
  content: string;
}

export interface EditorSaveResult {
  ok: true;
  path: string;
  sha: string;
  commitSha?: string;
  commitUrl?: string;
}

interface ApiErrorBody {
  error?: string;
  code?: string;
}

export class EditorApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'EditorApiError';
  }
}

async function getApiError(response: Response, fallback: string) {
  let body: ApiErrorBody | undefined;
  try {
    body = (await response.json()) as ApiErrorBody;
  } catch {
    // Use the fallback for non-JSON responses.
  }

  return new EditorApiError(
    typeof body?.error === 'string' ? body.error : fallback,
    response.status,
    body?.code,
  );
}

export function beginGitHubLogin() {
  window.location.assign(`${API_BASE_URL}/api/auth/login`);
}

export async function getEditorSession(): Promise<EditorSession> {
  const response = await fetch(`${API_BASE_URL}/api/session`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });

  if (response.status === 401) {
    return { authenticated: false, canRead: false, canWrite: false };
  }
  if (!response.ok) throw await getApiError(response, 'Could not load the GitHub session.');

  const session = (await response.json()) as EditorSession;
  if (typeof session.authenticated !== 'boolean') {
    throw new Error('The editor API returned an invalid session response.');
  }
  return {
    ...session,
    canRead: session.canRead === true,
    canWrite: session.canWrite === true,
  };
}

export async function getEditorFile(path: string): Promise<EditorFile> {
  const url = new URL(`${API_BASE_URL}/api/file`);
  url.searchParams.set('path', path);

  const response = await fetch(url, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw await getApiError(response, 'Could not load the Markdown document.');

  const file = (await response.json()) as EditorFile;
  if (
    typeof file.path !== 'string' ||
    typeof file.sha !== 'string' ||
    typeof file.content !== 'string'
  ) {
    throw new Error('The editor API returned an invalid document.');
  }
  return file;
}

export async function saveEditorFile(input: {
  path: string;
  content: string;
  sha: string;
  message: string;
}): Promise<EditorSaveResult> {
  const response = await fetch(`${API_BASE_URL}/api/file`, {
    method: 'PUT',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) throw await getApiError(response, 'Could not save the Markdown document.');

  const result = (await response.json()) as EditorSaveResult;
  if (result.ok !== true || typeof result.sha !== 'string') {
    throw new Error('The editor API returned an invalid save response.');
  }
  return result;
}

export async function endGitHubSession() {
  const response = await fetch(`${API_BASE_URL}/api/logout`, {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw await getApiError(response, 'Could not sign out of GitHub.');
}
