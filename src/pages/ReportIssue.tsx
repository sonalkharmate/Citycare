import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, MEDIA_UNAVAILABLE_FALLBACK, api, loadAppConfig, post } from "../api";
import { useAuth } from "../auth";
import { CATEGORIES, categoryLabel, severityLabel } from "../constants";
import type { Priority, Report, Severity } from "../types";
import CityMap from "../components/CityMap";
import { PageHeader } from "../components/Layout";
import { AlertBox, PriorityPill } from "../components/ui";
import { Camera, Check, MapPin, Mic, Sparkle, Trash, Upload, Video } from "../components/Icons";

type PendingFile = { id: string; file: File; kind: "photo" | "video" | "voice"; preview: string | null; label: string };

interface CreateResponse {
  report: Report;
  analysis: {
    priority: { score: number; label: Priority; factors: { label: string; value: number; detail: string }[] };
    department: { id: string | null; confidence: number; reason: string };
    duplicates: { reportId: string; score: number; distanceMetres: number; title: string }[];
    summary: string;
    autoMergedInto: string | null;
    note: string;
  };
}

export default function ReportIssue() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "roads_potholes",
    severity: "medium" as Severity,
    address: "",
    isPublic: true,
  });
  const [coords, setCoords] = useState<[number, number] | null>(null);
  const [accuracy, setAccuracy] = useState<number | undefined>();
  const [source, setSource] = useState<"gps" | "map" | "manual">("map");
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [mediaStorage, setMediaStorage] = useState<boolean | null>(null);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [hint, setHint] = useState<{ category: string; confidence: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CreateResponse | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const photoInput = useRef<HTMLInputElement | null>(null);
  const videoInput = useRef<HTMLInputElement | null>(null);
  const voiceInput = useRef<HTMLInputElement | null>(null);
  const mediaStorageRef = useRef<boolean | null>(null);
  mediaStorageRef.current = mediaStorage;
  const uploadsOpen = mediaStorage === true;

  useEffect(() => {
    void loadAppConfig()
      .then((config) => {
        setMediaStorage(config.mediaStorage === true);
        setMediaNotice(config.mediaStorage ? null : config.mediaNotice || MEDIA_UNAVAILABLE_FALLBACK);
      })
      .catch(() => {
        setMediaStorage(false);
        setMediaNotice(MEDIA_UNAVAILABLE_FALLBACK);
      });
  }, []);

  useEffect(() => {
    if (mediaStorage !== false) return;
    setFiles((prev) => {
      prev.forEach((item) => item.preview && URL.revokeObjectURL(item.preview));
      return [];
    });
    if (recorderRef.current) stopRecording();
  }, [mediaStorage]);

  useEffect(
    () => () => {
      files.forEach((f) => f.preview && URL.revokeObjectURL(f.preview));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [],
  );

  const addFiles = (list: FileList | null, kind: "photo" | "video" | "voice") => {
    if (!list || mediaStorageRef.current !== true) return;
    const next: PendingFile[] = [];
    for (const file of Array.from(list)) {
      next.push({
        id: crypto.randomUUID(),
        file,
        kind,
        preview: kind === "photo" ? URL.createObjectURL(file) : null,
        label:
          kind === "voice"
            ? `Voice note · ${Math.round(file.size / 1024)} KB`
            : `${file.name} · ${(file.size / (1024 * 1024)).toFixed(1)} MB`,
      });
    }
    setFiles((prev) => [...prev, ...next].slice(0, 6));
  };

  const removeFile = (id: string) => {
    setFiles((prev) => {
      const item = prev.find((f) => f.id === id);
      if (item?.preview) URL.revokeObjectURL(item.preview);
      return prev.filter((f) => f.id !== id);
    });
  };

  const useGps = () => {
    if (!navigator.geolocation) {
      setError("This browser does not support geolocation. Place a pin on the map instead.");
      return;
    }
    setNotice("Requesting your location…");
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const next: [number, number] = [position.coords.latitude, position.coords.longitude];
        setCoords(next);
        setAccuracy(position.coords.accuracy);
        setSource("gps");
        setNotice("Location captured. You can drag the pin to adjust it.");
        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${next[0]}&lon=${next[1]}`,
            { headers: { Accept: "application/json" } },
          );
          if (response.ok) {
            const data = (await response.json()) as { display_name?: string };
            if (data.display_name && !form.address) {
              setForm((prev) => ({ ...prev, address: data.display_name!.split(",").slice(0, 5).join(",") }));
            }
          }
        } catch {
          /* reverse geocoding is a convenience; the pin is the source of truth */
        }
      },
      () => {
        setNotice(null);
        setError("Location permission was denied. You can still select the location on the map.");
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  };

  const startRecording = async () => {
    if (mediaStorageRef.current !== true) {
      setError(mediaNotice ?? MEDIA_UNAVAILABLE_FALLBACK);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Recording is not supported in this browser. Upload a voice file instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        stream.getTracks().forEach((track) => track.stop());
        if (blob.size > 0 && mediaStorageRef.current === true) {
          const file = new File([blob], `voice-note-${Date.now()}.webm`, { type: blob.type || "audio/webm" });
          setFiles((prev) =>
            [
              ...prev,
              {
                id: crypto.randomUUID(),
                file,
                kind: "voice" as const,
                preview: null,
                label: `Recorded voice note · ${Math.round(blob.size / 1024)} KB`,
              },
            ].slice(0, 6),
          );
        }
        setRecording(false);
        setRecordSeconds(0);
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    } catch {
      setError("Microphone permission was denied. You can upload an audio file instead.");
    }
  };

  const stopRecording = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    recorderRef.current?.stop();
    recorderRef.current = null;
  };

  const suggestCategory = async () => {
    if (form.description.trim().length < 15) {
      setError("Write a few more words about the problem so the suggestion has something to work with.");
      return;
    }
    try {
      const data = await post<{ category: string; confidence: number }>("/api/ai/category-hint", {
        text: `${form.title} ${form.description}`,
      });
      setHint(data);
      if (data.confidence > 0) {
        setForm((prev) => ({ ...prev, category: data.category }));
        setNotice(`Suggested category: ${categoryLabel(data.category)} (keyword match, confidence ${Math.round(data.confidence * 100)}%). You can change it.`);
      } else {
        setNotice("No keyword match found. Please choose the category manually.");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to run the category suggestion.");
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!coords) {
      setError("Select the issue location on the map or use your GPS position.");
      return;
    }
    if (form.description.trim().length < 20) {
      setError("Please describe the problem in at least 20 characters.");
      return;
    }
    setBusy(true);
    try {
      const data = await post<CreateResponse>("/api/reports", {
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        severity: form.severity,
        address: form.address.trim(),
        lat: coords[0],
        lng: coords[1],
        locationSource: source,
        accuracy,
        isPublic: form.isPublic,
      });

      const uploadErrors: string[] = [];
      if (mediaStorageRef.current === true) {
        for (const item of files) {
          const fd = new FormData();
          fd.append("file", item.file);
          try {
            await api(`/api/media/report/${data.report.id}`, { method: "POST", formData: fd });
          } catch (err) {
            uploadErrors.push(`${item.label}: ${err instanceof ApiError ? err.message : "upload failed"}`);
          }
        }
      }
      setResult(data);
      if (uploadErrors.length) {
        setError(`The report was saved, but some media failed to upload — ${uploadErrors.join("; ")}`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to submit your report.");
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    const { report, analysis } = result;
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader kicker="Recorded" title="Report submitted" subtitle="Your ticket number is permanent — use it to track this issue." />
        <div className="rounded-[22px] border border-brass/40 bg-ivory p-6 sm:p-7 dark:border-night-600 dark:bg-night-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">Ticket number</p>
              <p className="cc-serif text-[32px] text-forest-600 dark:text-sage">{report.ticketNo}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <PriorityPill priority={analysis.priority.label} />
              <span className="cc-chip bg-oat text-ink-soft dark:bg-night-600 dark:text-[#cfd8cd]">
                Priority score {analysis.priority.score}/100
              </span>
            </div>
          </div>

          {analysis.autoMergedInto && (
            <div className="mt-4">
              <AlertBox tone="warning">
                This report was automatically linked as a duplicate of an existing issue because the location and text are
                highly similar. Authorities can reverse the merge, and you can follow the merged report for updates.
              </AlertBox>
            </div>
          )}

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-oat bg-cream/60 p-4 dark:border-night-600 dark:bg-night-800">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">AI-assisted summary</p>
              <p className="mt-1.5 text-sm text-ink-soft dark:text-[#a8b6ac]">{analysis.summary}</p>
            </div>
            <div className="rounded-xl border border-oat bg-cream/60 p-4 dark:border-night-600 dark:bg-night-800">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Department suggestion</p>
              <p className="mt-1.5 text-sm text-ink-soft dark:text-[#a8b6ac]">{analysis.department.reason}</p>
              <p className="mt-1 text-xs text-ink-muted">Confidence {Math.round(analysis.department.confidence * 100)}%</p>
            </div>
          </div>

          {analysis.duplicates.length > 0 && (
            <div className="mt-4 rounded-xl border border-oat p-4 dark:border-night-600">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Similar reports found</p>
              <ul className="mt-2 space-y-1.5 text-sm">
                {analysis.duplicates.map((d) => (
                  <li key={d.reportId} className="flex flex-wrap items-center justify-between gap-2">
                    <Link to={`/reports/${d.reportId}`} className="cc-link">
                      {d.title}
                    </Link>
                    <span className="text-xs text-ink-muted">
                      {Math.round(d.score * 100)}% match · {d.distanceMetres} m away
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {error && (
            <div className="mt-4">
              <AlertBox tone="warning">{error}</AlertBox>
            </div>
          )}

          <p className="mt-4 text-xs leading-relaxed text-ink-muted dark:text-[#8b9a8e]">{analysis.note}</p>

          <div className="mt-5 flex flex-wrap gap-3">
            <Link to={`/reports/${report.id}`} className="cc-btn-primary">
              View report and timeline
            </Link>
            <button
              className="cc-btn-secondary"
              onClick={() => {
                setResult(null);
                setFiles([]);
                setCoords(null);
                setForm({ title: "", description: "", category: "roads_potholes", severity: "medium", address: "", isPublic: true });
              }}
            >
              Report another issue
            </button>
            <Link to="/dashboard" className="cc-btn-ghost">
              Back to dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        kicker="New submission"
        title="Report a civic issue"
        subtitle={`Reporting as ${user?.fullName}${profile?.cityName ? ` · ${profile.cityName}` : ""}. Your report is stored with a permanent ticket number and a status timeline.`}
      />

      <form onSubmit={submit} className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="space-y-8">
          <div className="border-t border-oat/80 pt-6 dark:border-night-600">
            <h2 className="cc-serif text-[22px]">1. What is the problem?</h2>
            <div className="mt-4 space-y-4">
              <div>
                <label className="cc-label" htmlFor="title">
                  Short title
                </label>
                <input
                  id="title"
                  required
                  minLength={6}
                  maxLength={120}
                  className="cc-input"
                  placeholder="e.g. Deep pothole outside the school gate"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="cc-label" htmlFor="category">
                    Category
                  </label>
                  <select
                    id="category"
                    className="cc-input"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="cc-label" htmlFor="severity">
                    How severe is it?
                  </label>
                  <select
                    id="severity"
                    className="cc-input"
                    value={form.severity}
                    onChange={(e) => setForm({ ...form, severity: e.target.value as Severity })}
                  >
                    {(Object.keys(severityLabel) as Severity[]).map((s) => (
                      <option key={s} value={s}>
                        {severityLabel[s]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <label className="cc-label" htmlFor="description">
                    Description
                  </label>
                  <button type="button" onClick={() => void suggestCategory()} className="cc-btn-ghost !px-2 !py-1 text-xs">
                    <Sparkle size={14} /> Suggest category
                  </button>
                </div>
                <textarea
                  id="description"
                  required
                  minLength={20}
                  maxLength={4000}
                  rows={5}
                  className="cc-input resize-y"
                  placeholder="Describe what is wrong, how long it has been like this, and who it affects. Mention nearby landmarks."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
                <p className="mt-1 text-xs text-ink-muted dark:text-[#8b9a8e]">{form.description.length}/4000 characters</p>
              </div>
              {hint && (
                <p className="text-xs text-ink-muted dark:text-[#8b9a8e]">
                  Keyword suggestion: {categoryLabel(hint.category)} ({Math.round(hint.confidence * 100)}% confidence).
                  Rule-based, not a vision model.
                </p>
              )}
            </div>
          </div>

          <div className="border-t border-oat/80 pt-6 dark:border-night-600">
            <h2 className="cc-serif text-[22px]">2. Add evidence</h2>
            <p className="mt-1 text-sm text-ink-soft dark:text-[#a8b6ac]">
              Photos, video and voice notes help officers act faster. Maximum 6 files, up to 8 MB per photo, 60 MB per video
              and 15 MB per voice note.
            </p>
            {mediaStorage === false && (
              <div className="mt-4">
                <AlertBox tone="warning">{mediaNotice}</AlertBox>
              </div>
            )}
            {uploadsOpen && (
            <>
            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              <input
                ref={photoInput}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => addFiles(e.target.files, "photo")}
              />
              <input
                ref={videoInput}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => addFiles(e.target.files, "video")}
              />
              <input
                ref={voiceInput}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => addFiles(e.target.files, "voice")}
              />
              <button type="button" className="cc-btn-secondary" onClick={() => photoInput.current?.click()}>
                <Camera size={16} /> Photo
              </button>
              <button type="button" className="cc-btn-secondary" onClick={() => videoInput.current?.click()}>
                <Video size={16} /> Video
              </button>
              <button type="button" className="cc-btn-secondary" onClick={() => voiceInput.current?.click()}>
                <Upload size={16} /> Voice file
              </button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={recording ? stopRecording : () => void startRecording()}
                className={recording ? "cc-btn bg-[#a3483a] text-white" : "cc-btn-secondary"}
              >
                <Mic size={16} /> {recording ? `Stop recording (${recordSeconds}s)` : "Record a voice note"}
              </button>
              <span className="text-xs text-ink-muted dark:text-[#8b9a8e]">
                Voice notes are stored as audio. Transcription is not configured, so officers play them directly.
              </span>
            </div>

            {files.length > 0 && (
              <ul className="mt-4 space-y-2">
                {files.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 rounded-xl border border-oat bg-cream/60 p-2.5 dark:border-night-600 dark:bg-night-800"
                  >
                    {item.preview ? (
                      <img src={item.preview} alt="" className="h-12 w-12 rounded-lg object-cover" />
                    ) : (
                      <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-forest-50 text-forest-600 dark:bg-night-700 dark:text-sage">
                        {item.kind === "video" ? <Video size={18} /> : <Mic size={18} />}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{item.label}</p>
                      <p className="text-xs capitalize text-ink-muted">{item.kind}</p>
                    </div>
                    <button type="button" onClick={() => removeFile(item.id)} className="rounded-lg p-2 text-ink-muted hover:text-[#a3483a]" aria-label="Remove file">
                      <Trash size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-ink-muted dark:text-[#8b9a8e]">
              Uploads are validated by file type and size on the server. Media on private reports is only served to you and
              municipal authorities.
            </p>
            </>
            )}
          </div>

          <div className="border-t border-oat/80 pt-6 dark:border-night-600">
            <h2 className="cc-serif text-[22px]">3. Visibility</h2>
            <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-oat p-3 dark:border-night-600">
              <input
                type="checkbox"
                checked={form.isPublic}
                onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
                className="mt-1 h-4 w-4 accent-forest-500"
              />
              <span className="text-sm">
                <span className="font-semibold">Make this report public</span>
                <span className="mt-0.5 block text-ink-soft dark:text-[#a8b6ac]">
                  Public reports appear on the city map and community feed so others can support them. Private reports are
                  visible only to you and the authorities handling them.
                </span>
              </span>
            </label>
          </div>
        </div>

        <div className="space-y-8">
          <div className="border-t border-oat/80 pt-6 dark:border-night-600">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="cc-serif text-[22px]">4. Where is it?</h2>
              <button type="button" onClick={useGps} className="cc-btn-ghost !px-2 !py-1 text-xs">
                <MapPin size={15} /> Use my location
              </button>
            </div>
            <div className="mt-3">
              <CityMap
                reports={[]}
                center={coords ?? [18.5204, 73.8567]}
                zoom={coords ? 16 : 12}
                height="300px"
                pickMode
                picked={coords}
                onPick={(lat, lng) => {
                  setCoords([lat, lng]);
                  setSource("map");
                  setAccuracy(undefined);
                }}
              />
            </div>
            <p className="mt-2 text-xs text-ink-muted dark:text-[#8b9a8e]">
              {coords
                ? `Pinned at ${coords[0].toFixed(5)}, ${coords[1].toFixed(5)}${accuracy ? ` (±${Math.round(accuracy)} m)` : ""} · source ${source}`
                : "Tap the map to drop a pin, or use your GPS position."}
            </p>
            <div className="mt-3">
              <label className="cc-label" htmlFor="address">
                Landmark or address <span className="normal-case text-ink-muted">(optional)</span>
              </label>
              <input
                id="address"
                className="cc-input"
                placeholder="e.g. Near Kothrud bus depot, Paud Road"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
          </div>

          <div className="border-t border-oat/80 pt-6 dark:border-night-600">
            <h2 className="cc-serif text-[22px]">Before you submit</h2>
            <ul className="mt-3 space-y-2 text-sm text-ink-soft dark:text-[#a8b6ac]">
              {[
                "Your report gets a unique ticket number immediately.",
                "An AI-assisted priority score and department suggestion are drafted for review — not applied silently.",
                "Only high-confidence duplicates are auto-merged, and every merge can be reversed.",
                "You can reopen the issue if the fix is incomplete.",
              ].map((line) => (
                <li key={line} className="flex gap-2">
                  <Check size={16} className="mt-0.5 shrink-0 text-forest-500" /> {line}
                </li>
              ))}
            </ul>
            {error && (
              <div className="mt-3">
                <AlertBox tone="error">{error}</AlertBox>
              </div>
            )}
            {notice && (
              <div className="mt-3">
                <AlertBox tone="info">{notice}</AlertBox>
              </div>
            )}
            <button type="submit" disabled={busy} className="cc-btn-primary mt-4 w-full py-3">
              {busy ? "Submitting report…" : "Submit report"}
            </button>
            <p className="mt-2 text-center text-xs text-ink-muted dark:text-[#8b9a8e]">
              {mediaStorage === false
                ? "This report will be saved without photos, video or voice notes."
                : "Media uploads run right after the report is saved."}
            </p>
          </div>
        </div>
      </form>
    </div>
  );
}
