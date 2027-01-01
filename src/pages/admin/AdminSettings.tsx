import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { ImageCropModal } from "../../components/ImageCropModal";
import { deleteStickerRule, deleteStickerStorageFile, fetchStickerRules, saveStickerRule, uploadStickerFile, type QuizStickerMetric, type StickerRule, type StickerSlot } from "../../lib/stickers";
import { useStickerStore } from "../../store/useStickerStore";
import { showToast } from "../../store/useToast";

interface DraftRule {
  localKey: string;
  id?: string;
  slot: StickerSlot;
  label: string;
  metric: QuizStickerMetric | null;
  minValue: string;
  maxValue: string;
  stickerUrls: string[];
  removedUrls: string[];
  enabled: boolean;
  priority: number;
  dirty: boolean;
  saving: boolean;
  uploading: boolean;
}

function toDraft(rule: StickerRule): DraftRule {
  return {
    // Kartu Home harus memakai nama slot sebagai key agar applyTargetUpdate menemukan targetnya
    localKey: rule.slot === "quiz_result" ? rule.id : rule.slot,
    id: rule.id,
    slot: rule.slot,
    label: rule.label,
    metric: rule.metric,
    minValue: rule.minValue !== null ? String(rule.minValue) : "",
    maxValue: rule.maxValue !== null ? String(rule.maxValue) : "",
    stickerUrls: [...rule.stickerUrls],
    removedUrls: [],
    enabled: rule.enabled,
    priority: rule.priority,
    dirty: false,
    saving: false,
    uploading: false,
  };
}

function makeHomeDraft(slot: "home_no_due" | "home_due", existing?: StickerRule): DraftRule {
  if (existing) return toDraft(existing);
  return {
    localKey: slot,
    slot,
    label: slot === "home_no_due" ? "Tidak Ada Jatuh Tempo" : "Ada Jatuh Tempo",
    metric: null,
    minValue: "",
    maxValue: "",
    stickerUrls: [],
    removedUrls: [],
    enabled: true,
    priority: slot === "home_no_due" ? 1 : 2,
    dirty: false,
    saving: false,
    uploading: false,
  };
}

function parseNullableInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number.parseInt(trimmed, 10);
  return Number.isFinite(num) ? num : null;
}

const METRIC_OPTIONS: Array<{ value: QuizStickerMetric; label: string; hint: string }> = [
  { value: "perfect", label: "Benar Semua (0 salah)", hint: "Otomatis cocok bila siswa menjawab 100% benar." },
  { value: "accuracy", label: "Berdasarkan Akurasi (%)", hint: "Contoh: Min 0, Maks 59 untuk skor di bawah 60%." },
  { value: "wrong_count", label: "Berdasarkan Jumlah Salah", hint: "Contoh: Min 3, Maks kosong untuk salah >= 3 soal." },
  { value: "correct_count", label: "Berdasarkan Jumlah Benar", hint: "Contoh: Min 10, Maks kosong untuk benar >= 10 soal." },
];

export default function AdminSettings() {
  const setStoreRules = useStickerStore((s) => s.setRules);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [noDueDraft, setNoDueDraft] = useState<DraftRule>(() => makeHomeDraft("home_no_due"));
  const [dueDraft, setDueDraft] = useState<DraftRule>(() => makeHomeDraft("home_due"));
  const [quizDrafts, setQuizDrafts] = useState<DraftRule[]>([]);
  const [pendingCrop, setPendingCrop] = useState<{
    files: File[];
    index: number;
    slot: StickerSlot;
    targetKey: string;
  } | null>(null);

  const syncStoreFromState = (nextNoDue: DraftRule, nextDue: DraftRule, nextQuiz: DraftRule[]) => {
    const toRule = (d: DraftRule): StickerRule | null => {
      if (!d.id) return null;
      return {
        id: d.id,
        slot: d.slot,
        label: d.label,
        metric: d.metric,
        minValue: parseNullableInt(d.minValue),
        maxValue: parseNullableInt(d.maxValue),
        stickerUrls: d.stickerUrls,
        enabled: d.enabled,
        priority: d.priority,
      };
    };
    const rules = [toRule(nextNoDue), toRule(nextDue), ...nextQuiz.map(toRule)].filter((r): r is StickerRule => r !== null);
    setStoreRules(rules);
  };

  useEffect(() => {
    fetchStickerRules()
      .then((rules) => {
        const noDue = rules.find((r) => r.slot === "home_no_due");
        const due = rules.find((r) => r.slot === "home_due");
        const quiz = rules.filter((r) => r.slot === "quiz_result").map(toDraft);
        setNoDueDraft(makeHomeDraft("home_no_due", noDue));
        setDueDraft(makeHomeDraft("home_due", due));
        setQuizDrafts(quiz);
        setStoreRules(rules);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Gagal memuat pengaturan stiker");
        setLoading(false);
      });
  }, [setStoreRules]);

  const handleSaveDraft = async (draft: DraftRule, applyUpdate: (updated: DraftRule) => void) => {
    if (draft.saving) return;
    applyUpdate({ ...draft, saving: true });
    try {
      const saved = await saveStickerRule({
        id: draft.id,
        slot: draft.slot,
        label: draft.label || "Aturan Stiker",
        metric: draft.metric,
        minValue: parseNullableInt(draft.minValue),
        maxValue: parseNullableInt(draft.maxValue),
        stickerUrls: draft.stickerUrls,
        enabled: draft.enabled,
        priority: draft.priority,
      });
      for (const removedUrl of draft.removedUrls) {
        if (!saved.stickerUrls.includes(removedUrl)) {
          void deleteStickerStorageFile(removedUrl).catch(() => {});
        }
      }
      const next = toDraft(saved);
      applyUpdate(next);
      showToast("Pengaturan stiker berhasil disimpan.", "success");
    } catch (err) {
      applyUpdate({ ...draft, saving: false });
      showToast(err instanceof Error ? err.message : "Gagal menyimpan stiker.", "error");
    }
  };

  const applyTargetUpdate = (targetKey: string, updater: (prev: DraftRule) => DraftRule) => {
    if (targetKey === "home_no_due") setNoDueDraft(updater);
    else if (targetKey === "home_due") setDueDraft(updater);
    else updateQuizDraft(targetKey, updater);
  };

  const startStickerUploadQueue = (files: FileList | null, draft: DraftRule) => {
    if (!files || files.length === 0) return;
    const validFiles: File[] = [];
    for (const file of Array.from(files)) {
      if (file.size > 5 * 1024 * 1024) {
        showToast(`Ukuran stiker "${file.name}" melebihi 5 MB.`, "error");
        continue;
      }
      validFiles.push(file);
    }
    if (validFiles.length === 0) return;
    setPendingCrop({
      files: validFiles,
      index: 0,
      slot: draft.slot,
      targetKey: draft.localKey,
    });
  };

  const advancePendingCrop = () => {
    setPendingCrop((prev) => {
      if (!prev) return null;
      if (prev.index + 1 < prev.files.length) {
        return { ...prev, index: prev.index + 1 };
      }
      return null;
    });
  };

  const handleConfirmStickerCrop = async (processedFile: File) => {
    if (!pendingCrop) return;
    const { slot, targetKey } = pendingCrop;
    applyTargetUpdate(targetKey, (prev) => ({ ...prev, uploading: true }));
    try {
      const url = await uploadStickerFile(processedFile, slot);
      applyTargetUpdate(targetKey, (prev) => ({
        ...prev,
        stickerUrls: [...prev.stickerUrls, url],
        dirty: true,
        uploading: false,
      }));
      showToast("Stiker diupload. Klik Simpan untuk menerapkan.", "info");
    } catch (err) {
      applyTargetUpdate(targetKey, (prev) => ({ ...prev, uploading: false }));
      showToast(err instanceof Error ? err.message : "Gagal mengupload stiker.", "error");
    } finally {
      advancePendingCrop();
    }
  };

  const handleRemoveSticker = (url: string, applyUpdate: (updater: (prev: DraftRule) => DraftRule) => void) => {
    applyUpdate((prev) => ({
      ...prev,
      stickerUrls: prev.stickerUrls.filter((u) => u !== url),
      removedUrls: prev.removedUrls.includes(url) ? prev.removedUrls : [...prev.removedUrls, url],
      dirty: true,
    }));
  };

  const addQuizRule = () => {
    const nextPriority = quizDrafts.length > 0 ? Math.max(...quizDrafts.map((d) => d.priority)) + 10 : 10;
    setQuizDrafts((prev) => [
      ...prev,
      {
        localKey: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        slot: "quiz_result",
        label: "Aturan Stiker Baru",
        metric: "accuracy",
        minValue: "0",
        maxValue: "100",
        stickerUrls: [],
        removedUrls: [],
        enabled: true,
        priority: nextPriority,
        dirty: true,
        saving: false,
        uploading: false,
      },
    ]);
  };

  const updateQuizDraft = (localKey: string, updater: (prev: DraftRule) => DraftRule) => {
    setQuizDrafts((prev) => prev.map((d) => (d.localKey === localKey ? updater(d) : d)));
  };

  const handleDeleteQuizRule = async (draft: DraftRule) => {
    if (draft.id) {
      try {
        await deleteStickerRule(draft.id);
        for (const url of [...draft.stickerUrls, ...draft.removedUrls]) {
          void deleteStickerStorageFile(url).catch(() => {});
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Gagal menghapus aturan.", "error");
        return;
      }
    } else {
      for (const url of [...draft.stickerUrls, ...draft.removedUrls]) {
        void deleteStickerStorageFile(url).catch(() => {});
      }
    }
    const nextQuiz = quizDrafts.filter((d) => d.localKey !== draft.localKey);
    setQuizDrafts(nextQuiz);
    syncStoreFromState(noDueDraft, dueDraft, nextQuiz);
    showToast("Aturan stiker dihapus.", "success");
  };

  const moveQuizRule = async (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= quizDrafts.length) return;
    const next = [...quizDrafts];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    const reindexed = next.map((d, i) => ({
      ...d,
      priority: (i + 1) * 10,
      dirty: true,
    }));
    setQuizDrafts(reindexed);
    // Simpan urutan baru untuk aturan yang sudah punya ID
    for (const d of reindexed) {
      if (d.id) {
        try {
          await saveStickerRule({
            id: d.id,
            slot: d.slot,
            label: d.label,
            metric: d.metric,
            minValue: parseNullableInt(d.minValue),
            maxValue: parseNullableInt(d.maxValue),
            stickerUrls: d.stickerUrls,
            enabled: d.enabled,
            priority: d.priority,
          });
        } catch {
          // Biarkan tombol Simpan manual tetap tersedia
        }
      }
    }
    syncStoreFromState(noDueDraft, dueDraft, reindexed);
  };

  if (loading) return <div className="flex justify-center py-12"><span className="loading loading-spinner loading-md text-primary" /></div>;
  if (error) return <p className="text-error text-xs text-center py-10">Kesalahan: {error}</p>;

  const renderHomeCard = (title: string, desc: string, draft: DraftRule, setDraft: React.Dispatch<React.SetStateAction<DraftRule>>, isNoDue: boolean) => (
    <div className="card bg-base-100 border border-base-300">
      <div className="card-body p-4 gap-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="m-0 text-sm font-semibold text-base-content">{title}</h3>
            <p className="text-[11px] text-base-content/60 m-0 mt-0.5">{desc}</p>
          </div>
          <label className="flex items-center gap-1.5 text-xs font-medium text-base-content cursor-pointer shrink-0">
            <input type="checkbox" className="toggle toggle-success toggle-xs sm:toggle-sm" checked={draft.enabled} onChange={(e) => setDraft((prev) => ({ ...prev, enabled: e.target.checked, dirty: true }))} />
            <span>{draft.enabled ? "Aktif" : "Nonaktif"}</span>
          </label>
        </div>

        {/* Grid Stiker */}
        <div className="flex flex-wrap items-center gap-2">
          {draft.stickerUrls.map((url) => (
            <div key={url} className="relative group w-20 h-20 rounded-box border border-base-300 bg-base-200/70 p-1.5 flex items-center justify-center overflow-hidden">
              <img src={url} alt="Stiker" className="w-full h-full object-contain" />
              <button
                type="button"
                onClick={() => void handleRemoveSticker(url, setDraft)}
                title="Hapus stiker"
                aria-label="Hapus stiker"
                className="btn btn-error btn-circle btn-xs w-5 h-5 min-h-0 absolute top-1 right-1 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
              >
                ✕
              </button>
            </div>
          ))}

          <label className="w-20 h-20 rounded-box border border-dashed border-base-300 hover:border-primary bg-base-200/40 hover:bg-base-200 flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-base-content/65 hover:text-primary cursor-pointer transition-colors text-center px-1">
            <Plus className="w-4 h-4" />
            <span>{draft.uploading ? "Upload..." : "Upload"}</span>
            <input
              type="file"
              multiple
              accept="image/*,.gif,.webp,.apng,.png,.jpg,.jpeg"
              disabled={draft.uploading}
              onChange={(e) => {
                startStickerUploadQueue(e.target.files, draft);
                e.target.value = "";
              }}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-base-300">
          <span className="text-[11px] text-base-content/60">{draft.stickerUrls.length > 0 ? `${draft.stickerUrls.length} stiker (acak)` : "Kosong = ikon bawaan"}</span>
          <button
            type="button"
            disabled={draft.saving || draft.uploading}
            onClick={() =>
              void handleSaveDraft(draft, (updated) => {
                setDraft(updated);
                if (!updated.saving) {
                  if (isNoDue) syncStoreFromState(updated, dueDraft, quizDrafts);
                  else syncStoreFromState(noDueDraft, updated, quizDrafts);
                }
              })
            }
            className={`btn btn-xs sm:btn-sm ${
              draft.dirty ? "btn-primary" : "btn-outline border-base-300 bg-base-100"
            }`}
          >
            {draft.saving ? "Menyimpan..." : draft.dirty ? "Simpan Perubahan" : "Simpan"}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <p className="text-xs text-base-content/65 m-0">
        Upload stiker diam atau bergerak (GIF / animated WebP / PNG, maks 5 MB) untuk Home siswa dan layar Quiz Selesai.
      </p>

      {/* Bagian 1: Stiker Home Siswa */}
      <section className="space-y-2.5">
        <h3 className="m-0 text-sm font-semibold text-base-content">1. Stiker Home Siswa (Status Jatuh Tempo FSRS)</h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {renderHomeCard("Tidak Ada Jatuh Tempo", 'Menggantikan kotak centang hijau pada kartu "Semua Ulangan Beres" di Home siswa.', noDueDraft, setNoDueDraft, true)}
          {renderHomeCard("Ada Jatuh Tempo", 'Ditampilkan di kartu "Waktunya Ulang" saat siswa memiliki materi jatuh tempo.', dueDraft, setDueDraft, false)}
        </div>
      </section>

      {/* Bagian 2: Aturan Stiker Hasil Quiz */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="m-0 text-sm font-semibold text-base-content">2. Stiker Hasil Quiz (Kosakata &amp; Kanji)</h3>
            <p className="text-[11px] text-base-content/60 m-0 mt-0.5">Aturan paling atas yang cocok akan dipilih.</p>
          </div>
          <button type="button" onClick={addQuizRule} className="btn btn-primary btn-xs sm:btn-sm gap-1">
            <Plus className="w-3.5 h-3.5" /> Tambah Aturan
          </button>
        </div>

        {quizDrafts.length === 0 ? (
          <div className="card bg-base-100 border border-dashed border-base-300 p-6 text-center text-xs text-base-content/60">
            Belum ada aturan stiker Quiz. Klik <strong>Tambah Aturan</strong> untuk mulai menambahkan.
          </div>
        ) : (
          <div className="space-y-3">
            {quizDrafts.map((draft, idx) => {
              const metricMeta = METRIC_OPTIONS.find((m) => m.value === (draft.metric ?? "accuracy"));
              const isPerfect = draft.metric === "perfect";
              return (
                <div key={draft.localKey} className="card bg-base-100 border border-base-300">
                  <div className="card-body p-4 gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-base-300 pb-2.5">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="badge badge-soft badge-neutral badge-xs font-mono tabular-nums">#{idx + 1}</span>
                        <input
                          type="text"
                          value={draft.label}
                          maxLength={80}
                          onChange={(e) =>
                            updateQuizDraft(draft.localKey, (p) => ({
                              ...p,
                              label: e.target.value,
                              dirty: true,
                            }))
                          }
                          placeholder="Nama aturan (mis. Benar Semua / Salah >= 3)"
                          className="input input-bordered input-xs sm:input-sm bg-base-100 border-base-300 font-medium w-full max-w-xs"
                        />
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void moveQuizRule(idx, -1)}
                          title="Naikkan prioritas"
                          className="btn btn-xs btn-square btn-ghost border border-base-300"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === quizDrafts.length - 1}
                          onClick={() => void moveQuizRule(idx, 1)}
                          title="Turunkan prioritas"
                          className="btn btn-xs btn-square btn-ghost border border-base-300"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <label className="flex items-center gap-1 text-xs font-medium cursor-pointer px-1.5">
                          <input
                            type="checkbox"
                            className="toggle toggle-success toggle-xs"
                            checked={draft.enabled}
                            onChange={(e) =>
                              updateQuizDraft(draft.localKey, (p) => ({
                                ...p,
                                enabled: e.target.checked,
                                dirty: true,
                              }))
                            }
                          />
                          <span className="hidden sm:inline">{draft.enabled ? "Aktif" : "Off"}</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => void handleDeleteQuizRule(draft)}
                          className="btn btn-xs btn-square btn-ghost text-error hover:bg-error/10"
                          title="Hapus aturan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Kondisi Perhitungan */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-medium text-base-content/65 block">Jenis Perhitungan</span>
                        <select
                          value={draft.metric ?? "accuracy"}
                          onChange={(e) =>
                            updateQuizDraft(draft.localKey, (p) => ({
                              ...p,
                              metric: e.target.value as QuizStickerMetric,
                              dirty: true,
                            }))
                          }
                          className="select select-bordered select-xs sm:select-sm bg-base-100 border-base-300 w-full"
                        >
                          {METRIC_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      {!isPerfect && (
                        <>
                          <label className="block space-y-1">
                            <span className="text-[11px] font-medium text-base-content/65 block">Minimal {draft.metric === "accuracy" ? "(%)" : "(soal)"}</span>
                            <input
                              type="number"
                              min={0}
                              value={draft.minValue}
                              onChange={(e) =>
                                updateQuizDraft(draft.localKey, (p) => ({
                                  ...p,
                                  minValue: e.target.value,
                                  dirty: true,
                                }))
                              }
                              placeholder="Kosong = tanpa batas"
                              className="input input-bordered input-xs sm:input-sm bg-base-100 border-base-300 w-full font-mono tabular-nums"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-[11px] font-medium text-base-content/65 block">Maksimal {draft.metric === "accuracy" ? "(%)" : "(soal)"}</span>
                            <input
                              type="number"
                              min={0}
                              value={draft.maxValue}
                              onChange={(e) =>
                                updateQuizDraft(draft.localKey, (p) => ({
                                  ...p,
                                  maxValue: e.target.value,
                                  dirty: true,
                                }))
                              }
                              placeholder="Kosong = tanpa batas"
                              className="input input-bordered input-xs sm:input-sm bg-base-100 border-base-300 w-full font-mono tabular-nums"
                            />
                          </label>
                        </>
                      )}
                    </div>
                    {metricMeta && <p className="text-[11px] text-base-content/60 m-0">{metricMeta.hint}</p>}

                    {/* Grid Upload Banyak Stiker */}
                    <div className="flex flex-wrap items-center gap-2">
                      {draft.stickerUrls.map((url) => (
                        <div key={url} className="relative group w-20 h-20 rounded-box border border-base-300 bg-base-200/70 p-1.5 flex items-center justify-center overflow-hidden">
                          <img src={url} alt="Stiker Quiz" className="w-full h-full object-contain" />
                          <button
                            type="button"
                            onClick={() => void handleRemoveSticker(url, (fn) => updateQuizDraft(draft.localKey, fn))}
                            title="Hapus stiker"
                            aria-label="Hapus stiker"
                            className="btn btn-error btn-circle btn-xs w-5 h-5 min-h-0 absolute top-1 right-1 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                          >
                            ✕
                          </button>
                        </div>
                      ))}

                      <label className="w-20 h-20 rounded-box border border-dashed border-base-300 hover:border-primary bg-base-200/40 hover:bg-base-200 flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-base-content/65 hover:text-primary cursor-pointer transition-colors text-center px-1">
                        <Plus className="w-4 h-4" />
                        <span>{draft.uploading ? "Upload..." : "Upload"}</span>
                        <input
                          type="file"
                          multiple
                          accept="image/*,.gif,.webp,.apng,.png,.jpg,.jpeg"
                          disabled={draft.uploading}
                          onChange={(e) => {
                            startStickerUploadQueue(e.target.files, draft);
                            e.target.value = "";
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-base-300">
                      <span className="text-[11px] text-base-content/60">{draft.stickerUrls.length} stiker dalam aturan ini (acak)</span>
                      <button
                        type="button"
                        disabled={draft.saving || draft.uploading}
                        onClick={() =>
                          void handleSaveDraft(draft, (updated) => {
                            const nextQuiz = quizDrafts.map((d) => (d.localKey === draft.localKey ? updated : d));
                            setQuizDrafts(nextQuiz);
                            if (!updated.saving) {
                              syncStoreFromState(noDueDraft, dueDraft, nextQuiz);
                            }
                          })
                        }
                        className={`btn btn-xs sm:btn-sm ${
                          draft.dirty ? "btn-primary" : "btn-outline border-base-300 bg-base-100"
                        }`}
                      >
                        {draft.saving ? "Menyimpan..." : draft.dirty ? "Simpan Aturan" : "Simpan"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ImageCropModal
        file={pendingCrop ? pendingCrop.files[pendingCrop.index] ?? null : null}
        title="Sesuaikan Stiker"
        cropShape="rect"
        outputSize={512}
        allowPassthrough
        queueLabel={pendingCrop && pendingCrop.files.length > 1 ? `${pendingCrop.index + 1} / ${pendingCrop.files.length}` : undefined}
        onCancel={advancePendingCrop}
        onConfirm={(res) => handleConfirmStickerCrop(res.file)}
      />
    </div>
  );
}
