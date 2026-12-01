'use client';

import { useEffect, useMemo, useState } from 'react';
import { type SerializedPageTree, useFumadocsLoader } from 'fumadocs-core/source/client';
import { DocsLayout } from 'fumadocs-ui/layouts/spacious';
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
} from 'fumadocs-ui/layouts/spacious/page';
import { MdxEditor } from '@fumadocs-editor/ui';
import { Provider, type ProviderProps } from '@/components/provider';
import { baseOptions } from '@/lib/layout.shared';
import { appName } from '@/lib/shared';
import { i18n } from '@/lib/i18n';
import { editorAssets } from '@/lib/editor-assets';
import {
  beginGitHubLogin,
  EditorApiError,
  endGitHubSession,
  getEditorFile,
  getEditorSession,
  saveEditorFile,
} from '@/lib/editor-api';

interface EditorDocument {
  path: string;
  url: string;
  lang: string;
  title: string;
  description: string;
  markdown: string;
  frontmatter: string | null;
  sha: string;
  assetDirectory: string;
  directoryFiles: EditorDirectoryManifest;
  canWrite: boolean;
  login: string;
}

interface EditorMetadata {
  path: string;
  url: string;
  title: string;
  description: string;
  assetDirectory: string;
}

interface EditorDirectoryEntry {
  name: string;
  type: 'file' | 'directory';
  url?: string;
}

interface EditorDirectoryManifest {
  directory: string;
  entries: EditorDirectoryEntry[];
}

type EditorState =
  | { status: 'loading' }
  | { status: 'auth-required'; message: string }
  | { status: 'ready'; document: EditorDocument }
  | { status: 'error'; message: string };

type SaveState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'saved'; commitUrl?: string }
  | { status: 'error'; message: string };

interface EditorPageProps extends ProviderProps {
  trees: Record<string, SerializedPageTree>;
}

const basePath = import.meta.env.BASE_URL.replace(/\/+$/, '');
const RETURN_TO_KEY = 'amblelabs-wiki-editor:return-to';

function normalizeContentPath(input: string) {
  let path = input.trim();
  if (!path) return undefined;

  try {
    if (/^https?:\/\//i.test(path)) path = new URL(path).pathname;
    path = decodeURI(path);
  } catch {
    return undefined;
  }

  path = path.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');

  const baseSegment = basePath.replace(/^\/+|\/+$/g, '');
  if (baseSegment && (path === baseSegment || path.startsWith(`${baseSegment}/`))) {
    path = path.slice(baseSegment.length).replace(/^\/+/, '');
  }

  if (path.startsWith('content/docs/')) path = path.slice('content/docs/'.length);
  if (!path || path.split('/').some((segment) => !segment || segment === '.' || segment === '..')) {
    return undefined;
  }

  return path;
}

function isEditorDirectoryEntry(value: unknown): value is EditorDirectoryEntry {
  if (typeof value !== 'object' || value === null) return false;
  if (!('name' in value) || typeof value.name !== 'string' || value.name.includes('/')) return false;
  if (!('type' in value) || (value.type !== 'file' && value.type !== 'directory')) return false;
  return !('url' in value) || typeof value.url === 'string';
}

async function getEditorDirectoryManifest(directory: string): Promise<EditorDirectoryManifest> {
  const encodedDirectory = directory
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const directoryPath = encodedDirectory ? `${encodedDirectory}/` : '';
  const response = await fetch(`${basePath}/editor-files/${directoryPath}files.json`);

  if (!response.ok) throw new Error('Failed to load the files.json for this directory.');

  const payload: unknown = await response.json();
  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('directory' in payload) ||
    payload.directory !== directory ||
    !('entries' in payload) ||
    !Array.isArray(payload.entries) ||
    !payload.entries.every(isEditorDirectoryEntry)
  ) {
    throw new Error('The directory files response was invalid.');
  }

  return payload as EditorDirectoryManifest;
}

async function getEditorFilesRecursively(manifest: EditorDirectoryManifest): Promise<string[]> {
  const files: string[] = [];

  async function visit(currentManifest: EditorDirectoryManifest, relativeDirectory: string) {
    const childDirectories: Promise<void>[] = [];

    for (const entry of currentManifest.entries) {
      const relativePath = relativeDirectory
        ? `${relativeDirectory}/${entry.name}`
        : entry.name;

      if (entry.type === 'file') {
        files.push(`./${relativePath.replace(/\.(?:md|mdx)$/i, '')}`);
        continue;
      }

      const childDirectory = currentManifest.directory
        ? `${currentManifest.directory}/${entry.name}`
        : entry.name;
      childDirectories.push(
        getEditorDirectoryManifest(childDirectory).then((childManifest) =>
          visit(childManifest, relativePath),
        ),
      );
    }

    await Promise.all(childDirectories);
  }

  await visit(manifest, '');
  return files.sort((a, b) => a.localeCompare(b));
}

function restoreEditorLocation() {
  const current = new URL(window.location.href);
  const authStatus = current.searchParams.get('auth');

  if (!current.searchParams.has('path') && authStatus) {
    try {
      const savedLocation = window.sessionStorage.getItem(RETURN_TO_KEY);
      window.sessionStorage.removeItem(RETURN_TO_KEY);

      if (savedLocation) {
        const saved = new URL(savedLocation, window.location.origin);
        const isEditorRoute =
          saved.origin === window.location.origin &&
          saved.pathname.endsWith('/editor') &&
          (!basePath || saved.pathname === `${basePath}/editor` || saved.pathname.startsWith(`${basePath}/`));

        if (isEditorRoute && saved.searchParams.has('path')) {
          saved.searchParams.set('auth', authStatus);
          const reason = current.searchParams.get('reason');
          if (reason) saved.searchParams.set('reason', reason);
          window.history.replaceState(null, '', `${saved.pathname}${saved.search}`);
          return saved.searchParams;
        }
      }
    } catch {
      // Storage can be unavailable in private browsing; the page still works
      // when the callback URL already contains a path.
    }
  }

  return current.searchParams;
}

function getEditorRouteLanguage(fallback: string) {
  if (typeof window === 'undefined') return fallback;

  const pathname = window.location.pathname.replace(/\\/g, '/');
  const relativePath = basePath && pathname.startsWith(`${basePath}/`)
    ? pathname.slice(basePath.length + 1)
    : pathname.replace(/^\/+/, '');
  const segments = relativePath.split('/');
  const candidate = segments[0];

  return segments[1] === 'editor' && i18n.languages.includes(
    candidate as (typeof i18n.languages)[number],
  ) ? candidate : fallback;
}

function loginFromEditor() {
  try {
    const path = new URLSearchParams(window.location.search).get('path');
    if (path) {
      window.sessionStorage.setItem(
        RETURN_TO_KEY,
        `${window.location.pathname}?path=${encodeURIComponent(path)}`,
      );
    }
  } catch {
    // Sign-in can still proceed; the Worker will return to its configured editor URL.
  }
  beginGitHubLogin();
}

function parseYamlString(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed.startsWith('"')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (typeof parsed === 'string') return parsed;
    } catch {
      // Use the unquoted fallback below for unusual YAML strings.
    }
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  if (trimmed === "''" || trimmed === '""' || trimmed === 'null' || trimmed === '~') return '';
  if (trimmed.startsWith('>') || trimmed.startsWith('|') || trimmed.startsWith('[') || trimmed.startsWith('{')) return undefined;
  return trimmed.replace(/\s+#.*$/, '').trim();
}

function splitFrontmatter(content: string, fallbackTitle: string, fallbackDescription: string) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    return {
      frontmatter: null,
      markdown: content,
      title: fallbackTitle,
      description: fallbackDescription,
    };
  }

  const frontmatter = match[1];
  const readField = (field: 'title' | 'description', fallback: string) => {
    const fieldMatch = frontmatter.match(new RegExp(`^${field}\\s*:\\s*(.*)$`, 'm'));
    return fieldMatch ? parseYamlString(fieldMatch[1]) ?? fallback : fallback;
  };

  return {
    frontmatter,
    markdown: content.slice(match[0].length),
    title: readField('title', fallbackTitle),
    description: readField('description', fallbackDescription),
  };
}

function buildMarkdownFile(
  markdown: string,
  currentFrontmatter: string | null,
  title: string,
  description: string,
) {
  const newline = currentFrontmatter?.includes('\r\n') ? '\r\n' : '\n';
  const lines = currentFrontmatter === null ? [] : currentFrontmatter.split(/\r?\n/);

  const setField = (field: 'title' | 'description', value: string) => {
    const index = lines.findIndex((line) => new RegExp(`^${field}\\s*:`).test(line));
    const replacement = `${field}: ${JSON.stringify(value)}`;
    if (index >= 0) lines[index] = replacement;
    else lines.push(replacement);
  };

  setField('title', title);
  setField('description', description);

  const header = `---${newline}${lines.join(newline)}${newline}---${newline}`;
  // Existing files retain the blank line that followed their original header.
  // For a file without frontmatter, add the conventional blank separator.
  return `${header}${currentFrontmatter === null && markdown ? newline : ''}${markdown}`;
}

function resolveDocumentImage(src: string, document: EditorDocument) {
  // Absolute, protocol-relative, root-relative and fragment URLs are already
  // meaningful outside the original content folder.
  if (!src || /^(?:[a-z][a-z\d+.-]*:|\/\/|\/|#)/i.test(src)) return src;

  try {
    // Resolve against the source file's physical directory first. Astro emits
    // content images under hashed /_astro URLs, so the public URL of the file
    // in the Markdown source is not necessarily the URL the browser can load.
    const sourceBase = new URL(
      `${document.assetDirectory.replace(/^\/+|\/+$/g, '')}/`,
      'https://editor-assets.invalid/',
    );
    const resolvedSource = new URL(src, sourceBase);
    const assetKey = decodeURIComponent(resolvedSource.pathname.replace(/^\/+/, ''));
    const directoryPrefix = document.assetDirectory
      ? `${document.assetDirectory.replace(/^\/+|\/+$/g, '')}/`
      : '';
    const localAssetName = assetKey.startsWith(directoryPrefix)
      ? assetKey.slice(directoryPrefix.length)
      : '';
    const localAsset = localAssetName && !localAssetName.includes('/')
      ? document.directoryFiles.entries.find(
          (entry) => entry.type === 'file' && entry.name === localAssetName,
        )
      : undefined;
    const emittedAssetUrl = localAsset?.url ?? editorAssets[assetKey];

    if (emittedAssetUrl) {
      return `${emittedAssetUrl}${resolvedSource.search}${resolvedSource.hash}`;
    }

    // Fallback for non-bundled public assets. Use the containing directory,
    // not the page URL itself, so URLs work with or without a trailing slash.
    const documentDirectory = new URL('.', new URL(document.url, window.location.origin));
    return new URL(src, documentDirectory).href;
  } catch {
    return src;
  }
}

function EditorDocumentPage({ document }: { document: EditorDocument }) {
  const [title, setTitle] = useState(document.title);
  const [description, setDescription] = useState(document.description);
  const [markdown, setMarkdown] = useState(document.markdown);
  const [savedMarkdown, setSavedMarkdown] = useState(document.markdown);
  const [savedTitle, setSavedTitle] = useState(document.title);
  const [savedDescription, setSavedDescription] = useState(document.description);
  const [frontmatter, setFrontmatter] = useState(document.frontmatter);
  const [sha, setSha] = useState(document.sha);
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>({ status: 'idle' });

  useEffect(() => {
    window.document.title = `${title} | ${appName} ✨ Editor ✨`;
    const descriptionMeta = window.document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (descriptionMeta) descriptionMeta.content = description;
  }, [title, description]);

  useEffect(() => {
    if (!dirty) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty]);

  const files = useMemo(() => {
    let filesPromise: Promise<string[]> | undefined;

    return {
      list: () => {
        filesPromise ??= getEditorFilesRecursively(document.directoryFiles);
        return filesPromise;
      },
    };
  }, [document.directoryFiles]);

  const media = useMemo(
    () => ({
      // This editor is a local preview; it does not have a file-upload endpoint.
      upload: async (_file: File) => {
        throw new Error('Image uploads are not configured for this editor.');
      },
      onError: (error: unknown) => console.error('Editor image upload failed:', error),
      resolve: (src: string) => resolveDocumentImage(src, document),
    }),
    [document],
  );

  async function save() {
    if (!document.canWrite || !dirty || saveState.status === 'saving') return;

    setSaveState({ status: 'saving' });
    try {
      const content = buildMarkdownFile(markdown, frontmatter, title, description);
      const result = await saveEditorFile({
        path: document.path,
        content,
        sha,
        message: `docs: update ${document.path.split('/').pop()}`,
      });

      setSha(result.sha);
      setFrontmatter(splitFrontmatter(content, title, description).frontmatter);
      setSavedMarkdown(markdown);
      setSavedTitle(title);
      setSavedDescription(description);
      setDirty(false);
      setSaveState({ status: 'saved', commitUrl: result.commitUrl });
    } catch (error) {
      setSaveState({
        status: 'error',
        message: error instanceof Error ? error.message : 'Failed to save the document.',
      });
    }
  }

  async function signOut() {
    try {
      await endGitHubSession();
      window.location.reload();
    } catch (error) {
      setSaveState({
        status: 'error',
        message: error instanceof Error ? error.message : 'Failed to sign out.',
      });
    }
  }

  function updateTitle(value: string) {
    setTitle(value);
    setDirty(value !== savedTitle || markdown !== savedMarkdown || description !== savedDescription);
    setSaveState({ status: 'idle' });
  }

  function updateDescription(value: string) {
    setDescription(value);
    setDirty(title !== savedTitle || markdown !== savedMarkdown || value !== savedDescription);
    setSaveState({ status: 'idle' });
  }

  return (
    <DocsPage
      footer={{ enabled: false }}
      tableOfContent={{ enabled: false }}
      tableOfContentPopover={{ enabled: false }}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-fd-border bg-fd-card/40 p-3">
        <div className="min-w-0 text-sm">
          <span className="font-medium text-fd-foreground">Signed in as {document.login}</span>
          <span className="ml-2 text-fd-muted-foreground">· {document.canWrite ? 'Can save changes' : 'Read-only access'}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={save}
            disabled={!document.canWrite || !dirty || saveState.status === 'saving'}
            className="inline-flex items-center rounded-lg bg-fd-primary px-4 py-2 text-sm font-medium text-fd-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45">
            {saveState.status === 'saving' ? 'Saving…' : 'Save to GitHub'}
          </button>
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center rounded-lg border border-fd-border px-3 py-2 text-sm font-medium text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-foreground">
            Sign out
          </button>
        </div>
        <div className="basis-full text-sm" aria-live="polite">
          {saveState.status === 'saving' && <span className="text-fd-muted-foreground">Committing changes to main…</span>}
          {saveState.status === 'saved' && (
            <span className="text-green-600 dark:text-green-400">
              Changes committed to main.
              {saveState.commitUrl && (
                <a className="ml-2 underline underline-offset-2" href={saveState.commitUrl} target="_blank" rel="noreferrer">
                  View commit
                </a>
              )}
            </span>
          )}
          {saveState.status === 'error' && <span role="alert" className="text-red-600 dark:text-red-400">{saveState.message}</span>}
          {document.canWrite && dirty && saveState.status !== 'saving' && saveState.status !== 'error' && (
            <span className="text-fd-muted-foreground">Unsaved changes</span>
          )}
          {!document.canWrite && <span className="text-fd-muted-foreground">Your GitHub account does not have write permission for this repository.</span>}
        </div>
      </div>

      <div className="mb-5">
        <label htmlFor="editor-title" className="mb-2 block text-sm font-medium text-fd-muted-foreground">
          Title
        </label>
        <DocsTitle className="mb-0">
          <input
            id="editor-title"
            aria-label="Title"
            value={title}
            disabled={!document.canWrite}
            placeholder="Enter the title here..."
            onChange={(event) => updateTitle(event.target.value)}
            className="w-full rounded-lg border border-dashed border-fd-border bg-fd-card/40 px-3 py-2 transition-colors placeholder:font-normal placeholder:text-fd-muted-foreground/60 hover:border-fd-primary/60 focus:border-fd-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-fd-ring/40"
            style={{ font: 'inherit' }}
          />
        </DocsTitle>
      </div>
      <div className="mb-8">
        <label htmlFor="editor-description" className="mb-2 block text-sm font-medium text-fd-muted-foreground">
          Description
        </label>
        <DocsDescription className="mb-0">
          <textarea
            id="editor-description"
            aria-label="Description"
            rows={1}
            disabled={!document.canWrite}
            value={description}
            placeholder="Enter the description here..."
            onChange={(event) => updateDescription(event.target.value)}
            className="field-sizing-content w-full resize-none rounded-lg border border-dashed border-fd-border bg-fd-card/40 px-3 py-2 transition-colors placeholder:text-fd-muted-foreground/60 hover:border-fd-primary/60 focus:border-fd-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-fd-ring/40"
            style={{ font: 'inherit' }}
          />
        </DocsDescription>
      </div>
      <DocsBody>
        <MdxEditor
          key={document.path}
          defaultValue={markdown}
          editable={document.canWrite}
          onChange={(value) => {
            setMarkdown(value);
            setDirty(value !== savedMarkdown || title !== savedTitle || description !== savedDescription);
            setSaveState({ status: 'idle' });
          }}
          files={files}
          media={media}
        />
      </DocsBody>
    </DocsPage>
  );
}

export default function EditorPage({ trees, lang, pathname, params }: EditorPageProps) {
  const [state, setState] = useState<EditorState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const query = restoreEditorLocation();
      const requestedPath = query.get('path');
      if (!requestedPath) {
        setState({ status: 'error', message: 'Add a page path using the ?path= query argument.' });
        return;
      }

      const path = normalizeContentPath(requestedPath);
      if (!path) {
        setState({ status: 'error', message: 'The supplied page path is invalid.' });
        return;
      }

      const pathSegments = path.split('/');
      const firstSegment = pathSegments[0];
      const canonicalPath = i18n.languages.includes(
        firstSegment as (typeof i18n.languages)[number],
      )
        ? pathSegments.slice(1).join('/')
        : path;
      const activeRouteLang = getEditorRouteLanguage(lang);
      const localizedPath =
        activeRouteLang === i18n.defaultLanguage ? canonicalPath : `${activeRouteLang}/${canonicalPath}`;
      const encodedPath = localizedPath.split('/').map((segment) => encodeURIComponent(segment)).join('/');

      try {
        const metadataResponse = await fetch(`${basePath}/editor-meta/${encodedPath}.json`);
        if (!metadataResponse.ok) throw new Error('No Markdown document was found for that path.');

        const payload: unknown = await metadataResponse.json();
        if (
          typeof payload !== 'object' ||
          payload === null ||
          !('path' in payload) ||
          typeof payload.path !== 'string' ||
          !payload.path.startsWith('content/docs/') ||
          !/\.(md|mdx)$/i.test(payload.path) ||
          !('title' in payload) ||
          typeof payload.title !== 'string' ||
          !('description' in payload) ||
          typeof payload.description !== 'string' ||
          !('url' in payload) ||
          typeof payload.url !== 'string' ||
          !('assetDirectory' in payload) ||
          typeof payload.assetDirectory !== 'string'
        ) {
          throw new Error('The Markdown metadata response was invalid.');
        }
        const metadata = payload as EditorMetadata;

        const session = await getEditorSession();
        if (!session.authenticated) {
          const authStatus = query.get('auth');
          const reason = query.get('reason');
          const message = authStatus === 'error'
            ? `GitHub sign-in failed${reason ? ` (${reason})` : ''}. Please try again.`
            : 'Sign in with GitHub to load and edit this document.';
          if (!cancelled) setState({ status: 'auth-required', message });
          return;
        }
        if (!session.canRead) {
          throw new Error(`Signed in as ${session.login || 'your GitHub account'}, but this account cannot read ${session.repository || 'the wiki repository'}.`);
        }

        const [file, directoryFiles] = await Promise.all([
          getEditorFile(metadata.path),
          getEditorDirectoryManifest(metadata.assetDirectory),
        ]);
        const parsed = splitFrontmatter(file.content, metadata.title, metadata.description);
        if (!cancelled) {
          setState({
            status: 'ready',
            document: {
              path: file.path,
              url: metadata.url,
              lang: activeRouteLang,
              title: parsed.title,
              description: parsed.description,
              markdown: parsed.markdown,
              frontmatter: parsed.frontmatter,
              sha: file.sha,
              assetDirectory: metadata.assetDirectory,
              directoryFiles,
              canWrite: session.canWrite,
              login: session.login || 'GitHub user',
            },
          });
        }
      } catch (error) {
        if (!cancelled) {
          if (error instanceof EditorApiError && error.status === 401) {
            setState({ status: 'auth-required', message: 'Your GitHub session expired. Sign in again to continue.' });
          } else {
            setState({
              status: 'error',
              message: error instanceof Error ? error.message : 'Failed to load the Markdown document.',
            });
          }
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [lang]);

  const activeLang = state.status === 'ready' ? state.document.lang : getEditorRouteLanguage(lang);
  const activeTree = trees[activeLang] ?? trees[lang] ?? trees[i18n.defaultLanguage]!;
  const data = useFumadocsLoader({ tree: activeTree });

  const page = state.status === 'ready' ? (
    <EditorDocumentPage document={state.document} />
  ) : (
    <DocsPage
      footer={{ enabled: false }}
      tableOfContent={{ enabled: false }}
      tableOfContentPopover={{ enabled: false }}>
      <DocsTitle>Wiki Editor</DocsTitle>
      <DocsDescription>
        {state.status === 'loading'
          ? 'Loading document…'
          : <span role="alert">{state.message}</span>}
      </DocsDescription>
      {state.status === 'auth-required' && (
        <button
          type="button"
          onClick={loginFromEditor}
          className="mt-5 inline-flex items-center rounded-lg bg-fd-primary px-4 py-2 text-sm font-medium text-fd-primary-foreground transition-opacity hover:opacity-90">
          Sign in with GitHub
        </button>
      )}
    </DocsPage>
  );

  return (
    <Provider
      lang={activeLang}
      pathname={pathname}
      activePathname={state.status === 'ready' ? state.document.url : pathname}
      params={params}
    >
      <DocsLayout {...baseOptions(activeLang)} tree={data.tree}>
        {page}
      </DocsLayout>
    </Provider>
  );
}
