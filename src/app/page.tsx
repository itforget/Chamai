import { Marketplace } from "@/components/marketplace";
import { loadMarketplace } from "@/modules/marketplace/repository";

export const dynamic = "force-dynamic";

export default async function Home() {
  const data = await loadMarketplace();
  return <Marketplace initial={data} />;
}
