import React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "@phosphor-icons/react/dist/ssr";

export default function PrivacyPage() {
  return (
    <main id="main-content" className="min-h-screen bg-[#000000] px-4 py-12 text-[#FFFFFF] sm:px-6">
      <div className="mx-auto max-w-3xl space-y-8">
        <Link
          href="/"
          className="button-sm cs-btn-secondary inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3 py-2"
        >
          <ArrowLeft size={16} weight="bold" aria-hidden="true" />
          <span>Back to home</span>
        </Link>

        <article className="cs-card space-y-6 rounded-2xl p-8">
          <div className="flex items-center gap-3">
            <ShieldCheck size={28} weight="fill" className="text-[#3B82F6]" aria-hidden="true" />
            <h1 className="heading-4 text-[#FFFFFF]">Privacy policy</h1>
          </div>

          <section className="space-y-2">
            <h2 className="title-2 text-[#FFFFFF]">Data we store</h2>
            <p className="body-6 text-[#D4D4D8]">
              CALLSHIELD AI stores your account email, name, Argon2id password hash, family groups,
              trusted callback contacts, saved scan records, incident reports, and training drill
              progress strictly to operate your workspace.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="title-2 text-[#FFFFFF]">How safe phrases are protected</h2>
            <p className="body-6 text-[#D4D4D8]">
              Family safe phrases and challenge question answers are never saved in plain text. Only
              salted server side HMAC digests are stored, and plain text secrets are never written
              to logs or returned over API responses.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="title-2 text-[#FFFFFF]">Access isolation</h2>
            <p className="body-6 text-[#D4D4D8]">
              Family records are isolated per group. Only active authenticated members of a family
              group can inspect that family group and its trusted callback directory.
            </p>
          </section>
        </article>
      </div>
    </main>
  );
}
