import type { ReactElement } from "react";

import type { DofolloClient } from "../client";
import type { DofolloMetadataResult, TitleFix } from "../types";
import type { Metadata } from "next";
import { mergeMetadata, metadataForFixes } from "../rankmerabbit";

export interface DofolloHeadProps {
  client: Pick<DofolloClient, "getTitle"> & Partial<Pick<DofolloClient, "getFixesForPage" | "confirmApplied">>;
  pageUrl: string;
  fallbackTitle?: string | null;
  metadata?: Metadata;
}

export interface DofolloHeadData {
  title: string | null;
  titleFix: TitleFix | null;
}

/** @deprecated Use getPageSeo(path). */
export async function getDofolloHeadData({
  client,
  pageUrl,
  fallbackTitle = null,
}: DofolloHeadProps): Promise<DofolloHeadData> {
  const titleFix = await client.getTitle(pageUrl);

  return {
    title: titleFix?.new_title ?? fallbackTitle,
    titleFix,
  };
}

/** @deprecated Use withSeo(path, metadata). */
export async function getDofolloMetadata(props: DofolloHeadProps): Promise<DofolloMetadataResult> {
  if (props.client.getFixesForPage) {
    const { metadata, applied } = metadataForFixes(await props.client.getFixesForPage(props.pageUrl));
    void props.client.confirmApplied?.(applied);
    return mergeMetadata({ ...props.metadata, title: props.metadata?.title ?? props.fallbackTitle ?? undefined }, metadata);
  }
  const { title, titleFix } = await getDofolloHeadData(props);

  if (!title) {
    return {};
  }

  if (titleFix) void props.client.confirmApplied?.([titleFix]);
  return { title };
}

/** @deprecated Use withSeo for App Router or PagesSeoHead for Pages Router. */
export async function DofolloHead(props: DofolloHeadProps): Promise<ReactElement | null> {
  const { title, titleFix } = await getDofolloHeadData(props);

  if (!title) {
    return null;
  }

  if (titleFix) void props.client.confirmApplied?.([titleFix]);
  return <title>{title}</title>;
}
