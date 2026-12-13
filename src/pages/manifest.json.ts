import type { APIRoute } from "astro";
import { getImage } from "astro:assets";
import { appName } from "@/lib/shared";
import { DEFAULT_THEME } from "@/lib/theme";
import Logo from "@/assets/logo.png";

export const GET: APIRoute = async () => {
  const icon192 = await getImage({ src: Logo, width: 192, height: 192, format: "png" });
  const icon512 = await getImage({ src: Logo, width: 512, height: 512, format: "png" });

  return new Response(
    JSON.stringify({
      name: appName,
      short_name: "AL Wiki",
      description: "A Wiki for AmbleLabs mods",
      start_url: "/",
      scope: "/",
      display: "standalone",
      theme_color: DEFAULT_THEME.primary,
      background_color: DEFAULT_THEME.background,
      icons: [
        {
          src: icon192.src,
          sizes: "192x192",
          type: "image/png",
          purpose: "any",
        },
        {
          src: icon512.src,
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ],
    }),
    {
          status: 200,
          headers: {
            "Content-Type": "application/manifest+json",
          },
        }
      );
    };