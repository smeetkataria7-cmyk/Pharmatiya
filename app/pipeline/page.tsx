import SectionHeader from "@/components/ui/SectionHeader";
import top10 from "@/data/top10.json";

export const metadata = {
  title: "Pipeline ranking",
  description: "The top 10 drugs in public late-stage pipelines, ranked by trial stage and refreshed quarterly.",
  alternates: { canonical: "/pipeline/" },
  robots: { index: false, follow: false },
};

type Item = { rank: number; company: string; drug: string; indication: string; stage: string; nctId: string };

export default function PipelinePage() {
  const items = top10.items as Item[];
  const updated = top10.updated
    ? new Date(top10.updated).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
    : null;

  return (
    <section className="shell py-24">
      <SectionHeader
        as="h1"
        display
        eyebrow="Pipeline"
        title="Top 10 pipeline ranking"
        lede="Drugs in public pipelines, ranked by trial stage. Refreshed quarterly."
      />

      {items.length === 0 ? (
        <p className="mt-12 text-muted">The ranking will appear here once it has been published.</p>
      ) : (
        <>
          {updated && <p className="label tabular mt-10 text-faint">Last updated {updated}</p>}
          <p className="measure mt-4 text-muted">
            Built from public ClinicalTrials.gov registrations of recruiting or active trials. Each drug is the
            first investigational drug listed in its trial, ranked by most advanced phase, then by the number of
            active trials. Not validated against company disclosures. Each row links to its trial record.
          </p>
          <div className="mt-8 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <thead>
                <tr className="border-b border-rule">
                  <th className="label py-3 pr-6 font-medium text-faint">Rank</th>
                  <th className="label py-3 pr-6 font-medium text-faint">Company</th>
                  <th className="label py-3 pr-6 font-medium text-faint">Drug</th>
                  <th className="label py-3 pr-6 font-medium text-faint">Indication</th>
                  <th className="label py-3 font-medium text-faint">Stage</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={`${item.rank}-${item.drug}`} className="border-b border-rule align-top">
                    <td className="tabular py-4 pr-6">{item.rank}</td>
                    <td className="py-4 pr-6">{item.company}</td>
                    <td className="py-4 pr-6">{item.drug}</td>
                    <td className="py-4 pr-6 text-muted">{item.indication}</td>
                    <td className="py-4 whitespace-nowrap">
                      {item.stage}
                      {item.nctId && (
                        <>
                          {" "}
                          <a
                            href={`https://clinicaltrials.gov/study/${item.nctId}`}
                            className="text-accent underline underline-offset-4"
                            rel="noopener"
                          >
                            {item.nctId}
                          </a>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
