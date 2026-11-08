import type { ReactElement } from "react";

import type { DofolloClient } from "../client";

export interface DofolloSchemaProps {
  client: Pick<DofolloClient, "getFixes" | "getSchema"> & Partial<Pick<DofolloClient, "confirmApplied">>;
  pageUrl?: string;
}

/** @deprecated Use RmrJsonLd({ path }). Missing pageUrl now safely emits nothing. */
export async function DofolloSchema({
  client,
  pageUrl,
}: DofolloSchemaProps): Promise<ReactElement | null> {
  if (!pageUrl) return null;
  try {
  const schemaFixes = await client.getSchema(pageUrl);

  if (!schemaFixes.length) {
    return null;
  }

  const markup = schemaFixes.map(fix => JSON.stringify(fix.schema_markup).replace(/</g, "\\u003c"));
  void client.confirmApplied?.(schemaFixes);
  return (
    <>
      {schemaFixes.map((fix, index) => (
        <script
          key={`${fix.page_url}:${fix.published_at}:${index}`}
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: markup[index],
          }}
        />
      ))}
    </>
  );
  } catch { return null; }
}
