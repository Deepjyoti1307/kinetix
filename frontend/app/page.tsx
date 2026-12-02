'use client';

import Link from 'next/link';
import { ChevronDown, ArrowRight } from 'lucide-react';

export default function LandingPage() {
  const scrollToContent = () => {
    window.scrollTo({ top: window.innerHeight * 0.85, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#0B0F0E] text-[#F3F5F1] selection:bg-[#B8F35A] selection:text-[#0B0F0E] pb-24 overflow-x-hidden">
      {/* Top Editorial Metadata Bar */}
      <header className="w-full px-6 md:px-12 py-6 flex items-center justify-between border-b border-[#2B3530]/60">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] tracking-[0.25em] text-[#A0AAA3] uppercase">
            Issue 01 // Private Enclave
          </span>
          <span className="w-1.5 h-1.5 rounded-full bg-[#B8F35A]" />
        </div>
        <div className="hidden sm:flex items-center gap-6 font-mono text-[11px] tracking-[0.2em] text-[#A0AAA3] uppercase">
          <span>Atwater Energy</span>
          <span>•</span>
          <span>ICMR-NIN Whole Foods</span>
          <span>•</span>
          <span>WebAuthn Biometrics</span>
        </div>
        <Link
          href="/login"
          className="font-mono text-[11px] tracking-[0.2em] text-[#F3F5F1] hover:text-[#B8F35A] transition-colors uppercase"
        >
          Authenticate →
        </Link>
      </header>

      {/* ---------------------------------------------------- */}
      {/* HERO SECTION — Floating Photography & Inline-Image Headline */}
      {/* ---------------------------------------------------- */}
      <section className="relative min-h-[90vh] flex flex-col justify-center items-center px-6 md:px-12 py-16 overflow-hidden">
        {/* Floating Editorial Photo 1 — Top Left */}
        <div className="hidden lg:block absolute top-12 left-16 w-36 aspect-[3/4] rounded-[2px] overflow-hidden border border-[#2B3530]/80 z-10 hover:scale-105 transition-transform duration-500">
          <img
            src="https://images.unsplash.com/photo-1517838277536-f5f99be501cd?q=80&w=600&auto=format&fit=crop"
            alt="Athletic barbell grip"
            className="w-full h-full object-cover grayscale contrast-125"
          />
        </div>

        {/* Floating Editorial Photo 2 — Top Right */}
        <div className="hidden lg:block absolute top-16 right-20 w-44 aspect-[4/5] rounded-[2px] overflow-hidden border border-[#2B3530]/80 z-10 hover:scale-105 transition-transform duration-500">
          <img
            src="https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=80&w=600&auto=format&fit=crop"
            alt="Whole food culinary preparation"
            className="w-full h-full object-cover contrast-115"
          />
        </div>

        {/* Floating Editorial Photo 3 — Bottom Left */}
        <div className="hidden md:block absolute bottom-24 left-24 w-32 aspect-square rounded-[2px] overflow-hidden border border-[#2B3530]/80 z-10 hover:scale-105 transition-transform duration-500">
          <img
            src="https://images.unsplash.com/photo-1534438327276-14e5300c3a48?q=80&w=600&auto=format&fit=crop"
            alt="Athletic training focus"
            className="w-full h-full object-cover grayscale contrast-125"
          />
        </div>

        {/* Floating Editorial Photo 4 — Bottom Right */}
        <div className="hidden md:block absolute bottom-20 right-28 w-40 aspect-[3/2] rounded-[2px] overflow-hidden border border-[#2B3530]/80 z-10 hover:scale-105 transition-transform duration-500">
          <img
            src="https://images.unsplash.com/photo-1517836357463-d25dfeac3438?q=80&w=600&auto=format&fit=crop"
            alt="Biometric sprint mechanics"
            className="w-full h-full object-cover grayscale contrast-110"
          />
        </div>

        {/* Main Center Spread */}
        <div className="max-w-4xl mx-auto text-center z-20 space-y-8">
          <div className="inline-block font-mono text-[12px] uppercase tracking-[0.3em] text-[#A0AAA3] border border-[#2B3530] px-3 py-1 rounded-[2px]">
            Private Fitness Telemetry
          </div>

          {/* Signature Inline Image-in-Headline Composition */}
          <h1 className="font-serif text-4xl sm:text-6xl md:text-7xl font-normal leading-[1.05] tracking-[-0.02em] text-[#F3F5F1]">
            THE RIGOR OF REAL{' '}
            <span className="inline-block align-middle mx-2 my-1 w-16 sm:w-24 md:w-28 h-10 sm:h-14 md:h-16 rounded-[2px] overflow-hidden border border-[#2B3530] relative -top-1">
              <img
                src="https://images.unsplash.com/photo-1517838277536-f5f99be501cd?q=80&w=400&auto=format&fit=crop"
                alt="Chalked hands on barbell"
                className="w-full h-full object-cover contrast-125"
              />
            </span>{' '}
            TELEMETRY
          </h1>

          <p className="max-w-2xl mx-auto font-serif text-lg sm:text-xl text-[#A0AAA3] leading-[1.4] tracking-[-0.01em]">
            A private, single-user fitness and nutrition tracker designed like an art director’s
            editorial pasteboard. True whole-food physics, Atwater mathematics, barbell volume
            ledgers, and hardware Passkey biometrics.
          </p>

          <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-4 font-mono text-[12px] tracking-[0.2em] uppercase">
            <Link
              href="/login"
              className="bg-[#B8F35A] hover:bg-[#9DE339] text-[#0B0F0E] font-bold px-8 py-3.5 rounded-[2px] transition-all flex items-center gap-2 group"
            >
              <span>Unlock Biometric Vault</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </Link>

            <Link
              href="/today"
              className="px-6 py-3.5 border border-[#2B3530] text-[#F3F5F1] hover:border-[#A0AAA3] transition-colors rounded-[2px]"
            >
              Direct Telemetry Preview
            </Link>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------- */}
      {/* SECTION 01 — Full-Bleed Photography & Whole Food Nutrition */}
      {/* ---------------------------------------------------- */}
      <section className="relative w-full min-h-[70vh] border-y border-[#2B3530] flex items-center justify-center overflow-hidden my-16">
        {/* Full-Bleed Photograph Background */}
        <div className="absolute inset-0 z-0">
          <img
            src="https://images.unsplash.com/photo-1517838277536-f5f99be501cd?q=80&w=1600&auto=format&fit=crop"
            alt="Gym gritty editorial"
            className="w-full h-full object-cover grayscale opacity-25 contrast-125"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F0E] via-transparent to-[#0B0F0E]" />
        </div>

        {/* Section Content */}
        <div className="relative z-10 max-w-5xl mx-auto px-6 py-20 text-center space-y-6">
          <div className="font-mono text-[11px] uppercase tracking-[0.3em] text-[#B8F35A]">
            01 / Nutrition Without Fiction
          </div>

          <h2 className="font-serif text-3xl sm:text-5xl md:text-6xl text-[#F3F5F1] leading-[1.08] tracking-[-0.02em]">
            ZERO WHEY PROTEIN.{' '}
            <span className="italic font-light">100% REAL WHOLE FOODS.</span>
          </h2>

          <p className="max-w-2xl mx-auto font-serif text-base sm:text-lg text-[#A0AAA3] leading-[1.5]">
            Built on the National Institute of Nutrition (ICMR-NIN) Indian Food Composition Tables
            and USDA laboratory databases. True accounting for cooking yields (raw vs. cooked rice,
            lentil expansion) and actual mustard oil/ghee absorption in home curries.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto pt-6 text-left">
            <div className="p-4 bg-[#141A18]/90 border border-[#2B3530] rounded-[2px]">
              <div className="font-mono text-[10px] text-[#A0AAA3] uppercase tracking-[0.2em]">Formula</div>
              <div className="font-serif text-xl text-[#F3F5F1] mt-1">Atwater 4-4-9</div>
              <div className="text-[11px] text-[#6C7771] mt-1">Universal FAO/WHO Standard</div>
            </div>

            <div className="p-4 bg-[#141A18]/90 border border-[#2B3530] rounded-[2px]">
              <div className="font-mono text-[10px] text-[#A0AAA3] uppercase tracking-[0.2em]">Expenditure</div>
              <div className="font-serif text-xl text-[#F3F5F1] mt-1">Mifflin-St Jeor</div>
              <div className="text-[11px] text-[#6C7771] mt-1">Clinical BMR Prediction</div>
            </div>

            <div className="p-4 bg-[#141A18]/90 border border-[#2B3530] rounded-[2px]">
              <div className="font-mono text-[10px] text-[#A0AAA3] uppercase tracking-[0.2em]">Sources</div>
              <div className="font-serif text-xl text-[#F3F5F1] mt-1">ICMR + USDA</div>
              <div className="text-[11px] text-[#6C7771] mt-1">Lab-Calibrated Grains & Fish</div>
            </div>

            <div className="p-4 bg-[#141A18]/90 border border-[#2B3530] rounded-[2px]">
              <div className="font-mono text-[10px] text-[#A0AAA3] uppercase tracking-[0.2em]">Ad-Hoc</div>
              <div className="font-serif text-xl text-[#F3F5F1] mt-1">Auto-Estimate</div>
              <div className="text-[11px] text-[#6C7771] mt-1">Natural text portion parsing</div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------- */}
      {/* SECTION 02 — The Kinetic Ledger & Biometric Hardware */}
      {/* ---------------------------------------------------- */}
      <section className="max-w-6xl mx-auto px-6 md:px-12 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <div className="font-mono text-[11px] uppercase tracking-[0.3em] text-[#B8F35A]">
              02 / The Kinetic Ledger
            </div>

            <h2 className="font-serif text-3xl sm:text-4xl md:text-5xl text-[#F3F5F1] leading-[1.1] tracking-[-0.02em]">
              SET-BY-SET TELEMETRY.{' '}
              <span className="text-[#A0AAA3]">ZERO FABRICATION.</span>
            </h2>

            <p className="font-serif text-base text-[#A0AAA3] leading-[1.6]">
              Every set is logged with weight, reps, and RPE. Volume is calculated authoritatively as{' '}
              <code className="text-[#F3F5F1] font-mono text-xs">sum(weight × reps)</code> with no
              synthetic strain scores or mock readiness claims.
            </p>

            <ul className="space-y-3 font-mono text-[11px] tracking-[0.15em] text-[#A0AAA3] uppercase">
              <li className="flex items-center gap-3">
                <span className="w-1.5 h-1.5 rounded-full bg-[#B8F35A]" />
                <span>One-Handed Mobile Logger Between Sets</span>
              </li>
              <li className="flex items-center gap-3">
                <span className="w-1.5 h-1.5 rounded-full bg-[#B8F35A]" />
                <span>Timestamp-Resilient Rest Timers</span>
              </li>
              <li className="flex items-center gap-3">
                <span className="w-1.5 h-1.5 rounded-full bg-[#B8F35A]" />
                <span>Exponentially Weighted Moving Average (EWMA) Weight Trends</span>
              </li>
            </ul>
          </div>

          <div className="relative aspect-[4/5] rounded-[2px] overflow-hidden border border-[#2B3530]">
            <img
              src="https://images.unsplash.com/photo-1534438327276-14e5300c3a48?q=80&w=800&auto=format&fit=crop"
              alt="Athletic training editorial"
              className="w-full h-full object-cover contrast-125"
            />
            <div className="absolute bottom-4 left-4 right-4 p-4 bg-[#141A18]/90 backdrop-blur-md border border-[#2B3530] rounded-[2px] flex items-center justify-between">
              <div>
                <div className="font-mono text-[10px] text-[#A0AAA3] uppercase tracking-[0.2em]">Security Model</div>
                <div className="font-serif text-sm text-[#F3F5F1]">WebAuthn Passkey + Argon2id</div>
              </div>
              <span className="font-mono text-[10px] px-2 py-0.5 rounded-[2px] bg-[#B8F35A]/10 text-[#B8F35A] border border-[#B8F35A]/30">
                ACTIVE
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------- */}
      {/* FIXED EDITORIAL BOTTOM NAVIGATION BAR (Telescope Chrome) */}
      {/* ---------------------------------------------------- */}
      <footer className="fixed bottom-0 left-0 right-0 z-50 bg-[#141A18] border-t-2 border-[#2B3530] h-14 px-4 md:px-8 flex items-center justify-between safe-area-bottom">
        {/* Left: Beta/Status */}
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#B8F35A] animate-pulse" />
          <span className="font-mono text-[11px] tracking-[0.25em] text-[#A0AAA3] uppercase">
            TELEMETRY V0.1
          </span>
        </div>

        {/* Center: Brand Wordmark + Actions */}
        <div className="flex items-center gap-4 sm:gap-6">
          <span className="hidden sm:inline font-serif text-base text-[#F3F5F1] tracking-tight">
            Kinetix
          </span>

          <Link
            href="/login"
            className="font-mono text-[11px] tracking-[0.25em] text-[#A0AAA3] hover:text-[#F3F5F1] transition-colors uppercase"
          >
            LOGIN
          </Link>

          {/* Primary Action Button — Sole Lime Accent */}
          <Link
            href="/login"
            className="bg-[#B8F35A] hover:bg-[#9DE339] text-[#0B0F0E] font-mono text-[11px] font-bold tracking-[0.25em] uppercase px-3.5 py-1.5 rounded-[2px] transition-colors"
          >
            ENTER APP
          </Link>
        </div>

        {/* Right: Scroll Indicator */}
        <button
          onClick={scrollToContent}
          className="flex items-center gap-1.5 font-mono text-[11px] tracking-[0.25em] text-[#A0AAA3] hover:text-[#F3F5F1] transition-colors uppercase"
        >
          <span className="hidden sm:inline">SCROLL</span>
          <ChevronDown className="w-3.5 h-3.5 text-[#F3F5F1]" />
        </button>
      </footer>
    </div>
  );
}
