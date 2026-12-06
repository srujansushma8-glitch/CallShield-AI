"use client";

import React, { useEffect, useState } from "react";
import { FileAudio, Info, WarningCircle, Waveform } from "@phosphor-icons/react";
import { apiRequest, ApiError, getApiBaseUrl } from "@/lib/api";
import type { FamilyGroup, VoiceAnalyzeResponse } from "@/types/api";
import { RiskBadge } from "@/components/RiskBadge";
import { SafetyBanner } from "@/components/SafetyBanner";

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = [".wav", ".mp3", ".ogg", ".m4a", ".webm"];

export default function VoiceRiskLabPage() {
  const [file, setFile] = useState<File | null>(null);
  const [transcript, setTranscript] = useState("");
  const [familyId, setFamilyId] = useState("");
  const [families, setFamilies] = useState<FamilyGroup[]>([]);
  const [result, setResult] = useState<VoiceAnalyzeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await apiRequest<FamilyGroup[]>("/api/families");
        if (active) setFamilies(list);
      } catch {
        // Optional family context
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!file) {
      setError("Please select an audio file (.wav, .mp3, .ogg, .m4a, or .webm).");
      return;
    }
    const lowerName = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext))) {
      setError("Unsupported audio format. Allowed extensions: .wav, .mp3, .ogg, .m4a, .webm.");
      return;
    }
    if (file.size === 0) {
      setError("Selected audio file is empty.");
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      setError("Audio file exceeds the 10 MB upload limit.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);
    if (transcript.trim()) {
      formData.append("transcript", transcript.trim());
    }
    if (familyId) {
      formData.append("family_id", familyId);
    }

    setUploading(true);
    try {
      const res = await apiRequest<VoiceAnalyzeResponse>("/api/voice/analyze", {
        method: "POST",
        body: formData,
      });
      setResult(res);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.detail
          : "Audio upload analysis failed. Please verify the file format and size."
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="heading-4 text-[var(--text-primary)]">Voice Risk Lab (Experimental)</h1>
        <p className="body-6 mt-1 text-[var(--text-secondary)]">
          Inspect audio metadata, play back uploaded recordings, and run deterministic linguistic
          scam analysis on transcripts.
        </p>
      </div>

      <SafetyBanner
        title="Experimental audio module with no deepfake proof claims"
        message="Audio metadata, waveforms, or transcripts can never prove that a voice is genuine. If no external speech to text or forensics provider is configured, enter the spoken transcript below for deterministic scam analysis."
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <section
          className="cs-card space-y-6 rounded-2xl p-6 lg:col-span-5"
          aria-label="Upload Audio Recording"
        >
          <h2 className="title-2 flex items-center gap-2 text-[var(--text-primary)]">
            <FileAudio
              size={22}
              weight="bold"
              className="text-[var(--accent-link)]"
              aria-hidden="true"
            />
            <span>Upload Recording</span>
          </h2>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] p-4 text-[var(--alert-error-text)]"
            >
              <WarningCircle
                size={20}
                weight="bold"
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <span className="body-6">{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="voice-file" className="body-4 block text-[var(--text-primary)]">
                Audio File (WAV, MP3, OGG, M4A, WebM, max 10 MB)
              </label>
              <input
                id="voice-file"
                type="file"
                accept=".wav,.mp3,.ogg,.m4a,.webm,audio/*"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="cs-input cs-file-input body-5 block w-full rounded-xl p-3 text-[var(--text-secondary)]"
              />
            </div>

            {families.length > 0 && (
              <div className="space-y-2">
                <label htmlFor="voice-family" className="body-4 block text-[var(--text-primary)]">
                  Family Group (Optional)
                </label>
                <select
                  id="voice-family"
                  value={familyId}
                  onChange={(e) => setFamilyId(e.target.value)}
                  className="cs-input body-5 min-h-[44px] w-full rounded-xl px-3 py-2"
                >
                  <option value="">Personal workspace only</option>
                  {families.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2">
              <label htmlFor="voice-transcript" className="body-4 block text-[var(--text-primary)]">
                What Was Said? (Optional Transcript for Linguistic Analysis)
              </label>
              <textarea
                id="voice-transcript"
                rows={5}
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder="Paste or type what the voice message asked (urgent wire transfer, secrecy, passcode)..."
                className="cs-input body-5 w-full rounded-xl p-4"
              />
            </div>

            <button
              type="submit"
              disabled={uploading}
              className="button-md cs-glass-btn-primary flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-3 py-2 disabled:opacity-60"
            >
              <Waveform size={20} weight="bold" aria-hidden="true" />
              <span>{uploading ? "Inspecting audio..." : "Inspect audio & analyze"}</span>
            </button>
          </form>
        </section>

        <section
          className="cs-card space-y-6 rounded-2xl p-6 lg:col-span-7"
          aria-label="Voice Inspection Results"
        >
          {uploading ? (
            <div
              role="status"
              className="space-y-4"
              aria-busy="true"
              aria-label="Inspecting uploaded audio"
            >
              <div className="cs-skeleton h-20 rounded-xl" />
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="cs-skeleton h-32 rounded-xl" />
                <div className="cs-skeleton h-32 rounded-xl" />
              </div>
            </div>
          ) : !result ? (
            <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--surface-border)] bg-[var(--surface-elevated)] p-8 text-center">
              <Info
                size={32}
                weight="bold"
                className="text-[var(--accent-link)]"
                aria-hidden="true"
              />
              <h2 className="title-2 mt-3 text-[var(--text-primary)]">No audio inspected yet</h2>
              <p className="body-6 mt-2 max-w-md text-[var(--text-secondary)]">
                Upload a voicemail or suspicious audio clip to inspect container metadata, play it
                back securely, and run transcript risk checks.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4">
                <h2 className="title-3 text-[var(--text-primary)]">
                  Audio Playback &amp; Metadata
                </h2>
                <p className="font-mono-data caption-5 mt-1 text-[var(--text-muted)]">
                  {result.original_filename} • {result.file_size_bytes.toLocaleString()} bytes
                </p>
                <audio
                  controls
                  crossOrigin="use-credentials"
                  src={`${getApiBaseUrl()}${result.playback_url}`}
                  className="mt-3 w-full"
                >
                  Your browser does not support audio playback.
                </audio>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4">
                  <p className="caption-3 uppercase tracking-wider text-[var(--text-muted)]">
                    Audio Metadata
                  </p>
                  <dl className="caption-5 mt-3 space-y-2 text-[var(--text-secondary)]">
                    {Object.entries(result.audio_metadata).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2">
                        <dt className="text-[var(--text-muted)]">{k.replace(/_/g, " ")}:</dt>
                        <dd className="font-mono-data">{v === null ? "N/A" : String(v)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                <div className="rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4">
                  <p className="caption-3 uppercase tracking-wider text-[var(--text-muted)]">
                    Experimental Synthetic Media Status
                  </p>
                  <p className="body-4 mt-2 text-[var(--accent-amber)]">
                    {result.forensics_status.replace(/_/g, " ")}
                  </p>
                  <p className="caption-2 mt-2 text-[var(--text-secondary)]">
                    {result.forensics_notes}
                  </p>
                </div>
              </div>

              <div className="cs-card-caution rounded-xl p-4">
                <p className="caption-2 text-[var(--accent-amber-soft)]">
                  {result.verification_warning}
                </p>
              </div>

              {result.scam_analysis ? (
                <div className="space-y-3 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="title-3 text-[var(--text-primary)]">
                      Transcript Scam Analysis ({result.scam_analysis.risk_score}/100)
                    </h3>
                    <RiskBadge category={result.scam_analysis.risk_category} />
                  </div>
                  {result.scam_analysis.detected_signals.length === 0 ? (
                    <p className="caption-2 text-[var(--text-secondary)]">
                      No keyword scam signals matched in the provided transcript.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {result.scam_analysis.detected_signals.map((s) => (
                        <li
                          key={s.signal_id}
                          className="caption-2 rounded-lg border border-[var(--surface-border)] bg-[var(--surface-canvas)] p-3"
                        >
                          <span className="body-4 text-[var(--text-primary)]">{s.name}</span> (+
                          {s.assigned_points} pts):{" "}
                          <span className="font-mono-data text-[var(--accent-teal)]">
                            &ldquo;{s.evidence}&rdquo;
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4">
                  <WarningCircle
                    size={18}
                    weight="bold"
                    className="mt-0.5 shrink-0 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
                  <span className="caption-2 text-[var(--text-secondary)]">
                    Speech to text transcription is currently unconfigured (
                    {result.transcription_source}). Add what was said in the transcript field to run
                    deterministic scam signal analysis.
                  </span>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
