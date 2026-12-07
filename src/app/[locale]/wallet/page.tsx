import { metaFor } from "@/lib/i18n/server";
import { WalletView } from "@/components/pages/WalletView";

export const generateMetadata = metaFor("/wallet", (t) => ({ title: t.wallet.title, description: t.wallet.subtitle }));

export default function WalletPage() {
  return <WalletView />;
}
