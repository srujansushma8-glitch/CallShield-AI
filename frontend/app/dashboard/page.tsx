"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ActivityIcon,
  GraduationCap,
  Key,
  ShieldWarning,
  Warning,
  WarningCircle,
} from "@phosphor-icons/react";
import { apiRequest, ApiError } from "@/lib/api";
import type { AnalyticsOverview } from "@/types/api";
import { RiskBadge } from "@/components/RiskBadge";
import { SafetyBanner } from "@/components/SafetyBanner";
import { useLocale } from "@/components/LocaleProvider";

export default function IntelligenceDashboardPage() {
  const { t } = useLocale();
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await apiRequest<AnalyticsOverview>("/api/analytics/overview");
        if (mounted) setData(res);
      } catch (err) {
        if (mounted) {
          setError(err instanceof ApiError ? err.detail : t("loadMetricsFailed"));
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [t]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="heading-4 text-[var(--text-primary)]">{t("dashboardTitle")}</h1>
          <p className="body-6 mt-1 text-[var(--text-secondary)]">{t("dashboardSubtitle")}</p>
        </div>
        <Link
          href="/dashboard/analyzer"
          className="button-sm cs-glass-btn-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2"
        >
          <ShieldWarning size={18} weight="bold" aria-hidden="true" />
          <span>{t("newScamAnalysis")}</span>
        </Link>
      </div>

      <SafetyBanner />

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] p-4 text-[var(--alert-error-text)]"
        >
          <WarningCircle size={20} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="body-6">{error}</span>
        </div>
      )}

      {loading ? (
        <div role="status" className="space-y-6" aria-busy="true" aria-label={t("loadingMetrics")}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="cs-skeleton h-28 rounded-2xl" />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="cs-skeleton h-72 rounded-2xl" />
            <div className="cs-skeleton h-72 rounded-2xl" />
          </div>
          <div className="cs-skeleton h-48 rounded-2xl" />
        </div>
      ) : data ? (
        <>
          {/* KPI Grid */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <div className="cs-card rounded-2xl p-6">
              <div className="flex items-center justify-between text-[var(--text-muted)]">
                <span className="caption-3 uppercase tracking-wider">{t("kpiScamAnalyses")}</span>
                <ShieldWarning
                  size={18}
                  weight="bold"
                  className="text-[var(--accent-link)]"
                  aria-hidden="true"
                />
              </div>
              <p className="font-mono-data heading-4 mt-2 text-[var(--text-primary)]">
                {data.total_scans}
              </p>
            </div>

            <div className="cs-card rounded-2xl p-6">
              <div className="flex items-center justify-between text-[var(--text-muted)]">
                <span className="caption-3 uppercase tracking-wider">{t("kpiHighRiskAlerts")}</span>
                <Warning
                  size={18}
                  weight="bold"
                  className="text-[var(--accent-amber)]"
                  aria-hidden="true"
                />
              </div>
              <p className="font-mono-data heading-4 mt-2 text-[var(--text-primary)]">
                {data.high_risk_scans}
              </p>
            </div>

            <div className="cs-card rounded-2xl p-6">
              <div className="flex items-center justify-between text-[var(--text-muted)]">
                <span className="caption-3 uppercase tracking-wider">
                  {t("kpiReportedIncidents")}
                </span>
                <ActivityIcon
                  size={18}
                  weight="bold"
                  className="text-[var(--accent-rose)]"
                  aria-hidden="true"
                />
              </div>
              <p className="font-mono-data heading-4 mt-2 text-[var(--text-primary)]">
                {data.reported_incidents}
              </p>
            </div>

            <div className="cs-card rounded-2xl p-6">
              <div className="flex items-center justify-between text-[var(--text-muted)]">
                <span className="caption-3 uppercase tracking-wider">{t("kpiVerifications")}</span>
                <Key
                  size={18}
                  weight="bold"
                  className="text-[var(--accent-teal)]"
                  aria-hidden="true"
                />
              </div>
              <p className="font-mono-data heading-4 mt-2 text-[var(--text-primary)]">
                {data.verification_attempts}
              </p>
              <p className="caption-5 mt-1 text-[var(--text-muted)]">
                {t("phraseMatches", { count: data.successful_verifications })}
              </p>
            </div>

            <div className="cs-card rounded-2xl p-6">
              <div className="flex items-center justify-between text-[var(--text-muted)]">
                <span className="caption-3 uppercase tracking-wider">
                  {t("kpiDrillCompletion")}
                </span>
                <GraduationCap
                  size={18}
                  weight="bold"
                  className="text-[var(--accent-link)]"
                  aria-hidden="true"
                />
              </div>
              <p className="font-mono-data heading-4 mt-2 text-[var(--text-primary)]">
                {data.family_training_completion_percent}%
              </p>
            </div>
          </div>

          {/* Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section
              className="cs-card min-w-0 overflow-hidden rounded-2xl p-6"
              aria-label={t("riskDistributionAria")}
            >
              <h2 className="title-2 mb-4 text-[var(--text-primary)]">
                {t("riskCategoryDistribution")}
              </h2>
              {data.total_scans === 0 ? (
                <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--surface-border)] bg-[var(--surface-elevated)] p-6 text-center">
                  <p className="title-3 text-[var(--text-primary)]">
                    {t("riskCategoryEmptyTitle")}
                  </p>
                  <p className="body-6 mt-2 max-w-xs text-[var(--text-secondary)]">
                    {t("riskCategoryEmptyBody")}
                  </p>
                  <Link
                    href="/dashboard/analyzer"
                    className="button-sm cs-glass-btn-primary mt-4 inline-flex min-h-[44px] items-center rounded-xl px-4 py-2"
                  >
                    {t("runFirstScan")}
                  </Link>
                </div>
              ) : (
                <>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.risk_distribution}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-border)" />
                        <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={11} />
                        <YAxis
                          allowDecimals={false}
                          stroke="var(--text-muted)"
                          fontSize={12}
                          width={32}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "var(--surface-card)",
                            borderColor: "var(--surface-border)",
                            color: "var(--text-primary)",
                          }}
                        />
                        <Bar dataKey="count" fill="#3B82F6" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="sr-only">
                    {data.risk_distribution.map((item) => (
                      <li key={item.category}>
                        {item.label}: {item.count} {t("scanCountUnit")}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <section
              className="cs-card min-w-0 overflow-hidden rounded-2xl p-6"
              aria-label={t("signalFrequencyAria")}
            >
              <h2 className="title-2 mb-4 text-[var(--text-primary)]">
                {t("scamSignalFrequency")}
              </h2>
              {data.signal_frequency.length === 0 ? (
                <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--surface-border)] bg-[var(--surface-elevated)] p-6 text-center">
                  <p className="title-3 text-[var(--text-primary)]">{t("signalEmptyTitle")}</p>
                  <p className="body-6 mt-2 max-w-xs text-[var(--text-secondary)]">
                    {t("signalEmptyBody")}
                  </p>
                </div>
              ) : (
                <>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.signal_frequency}
                        layout="vertical"
                        margin={{ left: 8, right: 12 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-border)" />
                        <XAxis
                          type="number"
                          allowDecimals={false}
                          stroke="var(--text-muted)"
                          fontSize={12}
                        />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={120}
                          stroke="var(--text-secondary)"
                          fontSize={11}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "var(--surface-card)",
                            borderColor: "var(--surface-border)",
                            color: "var(--text-primary)",
                          }}
                        />
                        <Bar dataKey="count" fill="#14B8A6" radius={[0, 6, 6, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="sr-only">
                    {data.signal_frequency.map((sig) => (
                      <li key={sig.signal_id}>
                        {sig.name}: {sig.count} {t("occurrenceUnit")}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>

          {/* Recent Activity */}
          <section className="cs-card rounded-2xl p-6" aria-label={t("recentActivityAria")}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
              <h2 className="title-2 text-[var(--text-primary)]">{t("recentActivity")}</h2>
              <Link
                href="/dashboard/family"
                className="button-sm text-[var(--accent-link)] hover:underline"
              >
                {t("viewIncidents")}
              </Link>
            </div>
            {data.recent_activity.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--surface-border)] bg-[var(--surface-elevated)] p-6 text-center">
                <p className="body-6 text-[var(--text-secondary)]">{t("recentEmpty")}</p>
              </div>
            ) : (
              <ul className="space-y-3">
                {data.recent_activity.map((item) => (
                  <li
                    key={`${item.activity_type}-${item.id}`}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <p className="body-4 text-[var(--text-primary)]">{item.title}</p>
                      <p className="caption-5 text-[var(--text-muted)]">{item.detail}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <RiskBadge category={item.severity_or_status} />
                      <time
                        className="font-mono-data caption-5 text-[var(--text-muted)]"
                        dateTime={item.created_at}
                      >
                        {new Date(item.created_at).toLocaleString()}
                      </time>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
