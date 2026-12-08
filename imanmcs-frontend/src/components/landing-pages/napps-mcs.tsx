import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X, ShieldCheck, TrendingUp, Users, ArrowRight } from 'lucide-react';

interface FaqItem {
  q: string;
  a: string;
}

const FAQS: FaqItem[] = [
  {
    q: 'Who is eligible to join NAPPS MCS Gombe State?',
    a: 'All registered members of the National Association of Proprietors of Private Schools (NAPPS), Gombe State Chapter, and approved staff/members can apply through the online registration portal.'
  },
  {
    q: 'How do monthly savings and contributions work?',
    a: 'Members transfer their chosen monthly savings directly to the cooperative’s official bank account, then log in to select the month & year and upload their payment receipt for Treasurer verification.'
  },
  {
    q: 'Can I update a pending monthly contribution if I made a mistake?',
    a: 'Yes. While a monthly submission is still pending or if it was rejected for correction, you can select that same month & year in My Contributions and update the amount or re-upload your receipt.'
  },
  {
    q: 'When will the cooperative officially launch?',
    a: 'By the special grace of God, the NAPPS Gombe State Multi-Purpose Cooperative Society is scheduled for official launch on Tuesday, 1st September, 2026.'
  },
  {
    q: 'What loan and investment benefits are available?',
    a: 'Active members gain access to affordable cooperative loans, school development support, structured investment opportunities, and welfare & capacity-building programs.'
  }
];

export default function NappsMcsLandingPage() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [monthlySaving, setMonthlySaving] = useState(10000);
  const [months, setMonths] = useState(12);
  const [faqQuery, setFaqQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const projectedSavings = monthlySaving * months;
  const estimatedLoanLimit = projectedSavings * 2;

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return FAQS;
    return FAQS.filter((item) => item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q));
  }, [faqQuery]);

  return (
    <div className="min-h-screen bg-white text-[#2b2b2b] antialiased selection:bg-[#0B5E28] selection:text-white">
      {/* Sticky White Header (matching fmcksmcs.html) */}
      <header className="sticky top-0 z-50 bg-white border-b border-[#e3e6e3]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-[72px] flex items-center justify-between gap-4">
          <Link to="/?tenant=napps-mcs" className="flex items-center gap-3 whitespace-nowrap">
            <img
              src="/napps-logo.jpg"
              alt="NAPPS MCS Gombe State Logo"
              className="w-10 h-10 rounded-full object-contain border border-[#e3e6e3] bg-white p-0.5"
            />
            <div>
              <div className="font-bold text-black text-sm sm:text-base leading-tight">
                NAPPS MCS Gombe
              </div>
              <small className="block text-xs text-[#5c5c5c] leading-tight">
                Unity • Self-Reliance • Prosperity
              </small>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-[15px] font-medium text-[#2b2b2b]">
            <a href="#principles" className="py-1 border-b-2 border-transparent hover:border-[#0B5E28] hover:text-[#0B5E28] transition-colors">
              Principles
            </a>
            <a href="#calculator" className="py-1 border-b-2 border-transparent hover:border-[#0B5E28] hover:text-[#0B5E28] transition-colors">
              Calculator
            </a>
            <a href="#faq" className="py-1 border-b-2 border-transparent hover:border-[#0B5E28] hover:text-[#0B5E28] transition-colors">
              FAQ
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            <Link
              to="/login?tenant=napps-mcs"
              className="px-5 py-2.5 rounded-lg border border-[#e3e6e3] bg-white text-black font-semibold text-sm hover:border-[#0B5E28] hover:text-[#0B5E28] transition-colors"
            >
              Member Login
            </Link>
            <Link
              to="/apply-membership?tenant=napps-mcs"
              className="px-5 py-2.5 rounded-lg bg-[#0B5E28] hover:bg-[#08471E] text-white font-semibold text-sm transition-colors"
            >
              Apply for Membership
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden w-10 h-10 rounded-lg border border-[#e3e6e3] flex items-center justify-center text-black"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-[#e3e6e3] bg-white px-6 py-4 flex flex-col gap-2">
            <a href="#principles" onClick={() => setMobileOpen(false)} className="py-2.5 border-b border-[#e3e6e3] font-medium">
              Principles
            </a>
            <a href="#calculator" onClick={() => setMobileOpen(false)} className="py-2.5 border-b border-[#e3e6e3] font-medium">
              Calculator
            </a>
            <a href="#faq" onClick={() => setMobileOpen(false)} className="py-2.5 border-b border-[#e3e6e3] font-medium">
              FAQ
            </a>
            <div className="pt-2 flex flex-col gap-2">
              <Link
                to="/login?tenant=napps-mcs"
                className="w-full text-center py-2.5 rounded-lg border border-[#e3e6e3] font-semibold text-sm"
              >
                Member Login
              </Link>
              <Link
                to="/apply-membership?tenant=napps-mcs"
                className="w-full text-center py-2.5 rounded-lg bg-[#0B5E28] text-white font-semibold text-sm"
              >
                Apply for Membership
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section (Asymmetric 2-col editorial grid) */}
      <section className="py-16 sm:py-24">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#0B5E28] mb-4">
              National Association of Proprietors of Private Schools • Gombe State Chapter
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-[62px] font-extrabold text-black tracking-[-0.035em] leading-[1.05]">
              Save, Invest, and Grow Stronger Together.
            </h1>
            <p className="mt-6 mb-9 max-w-[52ch] text-lg text-[#5c5c5c] leading-relaxed">
              The official Multi-Purpose Cooperative Society for NAPPS Gombe State. A new era of unity, financial growth, affordable loans, and transparent monthly savings.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/apply-membership?tenant=napps-mcs"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#0B5E28] hover:bg-[#08471E] text-white font-semibold text-[15px] transition-colors"
              >
                Apply for Membership
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login?tenant=napps-mcs"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg border border-[#e3e6e3] bg-white text-black hover:border-[#0B5E28] hover:text-[#0B5E28] font-semibold text-[15px] transition-colors"
              >
                Member Login
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-[#0B5E28] text-white rounded-xl p-8 sm:p-9 shadow-sm">
              <div className="flex items-center gap-3.5 mb-2">
                <img
                  src="/napps-logo.jpg"
                  alt="NAPPS MCS"
                  className="w-12 h-12 rounded-full object-contain bg-white p-0.5 border border-white/30"
                />
                <div>
                  <h3 className="text-white font-bold text-lg leading-tight">NAPPS MCS Gombe State</h3>
                  <p className="text-white/75 text-xs">Motto: Nurturing for National Development</p>
                </div>
              </div>

              <ul className="mt-6">
                <li className="py-4 border-t border-white/20">
                  <strong className="block text-[15px] text-white">Official Launch Date</strong>
                  <span className="text-sm text-white/80">Tuesday, 1st September, 2026</span>
                </li>
                <li className="py-4 border-t border-white/20">
                  <strong className="block text-[15px] text-white">Self-Service Monthly Savings</strong>
                  <span className="text-sm text-white/80">Select any month, transfer, and upload your receipt directly in the member portal.</span>
                </li>
                <li className="py-4 border-t border-white/20">
                  <strong className="block text-[15px] text-white">Affordable Loans & Welfare</strong>
                  <span className="text-sm text-white/80">Low-cost credit, investment opportunities, and capacity-building programs.</span>
                </li>
              </ul>

              <div className="mt-2 pt-4 border-t border-white/20 text-xs text-white/75">
                Signed: Abdulwasiu Abdurrahman — Secretary General, NAPPS Gombe State
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Hairline Stats Bar */}
      <section className="border-t border-b border-[#e3e6e3] bg-white">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 grid grid-cols-2 lg:grid-cols-4">
          {[
            { val: 'Sept 1', label: '2026 Launch', sub: 'Gombe State Chapter' },
            { val: 'Monthly', label: 'Receipt Upload', sub: 'Self-service verification' },
            { val: '2x', label: 'Loan Support', sub: 'Based on member savings' },
            { val: '100%', label: 'Member-Owned', sub: 'Transparent governance' }
          ].map((stat, i) => (
            <div
              key={stat.label}
              className={`py-8 sm:py-10 px-4 sm:px-6 ${i > 0 ? 'border-l border-[#e3e6e3]' : 'pl-0'}`}
            >
              <b className="block text-3xl sm:text-4xl font-extrabold text-[#0B5E28] tracking-tight leading-none">
                {stat.val}
              </b>
              <span className="block mt-2 font-semibold text-black text-sm">{stat.label}</span>
              <small className="text-xs text-[#5c5c5c]">{stat.sub}</small>
            </div>
          ))}
        </div>
      </section>

      {/* 3-Column Principles & Benefits */}
      <section id="principles" className="py-20 sm:py-24">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8">
          <div className="max-w-[68ch] mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold text-black tracking-tight">
              Why Join Our Cooperative Society?
            </h2>
            <p className="mt-3.5 text-[#5c5c5c] text-base sm:text-lg">
              United we stand, together we succeed. Built to deliver financial security, affordable credit, and mutual growth for private school proprietors across Gombe State.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 lg:gap-12">
            <div>
              <ShieldCheck className="w-7 h-7 text-[#0B5E28] mb-5 stroke-[1.6]" />
              <h3 className="text-xl font-bold text-black mb-2.5">Financial Security & Savings</h3>
              <p className="text-sm text-[#5c5c5c] mb-4">
                Build disciplined monthly savings with full digital transparency and verifiable receipt records.
              </p>
              <ul className="text-sm">
                <li className="py-2.5 border-t border-[#e3e6e3]">Select month & upload payment receipt</li>
                <li className="py-2.5 border-t border-[#e3e6e3]">Update pending entries before approval</li>
                <li className="py-2.5 border-t border-[#e3e6e3]">Real-time ledger & statement history</li>
              </ul>
            </div>

            <div>
              <TrendingUp className="w-7 h-7 text-[#0B5E28] mb-5 stroke-[1.6]" />
              <h3 className="text-xl font-bold text-black mb-2.5">Affordable Loans & Investments</h3>
              <p className="text-sm text-[#5c5c5c] mb-4">
                Unlock low-cost financing and shared investment returns to strengthen your school operations.
              </p>
              <ul className="text-sm">
                <li className="py-2.5 border-t border-[#e3e6e3]">Access to affordable member loans</li>
                <li className="py-2.5 border-t border-[#e3e6e3]">Structured investment opportunities</li>
                <li className="py-2.5 border-t border-[#e3e6e3]">Annual dividend & profit sharing</li>
              </ul>
            </div>

            <div>
              <Users className="w-7 h-7 text-[#0B5E28] mb-5 stroke-[1.6]" />
              <h3 className="text-xl font-bold text-black mb-2.5">Welfare & Capacity Building</h3>
              <p className="text-sm text-[#5c5c5c] mb-4">
                A supportive community empowering proprietors with welfare schemes and leadership programs.
              </p>
              <ul className="text-sm">
                <li className="py-2.5 border-t border-[#e3e6e3]">Mutual support & member welfare</li>
                <li className="py-2.5 border-t border-[#e3e6e3]">Capacity-building workshops</li>
                <li className="py-2.5 border-t border-[#e3e6e3]">Working together for a better future</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Savings & Loan Estimator (matching fmcksmcs.html .tools panel) */}
      <section id="calculator" className="py-20 sm:py-24 bg-[#f3f7f3]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8">
          <div className="max-w-[68ch] mb-10">
            <h2 className="text-3xl sm:text-4xl font-bold text-black tracking-tight">
              Savings & Loan Estimator
            </h2>
            <p className="mt-3 text-[#5c5c5c] text-base">
              Preview how consistent monthly savings build your cooperative equity and loan eligibility.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-14 items-center bg-white border border-[#e3e6e3] rounded-xl p-6 sm:p-11">
            <div className="space-y-7">
              <div>
                <div className="flex justify-between items-baseline text-sm font-semibold text-black mb-2.5">
                  <span>Monthly Savings Contribution</span>
                  <b className="text-[#0B5E28] text-base">₦{monthlySaving.toLocaleString()}</b>
                </div>
                <input
                  type="range"
                  min={2000}
                  max={100000}
                  step={1000}
                  value={monthlySaving}
                  onChange={(e) => setMonthlySaving(Number(e.target.value))}
                  className="w-full accent-[#0B5E28] cursor-pointer"
                />
                <div className="flex justify-between text-xs text-[#5c5c5c] mt-1">
                  <span>₦2,000</span>
                  <span>₦100,000</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between items-baseline text-sm font-semibold text-black mb-2.5">
                  <span>Duration (Months)</span>
                  <b className="text-[#0B5E28] text-base">{months} months</b>
                </div>
                <input
                  type="range"
                  min={3}
                  max={36}
                  step={1}
                  value={months}
                  onChange={(e) => setMonths(Number(e.target.value))}
                  className="w-full accent-[#0B5E28] cursor-pointer"
                />
                <div className="flex justify-between text-xs text-[#5c5c5c] mt-1">
                  <span>3 months</span>
                  <span>36 months</span>
                </div>
              </div>

              <div className="text-sm text-[#5c5c5c] border-l-[3px] border-[#0B5E28] pl-3.5 py-1">
                Once logged in, you will see the cooperative&apos;s official bank account notice for seamless monthly transfers and receipt uploads.
              </div>
            </div>

            <div className="border border-[#e3e6e3] rounded-lg p-7">
              <div className="flex justify-between py-3 border-b border-[#e3e6e3] text-sm">
                <span className="text-[#5c5c5c]">Monthly Commitment</span>
                <strong className="text-black">₦{monthlySaving.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between py-3 border-b border-[#e3e6e3] text-sm">
                <span className="text-[#5c5c5c]">Savings Period</span>
                <strong className="text-black">{months} Months</strong>
              </div>
              <div className="flex justify-between py-3 border-b border-[#e3e6e3] text-sm">
                <span className="text-[#5c5c5c]">Total Accumulated Savings</span>
                <strong className="text-black">₦{projectedSavings.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between items-baseline pt-5 text-sm font-semibold text-black">
                <span>Estimated Loan Eligibility (2x)</span>
                <strong className="text-2xl text-[#0B5E28]">₦{estimatedLoanLimit.toLocaleString()}</strong>
              </div>
              <p className="text-xs text-[#5c5c5c] mt-2">
                Illustrative estimate. Final loan limits follow cooperative bylaws and approval policies.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Searchable FAQ Accordion */}
      <section id="faq" className="py-20 sm:py-24">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8">
          <div className="max-w-[68ch] mb-8">
            <h2 className="text-3xl sm:text-4xl font-bold text-black tracking-tight">
              Frequently Asked Questions
            </h2>
          </div>

          <input
            type="text"
            value={faqQuery}
            onChange={(e) => setFaqQuery(e.target.value)}
            placeholder="Search questions..."
            className="w-full px-4 py-3.5 border border-[#e3e6e3] rounded-lg mb-6 outline-none focus:border-[#0B5E28]"
          />

          <div>
            {filteredFaqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="border-t border-[#e3e6e3]">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex justify-between items-center gap-4 text-left py-5 font-semibold text-base text-black hover:text-[#0B5E28] transition-colors"
                  >
                    <span>{item.q}</span>
                    <span className="text-[#0B5E28] text-xl leading-none font-normal">
                      {isOpen ? '−' : '+'}
                    </span>
                  </button>
                  {isOpen && (
                    <div className="pb-5 text-sm text-[#5c5c5c] max-w-[68ch] leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom Green CTA Banner */}
      <section className="pb-20 px-4 sm:px-8">
        <div className="max-w-[1440px] mx-auto bg-[#0B5E28] text-white rounded-2xl py-16 px-6 sm:px-10 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-white max-w-[24ch] mx-auto mb-4">
            Ready to Join NAPPS MCS Gombe State?
          </h2>
          <p className="max-w-[52ch] mx-auto mb-8 text-white/80 text-base">
            Register in minutes, log in to access official payment details, and start building shared prosperity together.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              to="/apply-membership?tenant=napps-mcs"
              className="px-6 py-3.5 rounded-lg bg-white text-[#0B5E28] hover:bg-[#f3f7f3] font-semibold text-sm transition-colors"
            >
              Apply for Membership
            </Link>
            <Link
              to="/login?tenant=napps-mcs"
              className="px-6 py-3.5 rounded-lg border border-white/45 text-white hover:border-white font-semibold text-sm transition-colors"
            >
              Member Login
            </Link>
          </div>
        </div>
      </section>

      {/* Black Footer */}
      <footer className="bg-black text-white/70 py-14 text-sm">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            <div>
              <h4 className="text-white font-bold text-base mb-3">
                NAPPS Multi-Purpose Cooperative Society
              </h4>
              <p className="text-white/65 leading-relaxed">
                Gombe State Chapter • Unity, Self-Reliance & Prosperity. Nurturing for National Development.
              </p>
            </div>
            <div>
              <h4 className="text-white font-bold text-sm mb-3">Quick Links</h4>
              <div className="space-y-2">
                <a href="#principles" className="block hover:text-white">Principles & Benefits</a>
                <a href="#calculator" className="block hover:text-white">Savings Calculator</a>
                <a href="#faq" className="block hover:text-white">FAQ</a>
              </div>
            </div>
            <div>
              <h4 className="text-white font-bold text-sm mb-3">Portal Access</h4>
              <div className="space-y-2">
                <Link to="/login?tenant=napps-mcs" className="block hover:text-white">Member Login</Link>
                <Link to="/apply-membership?tenant=napps-mcs" className="block hover:text-white">Register Membership</Link>
              </div>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-white/15 flex flex-wrap justify-between gap-3 text-xs text-white/60">
            <span>© 2026 NAPPS MCS Gombe State. All rights reserved.</span>
            <span>Signed: Abdulwasiu Abdurrahman — Secretary General, NAPPS Gombe State</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
