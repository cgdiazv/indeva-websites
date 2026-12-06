'use client';

import Link from 'next/link';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { ArrowUpRight } from '@/components/icons/ArrowIcons';

export default function Footer() {
  const pathname = usePathname();
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  // Hide footer on admin dashboard and client portal pages
  if (pathname?.startsWith('/dashboard') || pathname?.startsWith('/portal')) {
    return null;
  }

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (email) {
      setSubscribed(true);
      setEmail('');
    }
  };

  return (
    <footer className="bg-[#0B1220] text-white border-t border-slate-800/80 mt-auto selection:bg-[#ff8f26] selection:text-white">
      {/* Newsletter / Engineering notes section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-12 border-b border-slate-800/80">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center justify-between">
          <div className="lg:col-span-7">
            <span className="text-xs font-mono tracking-wider text-slate-400 uppercase">
              Notes from the engineering floor
            </span>
            <h3 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white mt-2">
              A better signal. Less noise.
            </h3>
            <p className="text-slate-400 text-sm sm:text-base mt-2 max-w-xl">
              Ideas on lean systems, thoughtful design and sustainable digital growth.
            </p>
          </div>

          <div className="lg:col-span-5">
            {subscribed ? (
              <div className="p-4 rounded-xl bg-slate-800/80 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2">
                <svg className="w-5 h-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span>Thank you. You are on the dispatch list.</span>
              </div>
            ) : (
              <form onSubmit={handleSubscribe} className="flex flex-col gap-2">
                <div className="relative flex items-center">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Your work email"
                    className="w-full bg-[#121B2C] border border-slate-700/80 rounded-xl px-4 py-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#ff8f26] focus:ring-1 focus:ring-[#ff8f26] pr-12 transition-all"
                  />
                  <button
                    type="submit"
                    aria-label="Subscribe to newsletter"
                    className="absolute right-2 p-2 rounded-lg bg-[#ff8f26] text-white hover:bg-[#e57b18] transition-all hover:scale-105 active:scale-95 flex items-center justify-center"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                    </svg>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Occasional insights. Unsubscribe anytime. Privacy respected.
                </p>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Main links and brand representation */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 lg:gap-8 items-start">
          
          {/* Indeva brand identity */}
          <div className="md:col-span-6 lg:col-span-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full overflow-hidden bg-[#ff8f26] flex items-center justify-center flex-shrink-0">
                <img
                  src="/logo-indeva.png"
                  alt="Indeva Websites"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex flex-col leading-none">
                <span className="text-lg font-bold text-white tracking-tight">indeva</span>
                <span className="text-[9px] font-mono text-slate-400 uppercase">Websites</span>
              </div>
            </div>

            <p className="text-slate-300 text-sm max-w-sm leading-relaxed">
              Precision engineering. Human ambition.
            </p>

            <div className="pt-2">
              <a
                href="https://indevasa.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-[#ff8f26] transition-colors"
              >
                <span>indevasa.com</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="pt-3 text-xs text-slate-500 space-y-1">
              <p>12828 Willow Centre Dr Ste D, Houston, TX 77066</p>
              <p>(209) 286-6546 · web@indevasa.com</p>
            </div>
          </div>

          {/* Navigation Links Columns */}
          <div className="md:col-span-3 lg:col-span-3 space-y-3">
            <h5 className="text-xs font-mono uppercase tracking-wider text-slate-400">
              Explore
            </h5>
            <ul className="space-y-2 text-sm text-slate-300">
              <li>
                <Link href="/about-us" className="hover:text-[#ff8f26] transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/services" className="hover:text-[#ff8f26] transition-colors">
                  Services
                </Link>
              </li>
              <li>
                <Link href="/portfolio" className="hover:text-[#ff8f26] transition-colors">
                  Portfolio
                </Link>
              </li>
              <li>
                <Link href="/blog" className="hover:text-[#ff8f26] transition-colors">
                  Blog
                </Link>
              </li>
              <li>
                <Link href="/book-free-audit" className="hover:text-[#ff8f26] transition-colors">
                  Contact
                </Link>
              </li>
              <li>
                <Link href="/portal" className="hover:text-[#ff8f26] transition-colors">
                  Client Portal
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 lg:col-span-3 space-y-3">
            <h5 className="text-xs font-mono uppercase tracking-wider text-slate-400">
              The details
            </h5>
            <ul className="space-y-2 text-sm text-slate-300">
              <li>
                <Link href="/book-free-audit" className="hover:text-[#ff8f26] transition-colors">
                  Privacy policy
                </Link>
              </li>
              <li>
                <Link href="/book-free-audit" className="hover:text-[#ff8f26] transition-colors">
                  Terms of use
                </Link>
              </li>
              <li>
                <span className="text-slate-500 cursor-pointer hover:text-slate-400">
                  Cookie preferences
                </span>
              </li>
              <li className="pt-4 text-xs text-slate-500">
                © {new Date().getFullYear()} Indeva Websites
              </li>
            </ul>
          </div>
        </div>

        {/* Large Architectural Statement at footer base */}
        <div className="mt-16 pt-12 border-t border-slate-800/60 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2">
            <h2 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-none">
              Less friction. More forward.
            </h2>
            <Link
              href="/book-free-audit"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-mono text-slate-400 hover:text-[#ff8f26] transition-colors pt-2"
            >
              <span>Engineered to keep improving.</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-500 font-mono">
            <span>Managed Hosting &amp; Domains</span>
            <span>·</span>
            <span>Sub-second Vitals</span>
            <span>·</span>
            <span>WCAG Accessible</span>
          </div>
        </div>
      </div>
    </footer>
  );
}