import type { APIRoute } from "astro";
import { appName } from "@/lib/shared";
import { DEFAULT_THEME } from "@/lib/theme";
import Logo from "@/assets/logo.png"

export const GET = (async () => {
  return new Response(
    JSON.stringify({
      "name": appName,
      "short_name": "AL Wiki",
      "description": "A Wiki for AmbleLabs mods",
      "start_url": "/",
      "scope": "/",
      "display": "standalone",
      "theme_color": DEFAULT_THEME.primary,
      "background_color": DEFAULT_THEME.background,
      "icons": [
        {
          "src": Logo.src,
          "sizes": "192x192",
          "type": "image/png"
        },
        {
          "src": Logo.src,
          "sizes": "512x512",
          "type": "image/png",
          "purpose": "any maskable"
        }
      ]
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
      },
    }
  ); }) satisfies APIRoute;