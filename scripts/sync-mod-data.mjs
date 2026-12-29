import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import {
  needsCustomRender,
  renderModelToPngBuffer,
} from './render-mc-model.mjs';

if (process.env.SKIP_MOD_SYNC === '1') {
  console.log('[sync-mod-data] SKIP_MOD_SYNC=1 — skipping JAR download & extraction.');
  process.exit(0);
}

const CONFIG = {
  mcVersion: process.env.MC_VERSION ?? '1.20.1',
  /** Wiki languages to also pull from Mojang's vanilla asset index (lowercase MC lang codes) */
  locales: ['en_us', 'zh_cn', 'es_es', 'fr_fr', 'uk_ua', 'ru_ru'],
  /** Your mod namespace(s) — everything under these namespaces gets extracted in full */
  modNamespaces: ['ait'],
  texturesOutDir: 'public/textures',
  generatedDataDir: 'src/data/generated',
  cacheDir: 'node_modules/.cache/mc-wiki',
  modSources: [
    // Option A: Fetch latest Modrinth release automatically
    { type: 'modrinth', slug: 'ait' },
    // Option B: Local JAR (e.g. MOD_JAR_PATH=../ait/build/libs/ait.jar npm run sync:data)
    ...(process.env.MOD_JAR_PATH
      ? [{ type: 'local', filePath: process.env.MOD_JAR_PATH }]
      : []),
  ],
};

// --- Utilities ---

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeJson(filePath, data) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

function splitId(id) {
  const clean = id.replace(/^#/, '');
  if (!clean.includes(':')) return ['minecraft', clean];
  const idx = clean.indexOf(':');
  return [clean.slice(0, idx), clean.slice(idx + 1)];
}

function normalizeId(id) {
  const [ns, p] = splitId(id);
  return `${ns}:${p}`;
}

function toTextureUrl(texId) {
  const [ns, p] = splitId(texId);
  // texId is usually "minecraft:block/oak_planks" or "ait:item/zeiton"
  if (p.startsWith('item/') || p.startsWith('block/')) {
    return `/textures/${ns}/${p}.png`;
  }
  return `/textures/${ns}/item/${p}.png`;
}

async function downloadCached(url, cacheFile, headers = {}) {
  ensureDir(CONFIG.cacheDir);
  const fullPath = path.join(CONFIG.cacheDir, cacheFile);
  if (fs.existsSync(fullPath)) return fs.readFileSync(fullPath);

  console.log(`[sync] Downloading ${cacheFile}...`);
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(fullPath, buf);
  return buf;
}

async function getVanillaMetadata(mcVersion) {
  const manifestRes = await fetch('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json');
  const manifest = await manifestRes.json();
  const entry = manifest.versions.find((v) => v.id === mcVersion);
  if (!entry) throw new Error(`Minecraft version "${mcVersion}" not found`);
  const metaRes = await fetch(entry.url);
  return metaRes.json();
}

async function getVanillaJarAndLangs(mcVersion, locales) {
  const jarCache = path.join(CONFIG.cacheDir, `minecraft-${mcVersion}.jar`);
  const metaCache = path.join(CONFIG.cacheDir, `minecraft-${mcVersion}-meta.json`);

  let meta;
  if (fs.existsSync(metaCache)) {
    meta = JSON.parse(fs.readFileSync(metaCache, 'utf8'));
  } else {
    meta = await getVanillaMetadata(mcVersion);
    ensureDir(CONFIG.cacheDir);
    fs.writeFileSync(metaCache, JSON.stringify(meta));
  }

  const jarBuf = fs.existsSync(jarCache)
    ? fs.readFileSync(jarCache)
    : await downloadCached(meta.downloads.client.url, `minecraft-${mcVersion}.jar`);

  // Non-English vanilla lang JSONs live in Mojang's asset index, not inside client.jar
  const extraVanillaLangs = {};
  const nonEnLocales = locales.filter((l) => l !== 'en_us');

  if (nonEnLocales.length > 0 && meta.assetIndex?.url) {
    const idxBuf = await downloadCached(meta.assetIndex.url, `assets-index-${mcVersion}.json`);
    const assetIndex = JSON.parse(idxBuf.toString('utf8'));

    for (const locale of nonEnLocales) {
      const assetKey = `minecraft/lang/${locale}.json`;
      const hash = assetIndex.objects?.[assetKey]?.hash;
      if (!hash) continue;

      const objUrl = `https://resources.download.minecraft.net/${hash.slice(0, 2)}/${hash}`;
      const langBuf = await downloadCached(objUrl, `lang-${mcVersion}-${locale}.json`);
      extraVanillaLangs[locale] = JSON.parse(langBuf.toString('utf8'));
    }
  }

  return { jarBuf, extraVanillaLangs };
}

async function getModrinthJar(slug) {
  const headers = { 'User-Agent': 'mc-wiki-data-sync/1.0' };
  const res = await fetch(`https://api.modrinth.com/v2/project/${slug}/version`, { headers });
  if (!res.ok) throw new Error(`Modrinth error (${res.status}) for "${slug}"`);
  const versions = await res.json();
  const latest = versions[0];
  const file = latest?.files?.find((f) => f.primary) ?? latest?.files?.[0];
  if (!file) throw new Error(`No JAR found on Modrinth for "${slug}"`);
  return downloadCached(file.url, `${slug}-${latest.version_number}.jar`, headers);
}

// --- Model Chain Resolver ---

// --- Model Chain Resolver (now preserves inherited elements[]) ---

function resolveModel(modelKey, allModels, depth = 0) {
  if (depth > 12) return { parents: [], textures: {}, elements: null, display: {}, gui_light: 'side' };
  const raw = allModels.get(modelKey);
  if (!raw) return { parents: [], textures: {}, elements: null, display: {}, gui_light: 'side' };

  let base = { parents: [], textures: {}, elements: null, display: {}, gui_light: 'side' };
  if (raw.parent) {
    const parentId = normalizeId(raw.parent);
    base = resolveModel(parentId, allModels, depth + 1);
    base.parents = [parentId, ...base.parents];
  }

  const display = { ...base.display };
  if (raw.display) {
    for (const [slot, transform] of Object.entries(raw.display)) {
      display[slot] = transform;
    }
  }

  return {
    parents: base.parents,
    textures: { ...base.textures, ...(raw.textures ?? {}) },
    // Child elements override parent elements (standard Minecraft behavior)
    elements: raw.elements ?? base.elements,
    display,
    gui_light: raw.gui_light ?? base.gui_light,
  };
}

// Default Minecraft UV mapping when a face omits explicit `uv`
function defaultFaceUv(face, [x1, y1, z1], [x2, y2, z2]) {
  if (face === 'up') return [x1, z1, x2, z2];
  if (face === 'east') return [16 - z2, 16 - y2, 16 - z1, 16 - y1];
  if (face === 'north') return [16 - x2, 16 - y2, 16 - x1, 16 - y1];
  return [0, 0, 16, 16];
}

function extractDimetricElements(elements, textures) {
  const out = [];
  const texRefs = new Set();
  let hasRotations = false;

  for (const el of elements) {
    if (!el.from || !el.to || !el.faces) continue;
    if (el.rotation && el.rotation.angle && el.rotation.angle % 90 !== 0) {
      hasRotations = true;
    }

    // Minecraft GUI [30°, 225°] shows: up (+Y), east (+X, front-left), north (-Z, front-right)
    const faces = {};
    for (const dir of ['up', 'east', 'north']) {
      const f = el.faces[dir];
      if (!f?.texture) continue;
      const ref = resolveTexRef(f.texture, textures);
      if (!ref) continue;
      texRefs.add(ref);
      faces[dir] = {
        tex: toTextureUrl(ref),
        uv: f.uv ?? defaultFaceUv(dir, el.from, el.to),
        ...(typeof f.tintindex === 'number' ? { tinted: true } : {}),
      };
    }

    if (Object.keys(faces).length > 0) {
      out.push({ from: el.from, to: el.to, faces });
    }
  }

  return { elements: out, texRefs: [...texRefs], hasRotations };
}

function buildVisualFromModel(itemId, allModels, availableTextures) {
  const [ns, p] = splitId(itemId);
  const itemModelKey = `${ns}:item/${p}`;
  const blockModelKey = `${ns}:block/${p}`;

  const resolved = allModels.has(itemModelKey)
    ? resolveModel(itemModelKey, allModels)
    : allModels.has(blockModelKey)
      ? resolveModel(blockModelKey, allModels)
      : null;

  if (!resolved) {
    if (availableTextures.has(`${ns}:item/${p}`)) {
      return { kind: 'item', texture: toTextureUrl(`${ns}:item/${p}`), texRefs: [`${ns}:item/${p}`] };
    }
    if (availableTextures.has(`${ns}:block/${p}`)) {
      return {
        kind: 'block',
        block: { all: toTextureUrl(`${ns}:block/${p}`) },
        texRefs: [`${ns}:block/${p}`],
      };
    }
    return null;
  }

  const { parents, textures, elements } = resolved;
  const parentNames = new Set(parents.map((id) => splitId(id)[1]));
  const isGlassLike = p.includes('glass') || p.includes('ice') || p.includes('slime');
  const isFoliageTint = p.includes('grass') || p.includes('leaves') || p.includes('fern') || p.includes('vine');

  const pick = (...keys) => {
    for (const k of keys) {
      const ref = resolveTexRef(textures[k], textures);
      if (ref) return ref;
    }
    return undefined;
  };

  // 1. Flat 2D items & cross-shaped plants (saplings, flowers, torches)
  const layer0 = pick('layer0');
  if (layer0) {
    return { kind: 'item', texture: toTextureUrl(layer0), texRefs: [layer0] };
  }
  if (parentNames.has('block/cross') || parentNames.has('block/tinted_cross')) {
    const cross = pick('cross');
    if (cross) return { kind: 'item', texture: toTextureUrl(cross), texRefs: [cross] };
  }

  // 2. Glass panes & iron bars
  if (p.endsWith('_pane') || p === 'iron_bars') {
    const side = pick('pane', 'side', 'layer0');
    const top = pick('edge', 'top') ?? side;
    if (side) {
      return {
        kind: 'block',
        block: {
          shape: 'pane',
          translucent: true,
          side: toTextureUrl(side),
          ...(top ? { top: toTextureUrl(top) } : {}),
        },
        texRefs: [side, top].filter(Boolean),
      };
    }
  }

  // 3. Real model geometry (slabs, stairs, carpets, buttons, walls, custom Blockbench cubes)
  if (Array.isArray(elements) && elements.length > 0) {
    if (needsCustomRender(resolved)) {
      return {
        kind: 'item',
        customModel: true,
        renderModel: resolved,
        texRefs: [],
      };
    }

    const { elements: extracted, texRefs, hasRotations } = extractDimetricElements(elements, textures);
    if (extracted.length > 0) {
      return {
        kind: 'block',
        ...(hasRotations ? { customModel: true } : {}),
        block: {
          elements: extracted,
          ...(isGlassLike ? { translucent: true } : {}),
          ...(isFoliageTint ? { tint: '#7cbd6b' } : {}),
        },
        texRefs,
      };
    }
  }

  // 4. Fallback for cubes whose parent wasn't present in the loaded JARs
  const fallbackTex = pick('all', 'front', 'side', 'top', 'texture', 'particle');
  if (fallbackTex) {
    return {
      kind: 'block',
      block: { all: toTextureUrl(fallbackTex), ...(isGlassLike ? { translucent: true } : {}) },
      texRefs: [fallbackTex],
    };
  }

  return null;
}

function resolveTexRef(value, textures, depth = 0) {
  if (!value || depth > 8) return undefined;
  if (value.startsWith('#')) {
    return resolveTexRef(textures[value.slice(1)], textures, depth + 1);
  }
  return normalizeId(value);
}



// --- Tag Flattener (supports nested #tags across vanilla + mod JARs) ---

function resolveAllTags(rawTags) {
  const cache = new Map();

  function expand(tagId, visiting = new Set()) {
    if (cache.has(tagId)) return cache.get(tagId);
    if (visiting.has(tagId)) return [];
    visiting.add(tagId);

    const entries = rawTags.get(tagId) ?? [];
    const out = new Set();

    for (const rawEntry of entries) {
      const val = typeof rawEntry === 'string' ? rawEntry : rawEntry?.id;
      if (!val) continue;
      if (val.startsWith('#')) {
        for (const sub of expand(normalizeId(val.slice(1)), visiting)) {
          out.add(sub);
        }
      } else {
        out.add(normalizeId(val));
      }
    }

    const list = [...out];
    cache.set(tagId, list);
    return list;
  }

  const resolved = {};
  for (const tagId of rawTags.keys()) {
    resolved[tagId] = expand(tagId);
  }
  return resolved;
}

// --- Recipe & Reference Helpers ---

const VANILLA_RECIPE_TYPES = new Set([
  'minecraft:crafting_shaped',
  'minecraft:crafting_shapeless',
  'minecraft:smelting',
  'minecraft:blasting',
  'minecraft:smoking',
  'minecraft:campfire_cooking',
]);

function isSupportedRecipeJson(json) {
  if (!json || typeof json !== 'object') return false;
  if (typeof json.type === 'string' && VANILLA_RECIPE_TYPES.has(json.type)) return true;
  if (Array.isArray(json.inputs) && json.output) return true; // Your custom crafter format
  return false;
}

function collectRecipeRefs(json, itemSet, tagSet) {
  const visit = (node) => {
    if (!node) return;
    if (typeof node === 'string') {
      if (node.startsWith('#')) tagSet.add(normalizeId(node.slice(1)));
      else if (node.includes(':')) itemSet.add(normalizeId(node));
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (typeof node === 'object') {
      if (typeof node.tag === 'string') tagSet.add(normalizeId(node.tag));
      if (typeof node.item === 'string') itemSet.add(normalizeId(node.item));
      if (typeof node.id === 'string') itemSet.add(normalizeId(node.id));
      for (const [k, v] of Object.entries(node)) {
        if (k === 'type' || k === 'group' || k === 'category' || k === 'pattern') continue;
        visit(v);
      }
    }
  };
  visit(json);
}

// --- Main Sync Pipeline ---

async function main() {
  const modNsSet = new Set(CONFIG.modNamespaces);

  // Load JARs
  const { jarBuf: vanillaBuf, extraVanillaLangs } = await getVanillaJarAndLangs(
    CONFIG.mcVersion,
    CONFIG.locales
  );
  const vanillaZip = await JSZip.loadAsync(vanillaBuf);

  const modZips = [];
  for (const src of CONFIG.modSources) {
    let buf;
    if (src.type === 'modrinth') buf = await getModrinthJar(src.slug);
    else if (src.type === 'local') buf = fs.readFileSync(src.filePath);
    else if (src.type === 'url') buf = await downloadCached(src.url, src.filename);
    if (buf) modZips.push(await JSZip.loadAsync(buf));
  }

  const allZips = [
    { zip: vanillaZip, isMod: false },
    ...modZips.map((zip) => ({ zip, isMod: true })),
  ];

  // Shared indices
  const allModels = new Map();        // "ns:item/foo" -> parsed JSON
  const rawTags = new Map();          // "ns:tag_name" -> raw values[]
  const mergedLang = {};              // locale -> { key: translation }
  const textureFiles = new Map();     // "ns:item/foo" -> JSZipObject
  const customProps = {};             // Optional datagen item_properties.json
  const extractedRecipes = [];        // { relPath, json }

  // Seed vanilla non-English lang files from Mojang asset index
  for (const [locale, dict] of Object.entries(extraVanillaLangs)) {
    mergedLang[locale] = { ...(mergedLang[locale] ?? {}), ...dict };
  }

  for (const { zip, isMod } of allZips) {
    for (const [entryPath, file] of Object.entries(zip.files)) {
      if (file.dir) continue;

      // 1. Models: assets/<ns>/models/(item|block)/<path>.json
      const modelMatch = entryPath.match(/^assets\/([^/]+)\/models\/((?:item|block)\/.+)\.json$/);
      if (modelMatch) {
        try {
          allModels.set(`${modelMatch[1]}:${modelMatch[2]}`, JSON.parse(await file.async('string')));
        } catch {}
        continue;
      }

      // 2. Textures index: assets/<ns>/textures/(item|block)/<path>.png
      const texMatch = entryPath.match(/^assets\/([^/]+)\/textures\/((?:item|block)\/.+)\.png$/);
      if (texMatch) {
        textureFiles.set(`${texMatch[1]}:${texMatch[2]}`, file);
        continue;
      }

      // 3. Lang files: assets/<ns>/lang/<locale>.json
      const langMatch = entryPath.match(/^assets\/([^/]+)\/lang\/([a-z0-9_]+)\.json$/i);
      if (langMatch) {
        const locale = langMatch[2].toLowerCase();
        if (isMod || CONFIG.locales.includes(locale)) {
          try {
            const dict = JSON.parse(await file.async('string'));
            mergedLang[locale] = { ...(mergedLang[locale] ?? {}), ...dict };
          } catch {}
        }
        continue;
      }

      // 4. Item Tags: data/<ns>/tags/(items|item)/<path>.json (handles 1.20 & 1.21+)
      const tagMatch = entryPath.match(/^data\/([^/]+)\/tags\/items?\/(.+)\.json$/);
      if (tagMatch) {
        try {
          const parsed = JSON.parse(await file.async('string'));
          const tagId = `${tagMatch[1]}:${tagMatch[2]}`;
          const prev = parsed.replace ? [] : (rawTags.get(tagId) ?? []);
          rawTags.set(tagId, [...prev, ...(parsed.values ?? [])]);
        } catch {}
        continue;
      }

      // 5. Mod Recipes + Optional datagen item_properties.json
      if (isMod) {
        const propsMatch = entryPath.match(/^data\/([^/]+)\/wiki\/item_properties\.json$/);
        if (propsMatch) {
          try {
            Object.assign(customProps, JSON.parse(await file.async('string')));
          } catch {}
          continue;
        }

        const dataMatch = entryPath.match(/^data\/([^/]+)\/(.+)\.json$/);
        if (dataMatch) {
          const [, ns, subPath] = dataMatch;
          if (!modNsSet.has(ns) || subPath.startsWith('tags/') || subPath.startsWith('loot_tables/')) {
            continue;
          }
          try {
            const parsed = JSON.parse(await file.async('string'));
            if (isSupportedRecipeJson(parsed)) {
              // Strip leading "recipes/" or "recipe/" so IDs stay clean
              const cleanPath = subPath.replace(/^recipes?\//, '');
              extractedRecipes.push({ relPath: `${cleanPath}.json`, json: parsed });
            }
          } catch {}
        }
      }
    }
  }

  // Also scan any manual recipes already in src/data/recipes/
  const referencedItems = new Set(['minecraft:coal', 'minecraft:charcoal', 'minecraft:barrier']);
  const referencedTags = new Set();

  for (const r of extractedRecipes) {
    collectRecipeRefs(r.json, referencedItems, referencedTags);
  }

  const manualRecipeDir = 'src/data/recipes';
  if (fs.existsSync(manualRecipeDir)) {
    const stack = [manualRecipeDir];
    while (stack.length) {
      const dir = stack.pop();
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) stack.push(full);
        else if (entry.name.endsWith('.json')) {
          try {
            collectRecipeRefs(JSON.parse(fs.readFileSync(full, 'utf8')), referencedItems, referencedTags);
          } catch {}
        }
      }
    }
  }

  // Resolve tags and include every item referenced via a tag
  const resolvedTags = resolveAllTags(rawTags);
  for (const tagId of referencedTags) {
    for (const member of resolvedTags[tagId] ?? []) {
      referencedItems.add(member);
    }
  }

  // Discover all mod items from item models & optional customProps
  for (const modelKey of allModels.keys()) {
    const [ns, p] = splitId(modelKey);
    if (modNsSet.has(ns) && p.startsWith('item/')) {
      referencedItems.add(`${ns}:${p.slice(5)}`);
    }
  }
  for (const id of Object.keys(customProps)) {
    referencedItems.add(normalizeId(id));
  }

  // Build reverse tag index: itemId -> string[]
  const tagsByItem = {};
  for (const [tagId, members] of Object.entries(resolvedTags)) {
    for (const itemId of members) {
      if (!referencedItems.has(itemId)) continue;
      tagsByItem[itemId] ??= [];
      tagsByItem[itemId].push(tagId);
    }
  }

  const zipsModFirst = [...allZips].reverse();
    const loadTextureFromZips = async (ns, texPath) => {
      const zipFile =
        textureFiles.get(`${ns}:${texPath}`) ??
        zipsModFirst.map((z) => z.zip.file(`assets/${ns}/textures/${texPath}.png`)).find(Boolean);
      if (!zipFile) return null;
  
      const pngBuffer = await zipFile.async('nodebuffer');
      let animated = false;
      const metaPath = `assets/${ns}/textures/${texPath}.png.mcmeta`;
      for (const { zip } of zipsModFirst) {
        const metaFile = zip.file(metaPath);
        if (metaFile) {
          try {
            animated = Boolean(JSON.parse(await metaFile.async('string'))?.animation);
          } catch {}
          break;
        }
      }
      return { pngBuffer, animated };
    };
  
    // Clear stale auto-renders before regenerating
    const rendersOutDir = path.join(CONFIG.texturesOutDir, 'renders');
    fs.rmSync(rendersOutDir, { recursive: true, force: true });
  
    // Build generated items registry & collect required textures
    const generatedItems = {};
    const neededTextures = new Set();
    let renderCount = 0;
  
    for (const itemId of referencedItems) {
      const visual = buildVisualFromModel(itemId, allModels, textureFiles);
      const props = customProps[itemId];
  
      if (visual?.texRefs) {
        visual.texRefs.forEach((ref) => neededTextures.add(ref));
      }
  
      let renderedTextureUrl;
      if (visual?.renderModel) {
        const [ns, p] = splitId(itemId);
        const pngBuffer = await renderModelToPngBuffer(visual.renderModel, {
          loadTexture: loadTextureFromZips,
          size: 160,
          supersample: 2,
          autoFit: false, // change to true if tiny models like backup_circuit look too small
          defaultNamespace: ns,
        });
        const outPath = path.join(rendersOutDir, ns, `${p}.png`);
        ensureDir(path.dirname(outPath));
        fs.writeFileSync(outPath, pngBuffer);
        renderedTextureUrl = `/textures/renders/${ns}/${p}.png`;
        renderCount += 1;
      }
  
      generatedItems[itemId] = {
        id: itemId,
        kind: visual?.kind ?? 'item',
        ...(renderedTextureUrl
          ? { texture: renderedTextureUrl }
          : visual?.texture
            ? { texture: visual.texture }
            : {}),
        ...(visual?.block ? { block: visual.block } : {}),
        ...(visual?.customModel ? { customModel: true } : {}),
        ...(tagsByItem[itemId]?.length ? { tags: tagsByItem[itemId] } : {}),
        ...(props ? { properties: props } : {}),
      };
    }

  // Keep only lang entries relevant to referenced items/blocks/tooltips (keeps bundle small)
  const filteredLang = {};
  for (const [locale, dict] of Object.entries(mergedLang)) {
    const slim = {};
    for (const itemId of referencedItems) {
      const [ns, p] = splitId(itemId);
      const itemKey = `item.${ns}.${p}`;
      const blockKey = `block.${ns}.${p}`;
      if (dict[itemKey]) slim[itemKey] = dict[itemKey];
      if (dict[blockKey]) slim[blockKey] = dict[blockKey];
    }
    // Keep all mod namespace lang keys (tooltips, GUI labels, lore, etc.)
    for (const [k, v] of Object.entries(dict)) {
      if (CONFIG.modNamespaces.some((ns) => k.includes(`.${ns}.`) || k.startsWith(`${ns}.`))) {
        slim[k] = v;
      }
    }
    if (Object.keys(slim).length > 0) filteredLang[locale] = slim;
  }

  // --- Write Outputs ---

  // 1. Clean & write generated recipes
  const genRecipesDir = path.join(CONFIG.generatedDataDir, 'recipes');
  fs.rmSync(genRecipesDir, { recursive: true, force: true });
  ensureDir(genRecipesDir);
  for (const r of extractedRecipes) {
    writeJson(path.join(genRecipesDir, r.relPath), r.json);
  }

  // 2. Write tags, lang, and items JSONs
  writeJson(path.join(CONFIG.generatedDataDir, 'tags.json'), resolvedTags);
  writeJson(path.join(CONFIG.generatedDataDir, 'lang.json'), filteredLang);
  writeJson(path.join(CONFIG.generatedDataDir, 'items.json'), generatedItems);

  // 3. Extract needed textures (plus all mod textures) into public/textures/<ns>/(item|block)/
  let texCount = 0;
  for (const [texKey, zipFile] of textureFiles.entries()) {
    const [ns, rel] = splitId(texKey);
    if (!modNsSet.has(ns) && !neededTextures.has(texKey)) continue;

    const dest = path.join(CONFIG.texturesOutDir, ns, `${rel}.png`);
    ensureDir(path.dirname(dest));
    fs.writeFileSync(dest, await zipFile.async('nodebuffer'));
    texCount += 1;
  }

  console.log(
    `[sync] Done: ${extractedRecipes.length} recipes, ${Object.keys(generatedItems).length} items, ${renderCount} renders` +
      `${Object.keys(filteredLang).length} locales, ${texCount} textures.`
  );

  const guiMeta = {};
    const furnaceSheetPath = 'assets/minecraft/textures/gui/container/furnace.png';
    const litSpritePath = 'assets/minecraft/textures/gui/sprites/container/furnace/lit_progress.png';
  
    const extractVanillaEntry = async (jarPath) => {
      const entry = vanillaZip.file(jarPath);
      if (!entry) return false;
      const rel = jarPath.replace(/^assets\/minecraft\/textures\//, '');
      const dest = path.join(CONFIG.texturesOutDir, 'minecraft', rel);
      ensureDir(path.dirname(dest));
      fs.writeFileSync(dest, await entry.async('nodebuffer'));
      texCount += 1;
      return true;
    };
  
    const hasFurnaceSheet = await extractVanillaEntry(furnaceSheetPath);
    const hasLitSprite = await extractVanillaEntry(litSpritePath);
  
    if (hasLitSprite) {
      guiMeta.furnaceLit = {
        src: '/textures/minecraft/gui/sprites/container/furnace/lit_progress.png',
        x: 0,
        y: 0,
        w: 14,
        h: 14,
        sheetW: 14,
        sheetH: 14,
      };
    } else if (hasFurnaceSheet) {
      guiMeta.furnaceLit = {
        src: '/textures/minecraft/gui/container/furnace.png',
        x: 176,
        y: 0,
        w: 14,
        h: 14,
        sheetW: 256,
        sheetH: 256,
      };
    }
  
    if (hasFurnaceSheet) {
      guiMeta.furnaceUnlit = {
        src: '/textures/minecraft/gui/container/furnace.png',
        x: 56,
        y: 36,
        w: 14,
        h: 14,
        sheetW: 256,
        sheetH: 256,
      };
    }
  
    writeJson(path.join(CONFIG.generatedDataDir, 'gui.json'), guiMeta);
}

main().catch((err) => {
  console.error('[sync] Failed:', err);
  process.exit(1);
});