"use client";

import { gitConfig } from "@/lib/shared";
import Giscus from "@giscus/react";
import { PageFooter } from "fumadocs-ui/layouts/docs/page";

export function DocsFooter({ lang }: { lang: string }) {
  return (
    <>
      <PageFooter />
      <Giscus
        repo={`${gitConfig.user}/${gitConfig.repo}`}
        repoId={gitConfig.repoId}
        category={gitConfig.comments}
        categoryId={gitConfig.commentsId}
        mapping="pathname"
        strict="0"
        reactions-enabled="1"
        emit-metadata="0"
        input-position="top"
        theme="dark"
        lang={lang === 'cn' ? 'zh-CN' : lang}
        loading="lazy"
      />
    </>
  );
}
