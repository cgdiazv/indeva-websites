'use client';

import { useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight } from '@/components/icons/ArrowIcons';

function CalendarIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function ClockIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function ChevronLeft({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

function ChevronRight({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

const TIME_SLOTS = ['10:00 AM', '12:00 PM', '2:00 PM', '4:00 PM', '7:00 PM', '9:00 PM'];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function getInitialBookingDate(): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  if (d.getDay() === 6) d.setDate(d.getDate() + 2);
  d.setHours(0, 0, 0, 0);
  return d;
}

export default function BookFreeAuditPage() {
  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState('');

  // Date and Time selection state
  const [selectedDate, setSelectedDate] = useState<Date>(getInitialBookingDate);
  const [viewDate, setViewDate] = useState<Date>(() => {
    const init = getInitialBookingDate();
    return new Date(init.getFullYear(), init.getMonth(), 1);
  });
  const [selectedTime, setSelectedTime] = useState<string>('10:00 AM');

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    website: '',
    goal: '',
    message: '',
    challenge: [] as string[],
  });

  const toggleChallenge = (item: string) => {
    setFormData((prev) => {
      const exists = prev.challenge.includes(item);
      if (exists) {
        return { ...prev, challenge: prev.challenge.filter((c) => c !== item) };
      }
      return { ...prev, challenge: [...prev.challenge, item] };
    });
  };

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmissionError('');

    if (currentStep === 1) {
      if (!formData.name.trim() || !formData.email.trim()) {
        setSubmissionError('Please provide your name and work email.');
        return;
      }
      setCurrentStep(2);
    } else if (currentStep === 2) {
      setCurrentStep(3);
    }
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmissionError('');

    try {
      const formattedDate = selectedDate.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          email: formData.email,
          phone: formData.phone || 'Provided during video booking',
          website: formData.website || 'No website provided',
          goal: formData.goal || 'Platform modernization & growth',
          message: formData.message || '15-min growth audit requested.',
          challenge: formData.challenge,
          date: formattedDate,
          time: selectedTime,
        }),
      });

      const result = await response.json();
      if (response.ok && result.success) {
        window.location.href = '/thank-you';
        return;
      }

      setSubmissionError(
        result.error || 'There was an issue submitting your request. Please try again.'
      );
    } catch {
      setSubmissionError('An unexpected network error occurred. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeYear = viewDate.getFullYear();
  const activeMonth = viewDate.getMonth();
  const monthLabel = viewDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  const daysInMonth = new Date(activeYear, activeMonth + 1, 0).getDate();
  const startDayOfWeek = new Date(activeYear, activeMonth, 1).getDay();

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const isCurrentMonth =
    activeYear === today.getFullYear() && activeMonth === today.getMonth();

  const handlePrevMonth = () => {
    if (isCurrentMonth) return;
    setViewDate(new Date(activeYear, activeMonth - 1, 1));
  };

  const handleNextMonth = () => {
    setViewDate(new Date(activeYear, activeMonth + 1, 1));
  };

  return (
    <div className="bg-white text-slate-900 selection:bg-[#ff8f26] selection:text-white min-h-screen">
      {/* Header matching Figma */}
      <section className="pt-16 pb-12 lg:pt-20 lg:pb-16 border-b border-slate-100">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-4">
          <span className="text-xs sm:text-sm font-mono tracking-wider text-slate-500 uppercase">
            Contact / A conversation, not a pitch
          </span>
          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-slate-950 leading-[1.1]">
            Let&apos;s find your next growth lever.
          </h1>
          <p className="text-lg sm:text-xl text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Tell us where you want to go. We&apos;ll help you understand what&apos;s holding your website or operations back—and what to do next.
          </p>
        </div>
      </section>

      {/* Main Grid: Left Value Summary + Right Qualification Multi-Step Form */}
      <section className="py-16 lg:py-24 bg-slate-50/50 border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">

            {/* Left Value & Expectation Column (matching Figma) */}
            <div className="lg:col-span-5 space-y-8">
              {/* Zero Pressure Shield Box */}
              <div className="bg-[#0B1220] border border-slate-800/80 rounded-2xl p-5 sm:p-6 flex items-start gap-4 shadow-md">
                <div className="w-10 h-10 rounded-xl bg-[#ff8f26] text-white flex items-center justify-center flex-shrink-0 shadow-xs">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">
                    15-Minute Free Growth Audit — Zero Pressure
                  </h3>
                  <p className="text-slate-300 text-xs sm:text-sm mt-1 leading-relaxed">
                    A focused technical discussion about your real bottlenecks, not a forced sales script.
                  </p>
                </div>
              </div>

              {/* What We Cover */}
              <div className="space-y-4">
                <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
                  What we&apos;ll cover
                </h4>
                <div className="space-y-3">
                  <div className="flex items-start gap-3 bg-white p-4 rounded-xl border border-slate-200/80">
                    <span className="text-xs font-mono font-bold text-[#ff8f26]">01</span>
                    <p className="text-sm text-slate-700">
                      A quick review of your website and customer journey
                    </p>
                  </div>
                  <div className="flex items-start gap-3 bg-white p-4 rounded-xl border border-slate-200/80">
                    <span className="text-xs font-mono font-bold text-[#ff8f26]">02</span>
                    <p className="text-sm text-slate-700">
                      One high-impact engineering or automation opportunity
                    </p>
                  </div>
                  <div className="flex items-start gap-3 bg-white p-4 rounded-xl border border-slate-200/80">
                    <span className="text-xs font-mono font-bold text-[#ff8f26]">03</span>
                    <p className="text-sm text-slate-700">
                      A clear, practical next step—with no obligation
                    </p>
                  </div>
                </div>
              </div>

              {/* Fast response & digital office facts */}
              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-200/60">
                <div>
                  <span className="text-[11px] font-mono text-slate-400 uppercase block mb-1">
                    Our digital office
                  </span>
                  <a
                    href="https://indevasa.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm font-bold text-slate-900 hover:text-[#ff8f26] transition-colors"
                  >
                    <span>indevasa.com</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                  <p className="text-xs text-slate-500 mt-1">
                    Consultations by video call. Office details shared when needed.
                  </p>
                </div>

                <div>
                  <span className="text-[11px] font-mono text-slate-400 uppercase block mb-1">
                    You won&apos;t be left waiting
                  </span>
                  <span className="text-sm font-bold text-slate-900 block">
                    Within 1 business day
                  </span>
                  <p className="text-xs text-slate-500 mt-1">
                    Our response-time promise for audit enquiries.
                  </p>
                </div>
              </div>
            </div>

            {/* Right Multi-Step Qualification Form (matching Figma) */}
            <div className="lg:col-span-7">
              <div className="bg-white rounded-3xl p-6 sm:p-10 border border-slate-200/80 shadow-xl">

                {/* Step Progress Header */}
                <div className="border-b border-slate-100 pb-5 mb-8">
                  <div className="flex items-center gap-6 text-xs sm:text-sm font-medium">
                    <span
                      className={`pb-2 transition-colors ${currentStep === 1
                        ? 'text-[#ff8f26] font-bold border-b-2 border-[#ff8f26]'
                        : currentStep > 1
                          ? 'text-slate-900'
                          : 'text-slate-400'
                        }`}
                    >
                      1. Your details
                    </span>
                    <span
                      className={`pb-2 transition-colors ${currentStep === 2
                        ? 'text-[#ff8f26] font-bold border-b-2 border-[#ff8f26]'
                        : currentStep > 2
                          ? 'text-slate-900'
                          : 'text-slate-400'
                        }`}
                    >
                      2. Your goals
                    </span>
                    <span
                      className={`pb-2 transition-colors ${currentStep === 3
                        ? 'text-[#ff8f26] font-bold border-b-2 border-[#ff8f26]'
                        : 'text-slate-400'
                        }`}
                    >
                      3. Book a time
                    </span>
                  </div>
                </div>

                {submissionError && (
                  <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm">
                    {submissionError}
                  </div>
                )}

                {/* STEP 1: Details */}
                {currentStep === 1 && (
                  <form onSubmit={handleNextStep} className="space-y-6">
                    <div>
                      <h3 className="text-2xl font-extrabold tracking-tight text-slate-900">
                        Let&apos;s start with you.
                      </h3>
                      <p className="text-slate-500 text-xs sm:text-sm mt-1">
                        Tell us a little about your business. We&apos;ll use it to make your 15 minutes useful.
                      </p>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          placeholder="Your full name"
                          className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#ff8f26] focus:ring-1 focus:ring-[#ff8f26] text-sm text-slate-900 placeholder-slate-400"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Work email *
                        </label>
                        <input
                          type="email"
                          required
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                          placeholder="you@company.com"
                          className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#ff8f26] focus:ring-1 focus:ring-[#ff8f26] text-sm text-slate-900 placeholder-slate-400"
                        />
                        <span className="text-[11px] text-slate-400 mt-1 block">
                          Only used for your audit and its follow-up.
                        </span>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Website URL
                        </label>
                        <input
                          type="text"
                          value={formData.website}
                          onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                          placeholder="https://yourwebsite.com"
                          className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#ff8f26] focus:ring-1 focus:ring-[#ff8f26] text-sm text-slate-900 placeholder-slate-400"
                        />
                        <span className="text-[11px] text-slate-400 mt-1 block">
                          No website yet? You can leave this blank.
                        </span>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Phone number (optional)
                        </label>
                        <input
                          type="tel"
                          value={formData.phone}
                          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                          placeholder="(555) 000-0000"
                          className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#ff8f26] focus:ring-1 focus:ring-[#ff8f26] text-sm text-slate-900 placeholder-slate-400"
                        />
                      </div>
                    </div>

                    <div className="pt-4">
                      <button
                        type="submit"
                        className="w-full py-4 px-6 rounded-xl text-base font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] shadow-md transition-all active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>Continue to your goals</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <p className="text-[11px] text-slate-400 text-center mt-3">
                        By continuing, you agree to our Privacy policy. No newsletter signup or unsolicited marketing.
                      </p>
                    </div>
                  </form>
                )}

                {/* STEP 2: Goals & Bottlenecks */}
                {currentStep === 2 && (
                  <form onSubmit={handleNextStep} className="space-y-6">
                    <div>
                      <h3 className="text-2xl font-extrabold tracking-tight text-slate-900">
                        What is your primary challenge?
                      </h3>
                      <p className="text-slate-500 text-xs sm:text-sm mt-1">
                        Select all that apply so our engineering team can prepare specific audit benchmarks.
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      {[
                        'Low conversion rates / traffic not generating leads',
                        'Slow page speeds & poor Core Web Vitals',
                        'Outdated legacy monolithic architecture (WordPress / Wix / Shopify limitations)',
                        'Manual processes needing Stripe / CRM / invoice automation',
                        'Building a brand-new custom platform from scratch',
                      ].map((item) => {
                        const isSelected = formData.challenge.includes(item);
                        return (
                          <div
                            key={item}
                            onClick={() => toggleChallenge(item)}
                            className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-center gap-3 text-xs sm:text-sm ${isSelected
                              ? 'border-[#ff8f26] bg-orange-50/60 font-semibold text-slate-900'
                              : 'border-slate-200 hover:border-slate-300 bg-white text-slate-700'
                              }`}
                          >
                            <div
                              className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 border ${isSelected
                                ? 'bg-[#ff8f26] border-[#ff8f26] text-white'
                                : 'border-slate-300 bg-white'
                                }`}
                            >
                              {isSelected && <span className="text-xs">✓</span>}
                            </div>
                            <span>{item}</span>
                          </div>
                        );
                      })}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        What does success look like for your business in the next 12 months?
                      </label>
                      <input
                        type="text"
                        value={formData.goal}
                        onChange={(e) => setFormData({ ...formData, goal: e.target.value })}
                        placeholder="e.g. 2x customer acquisition, eliminate manual admin work..."
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#ff8f26] text-sm text-slate-900 placeholder-slate-400"
                      />
                    </div>

                    <div className="flex items-center gap-3 pt-4">
                      <button
                        type="button"
                        onClick={() => setCurrentStep(1)}
                        aria-label="Go back to previous step"
                        className="w-14 h-14 rounded-xl flex items-center justify-center text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200/80 transition-all active:scale-95 flex-shrink-0 cursor-pointer"
                      >
                        <ArrowLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="submit"
                        className="flex-1 py-4 px-6 rounded-xl text-base font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] shadow-md transition-all active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>Continue to time &amp; notes</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </form>
                )}

                {/* STEP 3: Confirm & Message */}
                {currentStep === 3 && (
                  <form onSubmit={handleFinalSubmit} className="space-y-5">
                    <div>
                      <h3 className="text-2xl font-extrabold tracking-tight text-slate-900">
                        Pick a date, time &amp; preferences.
                      </h3>
                      <p className="text-slate-500 text-xs sm:text-sm mt-1">
                        Select your preferred 15-minute audit window (Monday – Friday) on the calendar below.
                      </p>
                    </div>

                    <div className="space-y-4">
                      {/* Summary recap chip */}
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-slate-900">{formData.name}</span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600">{formData.email}</span>
                          {formData.website && (
                            <>
                              <span className="text-slate-400">·</span>
                              <span className="font-mono text-slate-500">{formData.website}</span>
                            </>
                          )}
                        </div>
                        <span className="text-[11px] text-[#ff8f26] font-semibold bg-orange-50 px-2 py-0.5 rounded-md border border-orange-200/60">
                          {formData.challenge.length} challenges identified
                        </span>
                      </div>

                      {/* Calendar & Time Selection Box */}
                      <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/90 shadow-xs space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
                          
                          {/* Calendar Month & Grid (Left) */}
                          <div className="sm:col-span-7 space-y-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <CalendarIcon className="w-4 h-4 text-[#ff8f26]" />
                                <span className="text-xs sm:text-sm font-bold text-slate-900">
                                  {monthLabel}
                                </span>
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={handlePrevMonth}
                                  disabled={isCurrentMonth}
                                  aria-label="Previous month"
                                  className={`p-1.5 rounded-lg border transition-colors ${
                                    isCurrentMonth
                                      ? 'border-slate-100 text-slate-300 cursor-not-allowed opacity-40'
                                      : 'border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer'
                                  }`}
                                >
                                  <ChevronLeft className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={handleNextMonth}
                                  aria-label="Next month"
                                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer transition-colors"
                                >
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Calendar Days Table */}
                            <div className="grid grid-cols-7 gap-1 text-center">
                              {WEEKDAYS.map((day) => (
                                <div key={day} className="text-[11px] font-semibold text-slate-400 py-0.5">
                                  {day}
                                </div>
                              ))}
                              {Array.from({ length: startDayOfWeek }).map((_, idx) => (
                                <div key={`empty-${idx}`} className="h-8" />
                              ))}
                              {Array.from({ length: daysInMonth }).map((_, idx) => {
                                const day = idx + 1;
                                const dateObj = new Date(activeYear, activeMonth, day);
                                dateObj.setHours(0, 0, 0, 0);
                                const isPast = dateObj < today;
                                const dayOfWeek = dateObj.getDay();
                                const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
                                const isDisabled = isPast || isWeekend;
                                const isSelected =
                                  selectedDate.getFullYear() === activeYear &&
                                  selectedDate.getMonth() === activeMonth &&
                                  selectedDate.getDate() === day;
                                const isToday = dateObj.getTime() === today.getTime();

                                return (
                                  <button
                                    key={`day-${day}`}
                                    type="button"
                                    disabled={isDisabled}
                                    onClick={() => setSelectedDate(dateObj)}
                                    className={`h-8 w-full rounded-lg text-xs font-semibold flex items-center justify-center transition-all ${
                                      isSelected
                                        ? 'bg-[#ff8f26] text-white shadow-xs'
                                        : isDisabled
                                        ? 'text-slate-300 cursor-not-allowed opacity-40'
                                        : 'text-slate-700 hover:bg-orange-50 hover:text-[#ff8f26] cursor-pointer'
                                    } ${isToday && !isSelected && !isWeekend ? 'border border-[#ff8f26]/60 text-[#ff8f26]' : ''}`}
                                  >
                                    {day}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Time Slots (Right) */}
                          <div className="sm:col-span-5 sm:border-l sm:border-slate-100 sm:pl-4 space-y-3">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                              <ClockIcon className="w-4 h-4 text-[#ff8f26]" />
                              <span>Select Time Slot</span>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              {TIME_SLOTS.map((time) => {
                                const isSelected = selectedTime === time;
                                return (
                                  <button
                                    key={time}
                                    type="button"
                                    onClick={() => setSelectedTime(time)}
                                    className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-all text-center cursor-pointer ${
                                      isSelected
                                        ? 'bg-[#ff8f26] border-[#ff8f26] text-white shadow-xs'
                                        : 'bg-white border-slate-200 text-slate-700 hover:border-[#ff8f26] hover:text-[#ff8f26]'
                                    }`}
                                  >
                                    {time}
                                  </button>
                                );
                              })}
                            </div>
                            <span className="text-[11px] text-slate-400 block">
                              Times shown in Central Time (US &amp; Canada).
                            </span>
                          </div>

                        </div>

                        {/* Selected Meeting Bar */}
                        <div className="pt-2.5 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-700">
                          <span className="w-2 h-2 bg-[#ff8f26] flex-shrink-0"></span>
                          <span>
                            Selected slot:{' '}
                            <strong className="text-slate-900">
                              {selectedDate.toLocaleDateString('en-US', {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                              })}
                            </strong>{' '}
                            at <strong className="text-slate-900">{selectedTime}</strong>
                          </span>
                        </div>
                      </div>

                      {/* Shorter Notes box directly below calendar */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Notes or specific questions (optional)
                        </label>
                        <textarea
                          rows={2}
                          value={formData.message}
                          onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                          placeholder="e.g. Current stack, specific bottlenecks, or goals for our 15-min audit..."
                          className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#ff8f26] text-sm text-slate-900 placeholder-slate-400 resize-none"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-3 pt-4">
                      <button
                        type="button"
                        onClick={() => setCurrentStep(2)}
                        disabled={isSubmitting}
                        aria-label="Go back to previous step"
                        className="w-14 h-14 rounded-xl flex items-center justify-center text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200/80 transition-all active:scale-95 flex-shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <ArrowLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="flex-1 py-4 px-6 rounded-xl text-base font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] shadow-md transition-all active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-75 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {isSubmitting ? (
                          <span>Dispatching Audit Request...</span>
                        ) : (
                          <span>Confirm &amp; Request 15-Min Audit</span>
                        )}
                      </button>
                    </div>
                  </form>
                )}

              </div>
            </div>

          </div>
        </div>
      </section>

      {/* FAQs Section: A few things worth knowing (matching Figma) */}
      <section className="py-20 lg:py-28 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-14">
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950">
              A few things worth knowing.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 sm:gap-12 divide-y md:divide-y-0 md:divide-x divide-slate-100">
            <div className="pt-6 md:pt-0 md:pr-8 space-y-3">
              <h3 className="text-lg font-bold text-slate-900">
                Do I need a technical brief?
              </h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                No. Bring a business goal or a recurring frustration. We&apos;ll ask the questions that translate it into a useful technical direction.
              </p>
            </div>

            <div className="pt-6 md:pt-0 md:px-8 space-y-3">
              <h3 className="text-lg font-bold text-slate-900">
                Will I get a proposal?
              </h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                Only if there&apos;s a clear fit and you want one. The audit is a focused conversation, not a commitment to a project.
              </p>
            </div>

            <div className="pt-6 md:pt-0 md:pl-8 space-y-3">
              <h3 className="text-lg font-bold text-slate-900">
                What happens after the call?
              </h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                You&apos;ll have a short summary of the opportunities discussed and a recommended next step. You decide where to take it.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}