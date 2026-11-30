"use client";

import Script from "next/script";

// https://minimalanalytics.com/
export function MinGoogleAnalytics({ googleId }: { googleId: string }) {
  return (
    <Script
      defer src="https://stats.amblelabs.dev/script.js" data-website-id="a4a10ea7-af24-436a-9973-03bfdd78c0b9"
    />
  );
}
