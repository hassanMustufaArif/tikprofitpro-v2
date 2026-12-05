import SectionWrapper from "@/components/landing/SectionWrapper";
import { HOME_FAQS as faqs } from "@/seo/homeFaqs";

export default function FAQSection() {
  return (
    <SectionWrapper className="!max-w-[1200px] !px-5 md:!px-8 pb-20 md:pb-28">
      <div className="grid gap-10 md:grid-cols-[1fr,1.6fr]">
      <div>
        <h2 className="mk-h2">Questions, answered</h2>
        <p className="mk-lead mt-4">Can't find your answer? The tutorials walk through every feature.</p>
      </div>
      <div>
        {/* <details> keeps every answer in the HTML (crawlers and the FAQPage JSON-LD need it). */}
        <div className="divide-y divide-[#ECECEE] border-y border-[#ECECEE]">
          {faqs.map((faq) => (
            <details key={faq.q} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-[15px] md:text-[16px] font-medium text-left text-[#0B0B0C] [&::-webkit-details-marker]:hidden">
                {faq.q}
                <span aria-hidden className="text-[#6B6F76] transition-transform group-open:rotate-45 text-xl leading-none">+</span>
              </summary>
              <p className="text-[15px] leading-relaxed pb-5" style={{ color: "#55595F" }}>{faq.a}</p>
            </details>
          ))}
        </div>
      </div>
      </div>
    </SectionWrapper>
  );
}
