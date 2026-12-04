import { getMessages } from "@/i18n";

type Doc = { title: string; lead: string; sections: { title: string; body: string[] }[] };

export function LegalPage({ doc }: { doc: Doc }) {
  const t = getMessages();
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-3xl font-bold text-night">{doc.title}</h1>
      <p className="mt-2 text-sm text-ink-muted">{t.legal.updated}</p>
      <p className="mt-5 leading-relaxed">{doc.lead}</p>
      <ol className="mt-8 space-y-6">
        {doc.sections.map((s, i) => (
          <li key={s.title} className="rounded-2xl border border-line bg-white p-5 sm:p-6">
            <h2 className="text-lg font-bold text-night">
              {new Intl.NumberFormat("ar-EG").format(i + 1)}. {s.title}
            </h2>
            <ul className="mt-3 list-disc space-y-2 ps-5 leading-relaxed">
              {s.body.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </article>
  );
}
