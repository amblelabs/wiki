'use client';

import { type ComponentProps, useMemo, useState } from 'react';
import { ChevronDown, ExternalLinkIcon, TextIcon, SquarePen } from 'lucide-react';
import { cn } from 'cn';
import { Popover, PopoverTrigger, PopoverContent } from 'fumadocs-ui/components/ui/popover';
import { buttonVariants } from '@/components/ui/button';
import { usePathname } from 'fumadocs-core/framework';
import { useTranslations } from '@fuma-translate/react';

const cache = new Map<string, string>();

/**
 * see https://fumadocs.dev/docs/integrations/llms#page-actions to customize.
 */
export function ViewOptionsPopover({
  markdownUrl,
  githubUrl,
  pageUrl: pageUrlProp,
  ...props
}: ComponentProps<typeof PopoverTrigger> & {
  /**
   * A URL to the raw Markdown/MDX content of page
   */
  markdownUrl?: string;

  /**
   * Source file URL on GitHub
   */
  githubUrl?: string;

  /**
   * The page URL the AI prompts ask to read.
   *
   * Defaults to the URL the reader is on, without query and hash (the router
   * pathname during server rendering). Set it when the site should hand out a
   * canonical URL instead.
   */
  pageUrl?: string;
}) {
  const pathname = usePathname();
  const t = useTranslations({ note: 'page actions' });
  const items = useMemo(() => {
    const pageUrl =
      pageUrlProp ??
      (typeof window === 'undefined'
        ? pathname
        : window.location.origin + window.location.pathname);
    const q = t('Read {url}, I want to ask questions about it.', {
      variables: { url: pageUrl },
    });

    return [
      githubUrl && {
        title: t('Open in GitHub'),
        href: githubUrl,
        icon: (
          <svg fill="currentColor" role="img" viewBox="0 0 24 24">
            <title>GitHub</title>
            <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
          </svg>
        ),
      },
      markdownUrl && {
        title: t('View as Markdown'),
        href: withBasePath(markdownUrl),
        icon: <TextIcon />,
      },
      {
        title: t('Open in Editor'),
        href: withBasePath("/editor?path=" + pathname),
        icon: <SquarePen />,
      },
    ].filter((v) => !!v);
  }, [githubUrl, markdownUrl, pathname, t, pageUrlProp]);

  return (
    <Popover>
      <PopoverTrigger
        {...props}
        className={(state) =>
          cn(
            buttonVariants({
              variant: 'secondary',
              size: 'sm',
            }),
            'gap-2 data-[popup-open]:bg-fd-accent data-[popup-open]:text-fd-accent-foreground',
            typeof props.className === 'function' ? props.className(state) : props.className,
          )
        }
      >
        {props.children ?? t('Open')}
        <ChevronDown className="size-3.5 text-fd-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent className="flex flex-col">
        {items.map((item) => (
          <a
            key={item.href}
            href={item.href}
            rel="noreferrer noopener"
            target="_blank"
            className="text-sm p-2 rounded-lg inline-flex items-center gap-2 hover:text-fd-accent-foreground hover:bg-fd-accent [&_svg]:size-4"
          >
            {item.icon}
            {item.title}
            <ExternalLinkIcon className="text-fd-muted-foreground size-3.5 ms-auto" />
          </a>
        ))}
      </PopoverContent>
    </Popover>
  );
}

function withBasePath(href: string) {
  // ignore external
  if (href.match(/^\w+:/) || href.startsWith('//')) return href;

  // only typed on Vite, destructuring would make Vite inline the whole env object
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '';
  return base.replace(/\/$/, '') + href;
}
