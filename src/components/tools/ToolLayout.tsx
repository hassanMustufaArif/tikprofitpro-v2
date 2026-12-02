import type { ReactNode } from "react";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import { Breadcrumbs } from "./parts";
import type { Crumb } from "@/seo/schema";

/** Public marketing shell for the free tools, report and blog pages. */
export default function ToolLayout({ crumbs, children }: { crumbs: Crumb[]; children: ReactNode }) {
  return (
    <div className="mk-page min-h-screen flex flex-col">
      <Navbar variant="light" />
      <main className="flex-1 pt-24 md:pt-28 pb-20">
        <div className="mx-auto max-w-[960px] px-5 md:px-8">
          <Breadcrumbs items={crumbs} />
          {children}
        </div>
      </main>
      <Footer variant="light" />
    </div>
  );
}
