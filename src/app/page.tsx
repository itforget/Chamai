import { Marketplace } from "@/components/marketplace";
import { loadMarketplace } from "@/modules/marketplace/repository";
import { addDays, localDate } from "@/modules/availability/engine";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [data, query] = await Promise.all([loadMarketplace(), searchParams]);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) value.forEach((item) => params.append(key, item));
    else if (value !== undefined) params.set(key, value);
  }
  return (
    <Marketplace
      initial={data}
      initialSearch={params.toString()}
      defaultDay={addDays(localDate(), 1)}
    />
  );
}
