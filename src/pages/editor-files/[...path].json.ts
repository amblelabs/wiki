import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { APIRoute, GetStaticPaths } from 'astro';

interface EditorDirectoryManifest {
  files: string[];
  directories: string[];
}

const docsDirectory = resolve(process.cwd(), 'content/docs');

function getDirectoryManifests() {
  const manifests = new Map<string, EditorDirectoryManifest>();

  function visit(directory: string): EditorDirectoryManifest {
    const entries = readdirSync(resolve(docsDirectory, directory), { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));
    const files = entries
      .filter((entry) => entry.isFile() && /\.mdx?$/i.test(entry.name) && !/\.[a-z]{2}\.mdx?$/.test(entry.name))
      .map((entry) => entry.name);
    const directories: string[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const childDirectory = directory ? `${directory}/${entry.name}` : entry.name;
      const childManifest = visit(childDirectory);

      // Don't emit manifests for folders that contain no Markdown pages.
      if (childManifest.files.length > 0 || childManifest.directories.length > 0) {
        directories.push(entry.name);
      }
    }

    const manifest = { files, directories };
    manifests.set(directory, manifest);
    return manifest;
  }

  // The empty string represents the content/docs root directory.
  visit('');
  return [...manifests]
    .filter(([directory, manifest]) =>
      directory === '' || manifest.files.length > 0 || manifest.directories.length > 0,
    )
    .map(([directory, manifest]) => ({ directory, ...manifest }));
}

export const prerender = true;

export const getStaticPaths = (() =>
  getDirectoryManifests().map(({ directory, files, directories }) => ({
    // Produces /editor-files/<directory>/files.json. The root manifest is
    // /editor-files/files.json.
    params: { path: `${directory ? `${directory}/` : ''}files` },
    props: { files, directories },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => {
  const manifest = props as EditorDirectoryManifest;

  return new Response(JSON.stringify(manifest), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};

