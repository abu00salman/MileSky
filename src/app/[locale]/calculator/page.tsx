import { metaFor } from "@/lib/i18n/server";
import { CalculatorView } from "@/components/pages/CalculatorView";

export const generateMetadata = metaFor("/calculator", (t) => ({ title: t.calculator.title, description: t.calculator.subtitle }));

export default function CalculatorPage() {
  return <CalculatorView />;
}
