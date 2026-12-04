"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { getBrowserClient } from "@/lib/supabase/browser";
import { compressImage } from "@/lib/image";
import { deleteFile, registerFile } from "@/app/actions/business";
import { FILE_RULES, type FileKind } from "@/lib/business";
import type { FileRow } from "@/lib/seller";
import type { Messages } from "@/i18n";

type Props = {
  businessId: string;
  kind: FileKind;
  files: FileRow[];
  editable: boolean;
  fm: Messages["form"]["files"];
  /** extra warning under the hint (e.g. "changing documents sends it back to review") */
  note?: string;
};

const EXT: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export function FileSection({ businessId, kind, files, editable, fm, note }: Props) {
  const rule = FILE_RULES[kind];
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const isPhoto = kind === "photo";
  const full = files.length >= rule.max;

  async function onPick(list: FileList | null) {
    if (!list?.length) return;
    setError(null);
    setBusy(true);
    const room = rule.max - files.length;
    const picked = Array.from(list).slice(0, room);
    if (list.length > room) setError(fm.tooMany);
    try {
      for (const file of picked) {
        const typeOk = isPhoto ? file.type.startsWith("image/") : (rule.mimes as readonly string[]).includes(file.type);
        if (!typeOk) {
          setError(fm.badType);
          continue;
        }
        let body: Blob = file;
        if (isPhoto) {
          try {
            body = await compressImage(file);
          } catch {
            setError(fm.tooBig);
            continue;
          }
        }
        if (body.size > rule.maxBytes) {
          setError(fm.tooBig);
          continue;
        }
        const path = `${businessId}/${crypto.randomUUID()}.${EXT[body.type] ?? "bin"}`;
        const { error: upErr } = await getBrowserClient().storage.from(rule.bucket).upload(path, body, { contentType: body.type, upsert: false });
        if (upErr) {
          setError(fm.failed);
          continue;
        }
        const res = await registerFile(businessId, kind, path, file.name);
        if (!res.ok) setError(res.message ?? fm.failed);
      }
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
      startTransition(() => router.refresh());
    }
  }

  async function onDelete(id: string) {
    setBusy(true);
    const res = await deleteFile(id);
    if (!res.ok) setError(res.message ?? fm.failed);
    setBusy(false);
    startTransition(() => router.refresh());
  }

  const done = files.length >= rule.min;
  return (
    <div className="rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold">
          <span aria-hidden className={`me-2 inline-block h-2.5 w-2.5 rounded-full ${done ? "bg-lime" : "bg-line"}`} />
          {fm[kind]}
        </h4>
        <span className="text-xs text-ink-muted">{fm.count.replace("{n}", String(files.length)).replace("{max}", String(rule.max))}</span>
      </div>
      <p className="mt-1 text-xs text-ink-muted">{isPhoto ? fm.photosHint : fm.docsHint}</p>
      {editable && note && <p className="mt-1 text-xs font-semibold text-amber-800">{note}</p>}

      {files.length > 0 && (
        <ul className={isPhoto ? "mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5" : "mt-3 space-y-2"}>
          {files.map((f) =>
            isPhoto ? (
              <li key={f.id} className="relative overflow-hidden rounded-lg border border-line bg-surface">
                {f.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={f.url} alt={f.original_name ?? ""} className="aspect-square w-full object-cover" />
                ) : (
                  <div className="aspect-square" />
                )}
                {editable && (
                  <button type="button" onClick={() => onDelete(f.id)} disabled={busy} className="absolute end-1 top-1 rounded-md bg-white/90 px-2 py-0.5 text-xs font-semibold text-red-700">
                    {fm.delete}
                  </button>
                )}
              </li>
            ) : (
              <li key={f.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2 text-sm">
                <span dir="auto" className="truncate">{f.original_name}</span>
                {editable && (
                  <button type="button" onClick={() => onDelete(f.id)} disabled={busy} className="shrink-0 text-xs font-semibold text-red-700">
                    {fm.delete}
                  </button>
                )}
              </li>
            ),
          )}
        </ul>
      )}

      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}

      {editable && !full && (
        <label className={`mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-brand px-4 text-sm font-semibold text-brand hover:bg-surface ${busy ? "pointer-events-none opacity-60" : ""}`}>
          {busy ? fm.uploading : fm.upload}
          <input
            ref={input}
            type="file"
            className="sr-only"
            multiple={isPhoto || kind === "financials"}
            accept={isPhoto ? "image/*" : rule.mimes.join(",")}
            onChange={(e) => onPick(e.target.files)}
            disabled={busy}
          />
        </label>
      )}
    </div>
  );
}
