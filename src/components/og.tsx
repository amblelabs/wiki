import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ReactNode } from "react";
import { render } from "takumi-js";
import { Bitmap } from "takumi-js/helpers/jsx";
import { Renderer } from "takumi-js/node";

const WIDTH = 1200;
const HEIGHT = 630;
const CACHE_VERSION = "v1"; // bump when changing layout/styles
const CACHE_DIR = path.join(process.cwd(), "node_modules/.cache/og-images");
const SHELL_CACHE_DIR = path.join(CACHE_DIR, "shells");
const FONTS_DIR = path.join(process.cwd(), "src/assets/fonts");

mkdirSync(SHELL_CACHE_DIR, { recursive: true });

// Built-in Geist already covers Latin (300-800) with zero per-worker decode cost.
// Only load Inter / Chinese Cool when a page actually contains Cyrillic / CJK.
const FONT_FILES: Record<string, string> = {
  Inter: path.join(FONTS_DIR, "Inter-VariableFont_opsz,wght.ttf"),
  "Chinese Cool": path.join(FONTS_DIR, "chinese-cool.ttf"),
};

const renderer = new Renderer({
  cache: { maxBytes: 64 * 1024 * 1024 },
});

const fontRegistrations = new Map<string, Promise<void>>();

function ensureFonts(families: string[]): Promise<void[]> {
  return Promise.all(
    families
      .filter((name) => name in FONT_FILES)
      .map((name) => {
        let pending = fontRegistrations.get(name);
        if (!pending) {
          pending = readFile(FONT_FILES[name]).then((data) =>
            renderer.registerFont({ name, data }).then(() => {}),
          );
          fontRegistrations.set(name, pending);
        }
        return pending;
      }),
  );
}

const CJK_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const CYRILLIC_RE = /\p{Script=Cyrillic}/u;

function pickFontFamilies(text: string): string[] {
  const hasCjk = CJK_RE.test(text);
  const hasCyrillic = CYRILLIC_RE.test(text);

  if (hasCyrillic) return hasCjk ? ["Inter", "Chinese Cool"] : ["Inter"];
  return hasCjk ? ["Geist", "Chinese Cool"] : ["Geist"];
}

const logoKeyCache = new WeakMap<Buffer, string>();

function getLogoSrc(data: Buffer): string {
  let src = logoKeyCache.get(data);
  if (!src) {
    src = `logo:${createHash("sha1").update(data).digest("base64url")}`;
    logoKeyCache.set(data, src);
  }
  return src;
}

async function writeAtomic(filePath: string, data: Uint8Array): Promise<void> {
  const tmpPath = `${filePath}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  await writeFile(tmpPath, data);
  try {
    await rename(tmpPath, filePath);
  } catch {
    // Another worker wrote the same content-addressed file first
    await unlink(tmpPath).catch(() => {});
  }
}

const ROOT_STYLE = {
  width: "100%",
  height: "100%",
  position: "relative",
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
  color: "white",
} as const;

const BITMAP_WRAPPER_STYLE = {
  position: "absolute",
  inset: 0,
  display: "flex",
} as const;

const OVERLAY_PAD_STYLE = {
  display: "flex",
  flexDirection: "column",
  width: "100%",
  height: "100%",
  padding: "90px 60px",
  position: "relative",
} as const;

const TEXT_STACK_STYLE = {
  display: "flex",
  flexDirection: "column",
  gap: "32px",
  marginBottom: "40px",
  textWrap: "pretty",
} as const;

const TITLE_STYLE = {
  fontSize: 72,
  fontWeight: 800,
  lineHeight: 1.1,
  letterSpacing: "-0.04em",
  color: "white",
} as const;

const DESC_STYLE = {
  fontSize: 44,
  color: "#a1a1aa",
  fontWeight: 400,
  lineHeight: 1.4,
  maxWidth: "95%",
  letterSpacing: "-0.01em",
  lineClamp: 2,
  textOverflow: "ellipsis",
  overflow: "hidden",
} as const;

const SHELL_PAD_STYLE = {
  display: "flex",
  flexDirection: "column",
  width: "100%",
  height: "100%",
  padding: "90px 60px",
  position: "relative",
  justifyContent: "flex-end",
} as const;

const FOOTER_ROW_STYLE = {
  display: "flex",
  alignItems: "center",
  gap: "28px",
} as const;

const LOGO_STYLE = {
  width: 128,
  height: 128,
  borderRadius: 8,
} as const;

const SITE_STYLE = {
  fontSize: 32,
  fontWeight: 700,
  letterSpacing: "-0.02em",
  color: "white",
  opacity: 0.9,
} as const;

const SPACER_STYLE = {
  display: "flex",
  flexGrow: 1,
} as const;

function StaticShell({
  backgroundColor,
  primaryColor,
  primaryTextColor,
  site,
  siteType,
  logoSrc,
}: {
  backgroundColor: string;
  primaryColor: string;
  primaryTextColor: string;
  site: string;
  siteType: string;
  logoSrc: string;
}) {
  return (
    <div
      style={{
        ...ROOT_STYLE,
        backgroundColor: "#0a0a0a",
        backgroundImage: `radial-gradient(circle at 10% 10%, ${backgroundColor} 0%, #0a0a0a 60%)`,
      }}
    >
      <div style={SHELL_PAD_STYLE}>
        <div style={FOOTER_ROW_STYLE}>
          <img src={logoSrc} width={128} height={128} style={LOGO_STYLE} />
          <span style={SITE_STYLE}>{site}</span>
          <div style={SPACER_STYLE} />
          <div
            style={{
              display: "flex",
              height: 4,
              width: 60,
              backgroundColor: primaryColor,
              borderRadius: 2,
            }}
          />
          <span
            style={{
              fontSize: 22,
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.2em",
              color: primaryTextColor,
              opacity: 0.8,
            }}
          >
            {siteType}
          </span>
        </div>
      </div>
    </div>
  );
}

function DocsTextOverlay({
  title,
  description,
  shellRgba,
}: {
  title: ReactNode;
  description?: ReactNode;
  shellRgba: Uint8Array;
}) {
  return (
    <div style={ROOT_STYLE}>
      <div style={BITMAP_WRAPPER_STYLE}>
        <Bitmap width={WIDTH} height={HEIGHT} data={shellRgba} />
      </div>
      <div style={OVERLAY_PAD_STYLE}>
        <div style={TEXT_STACK_STYLE}>
          <span style={TITLE_STYLE}>{title}</span>
          {description ? <span style={DESC_STYLE}>{description}</span> : null}
        </div>
      </div>
    </div>
  );
}

// In-memory + cross-worker disk cache for the radial gradient + static footer
const shellCache = new Map<string, Promise<Uint8Array>>();

function getStaticShell({
  backgroundColor,
  primaryColor,
  primaryTextColor,
  site,
  siteType,
  logoSrc,
  logoData,
}: {
  backgroundColor: string;
  primaryColor: string;
  primaryTextColor: string;
  site: string;
  siteType: string;
  logoSrc: string;
  logoData: Buffer;
}): Promise<Uint8Array> {
  const shellKey = createHash("sha1")
    .update(
      JSON.stringify([
        CACHE_VERSION,
        backgroundColor,
        primaryColor,
        primaryTextColor,
        site,
        siteType,
        logoSrc,
      ]),
    )
    .digest("base64url");

  let shellPromise = shellCache.get(shellKey);
  if (!shellPromise) {
    const shellPath = path.join(SHELL_CACHE_DIR, `${shellKey}.rgba`);
    shellPromise = readFile(shellPath)
      .then((buf) => new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength))
      .catch(async () => {
        const fontFamilies = pickFontFamilies(`${site}${siteType}`);
        await ensureFonts(fontFamilies);

        const buf = await render(
          <StaticShell
            backgroundColor={backgroundColor}
            primaryColor={primaryColor}
            primaryTextColor={primaryTextColor}
            site={site}
            siteType={siteType}
            logoSrc={logoSrc}
          />,
          {
            renderer,
            width: WIDTH,
            height: HEIGHT,
            format: "raw",
            fontFamilies,
            images: [{ src: logoSrc, data: logoData }],
          },
        );

        const raw = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
        await writeAtomic(shellPath, raw).catch(() => {});
        return raw;
      });

    shellCache.set(shellKey, shellPromise);
  }

  return shellPromise;
}

export async function generateOGImage({
  title,
  description = "",
  site,
  type,
  color,
  bgColor,
  textColor,
  data,
}: {
  title: string;
  description?: string;
  site: string;
  type: string;
  color: string;
  bgColor: string;
  textColor: string;
  data: Buffer;
}): Promise<Response> {
  const logoSrc = getLogoSrc(data);
  const fontFamilies = pickFontFamilies(`${title}${description}`);

  const cacheKey = createHash("sha1")
    .update(
      JSON.stringify([
        CACHE_VERSION,
        title,
        description,
        site,
        type,
        color,
        bgColor,
        textColor,
        logoSrc,
        fontFamilies,
      ]),
    )
    .digest("hex");

  const cachePath = path.join(CACHE_DIR, `${cacheKey}.webp`);

  try {
    const cached = await readFile(cachePath);
    return new Response(cached, {
      headers: { "Content-Type": "image/webp" },
    });
  } catch {
    // cache miss
  }

  const [, shellRgba] = await Promise.all([
    ensureFonts(fontFamilies),
    getStaticShell({
      backgroundColor: bgColor,
      primaryColor: color,
      primaryTextColor: textColor,
      site,
      siteType: type,
      logoSrc,
      logoData: data,
    }),
  ]);

  const webp = await render(
    <DocsTextOverlay
      title={title}
      description={description}
      shellRgba={shellRgba}
    />,
    {
      renderer,
      width: WIDTH,
      height: HEIGHT,
      format: "webp",
      lossless: true,
      fontFamilies,
    },
  );

  await writeAtomic(cachePath, webp).catch(() => {});

  return new Response(webp, {
    headers: { "Content-Type": "image/webp" },
  });
}