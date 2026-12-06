import { Suspense } from "react";
import { Tour } from "@/components/agentic/tour";

/**
 * AI assistant section of the staff panel (D-088). The staff layout already checks the session.
 * `.ag .ag-staff` maps the assistant's colour tokens onto the staff palette (D-055), so it looks like the rest of the panel.
 */
export default function AiLayout({ children }: LayoutProps<"/staff/ai">) {
  return (
    <div className="ag ag-staff text-[15px] leading-normal">
      {children}
      <Suspense><Tour /></Suspense>
    </div>
  );
}
