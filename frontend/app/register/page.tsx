"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ShieldCheck, WarningCircle } from "@phosphor-icons/react";
import { useAuth } from "@/hooks/useAuth";
import { useLocale } from "@/components/LocaleProvider";
import { ApiError } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const { t } = useLocale();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError(t("errFullName"));
      return;
    }
    if (!email.trim().includes("@")) {
      setError(t("errValidEmail"));
      return;
    }
    if (password.length < 10) {
      setError(t("errPasswordMin"));
      return;
    }

    setSubmitting(true);
    try {
      await register(email.trim(), fullName.trim(), password);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : t("errCreateFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center bg-[#000000] px-4 py-12"
    >
      <div className="w-full max-w-md space-y-6">
        <Link
          href="/"
          className="button-sm cs-btn-secondary inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3 py-2"
        >
          <ArrowLeft size={16} weight="bold" aria-hidden="true" />
          <span>{t("backToHome")}</span>
        </Link>

        <div className="cs-card space-y-6 rounded-2xl p-8">
          <div className="space-y-2 text-center">
            <Link href="/" className="inline-flex items-center gap-2">
              <ShieldCheck size={28} weight="fill" className="text-[#3B82F6]" aria-hidden="true" />
              <span className="title-1 text-[#FFFFFF]">{t("brandName")}</span>
            </Link>
            <h1 className="heading-4 text-[#FFFFFF]">{t("registerTitle")}</h1>
            <p className="body-6 text-[#D4D4D8]">{t("registerSubtitle")}</p>
          </div>

          {error && (
            <div
              id="register-error"
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-[#E11D48] bg-[#1F1F1F] p-4 text-[#FDA4AF]"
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

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <label htmlFor="reg-name" className="body-4 block text-[#FFFFFF]">
                {t("fullName")}
              </label>
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                required
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "register-error" : undefined}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="cs-input body-3 min-h-[48px] w-full rounded-xl px-4 py-3 placeholder-[#A1A1AA]"
                placeholder={t("fullNamePlaceholder")}
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="reg-email" className="body-4 block text-[#FFFFFF]">
                {t("emailAddress")}
              </label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                required
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "register-error" : undefined}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="cs-input body-3 min-h-[48px] w-full rounded-xl px-4 py-3 placeholder-[#A1A1AA]"
                placeholder={t("registerEmailPlaceholder")}
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="reg-password" className="body-4 block text-[#FFFFFF]">
                {t("passwordMinLabel")}
              </label>
              <input
                id="reg-password"
                type="password"
                autoComplete="new-password"
                required
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "register-error" : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="cs-input body-3 min-h-[48px] w-full rounded-xl px-4 py-3 placeholder-[#A1A1AA]"
                placeholder={t("registerPasswordPlaceholder")}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="button-md cs-btn-primary min-h-[48px] w-full rounded-xl px-3 py-2 disabled:opacity-60"
            >
              {submitting ? t("creatingAccount") : t("createAccount")}
            </button>
          </form>

          <p className="body-6 text-center text-[#D4D4D8]">
            {t("alreadyRegistered")}{" "}
            <Link
              href="/login"
              className="body-4 text-[#3B82F6] hover:text-[#60A5FA] hover:underline"
            >
              {t("signInLink")}
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
