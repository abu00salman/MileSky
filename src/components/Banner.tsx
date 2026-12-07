"use client";
import { useSession } from "@/components/providers";

/** Site-wide notice controlled from Admin › Settings (features.maintenanceBanner). */
export function MaintenanceBanner() {
  const { features } = useSession();
  const text = typeof features?.maintenanceBanner === "string" ? features.maintenanceBanner : "";
  if (!text) return null;
  return (
    <div role="status" className="bg-[var(--color-warn-soft)] px-4 py-2 text-center text-sm font-medium text-[var(--color-warn)]">
      {text}
    </div>
  );
}
