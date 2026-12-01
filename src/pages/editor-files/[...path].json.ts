import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { APIRoute, GetStaticPaths } from 'astro';
import { editorAssets } from '@/lib/editor-assets';

interface EditorDirectoryEntry {
  name: string;
  type: 'file' | 'directory';
  /** Astro's emitted URL for bundled image assets. */
  url?: string;
}

interface EditorDirectoryManifest {
  directory: string;
  entries: EditorDirectoryEntry[];
}

const docsDirectory = resolve(process.cwd(), 'content/docs');

function getDirectoryManifests(): EditorDirectoryManifest[] {
  const manifests: EditorDirectoryManifest[] = [];

  function visit(directory: string) {
    const absoluteDirectory = resolve(docsDirectory, directory);
    const entries: EditorDirectoryEntry[] = [];

    for (const entry of readdirSync(absoluteDirectory, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      const contentPath = directory ? `${directory}/${entry.name}` : entry.name;

      if (entry.isDirectory()) {
        entries.push({ name: entry.name, type: 'directory' });
        visit(contentPath);
        continue;
      }

      if (!entry.isFile()) continue;

      const url = editorAssets[contentPath];
      entries.push({
        name: entry.name,
        type: 'file',
        ...(url ? { url } : {}),
      });
    }

    manifests.push({ directory, entries });
  }

  // The empty string represents the content/docs root directory.
  visit('');
  return manifests;
}

export const prerender = true;

export const getStaticPaths = (() =>
  getDirectoryManifests().map(({ directory, entries }) => ({
    // Produces /editor-files/<directory>/files.json. The root manifest is
    // /editor-files/files.json.
    params: { path: `${directory ? `${directory}/` : ''}files` },
    props: { directory, entries },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => {
  const manifest = props as EditorDirectoryManifest;

  return new Response(JSON.stringify(manifest), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};

