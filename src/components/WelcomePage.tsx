interface WelcomePageProps {
  onOpenAuth: () => void;
  onOpenGuide: () => void;
}

export function WelcomePage({ onOpenAuth, onOpenGuide }: WelcomePageProps) {
  return (
    <section
      aria-label="Welcome to LogHunt"
      className="mx-auto max-w-4xl space-y-6 py-4"
    >
      <div className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm">
        <div className="border-b-4 border-[#AF3C43] bg-[#26374A] px-6 py-6 text-white">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Employment Insurance (EI) Job Search Effort Record
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Keep an audit-ready record of your job search activities
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-100">
            LogHunt helps Canadian Employment Insurance regular benefits claimants record daily
            applications, interviews, networking, and career activities—and export Service
            Canada-formatted Audit PDFs and CSV spreadsheets.
          </p>
        </div>

        <div className="space-y-6 p-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-sm font-semibold text-[#26374A]">
                Qualifying EI Categories
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                Record all 8 Service Canada qualifying activity types with dates, employer details,
                contact methods, and outcomes.
              </p>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-sm font-semibold text-[#26374A]">
                Encrypted Cloud Account
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                Sign in with a verified email address to encrypt and sync your job search records
                across devices in Canadian cloud infrastructure.
              </p>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-sm font-semibold text-[#26374A]">
                Zero-SIN Privacy Guard
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                LogHunt never collects or stores your Social Insurance Number (SIN) and blocks
                9-digit SIN patterns automatically.
              </p>
            </div>
          </div>

          <div
            role="note"
            className="border-l-4 border-[#26374A] bg-slate-50 px-4 py-3 text-xs text-slate-700"
          >
            <strong className="text-slate-900">Independent Utility Notice:</strong> LogHunt is a
            free, open-source tool and is <strong>not affiliated with Service Canada</strong> or the
            Government of Canada. Sign in or create a verified account to begin logging your
            activities.
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenAuth}
              className="rounded-md bg-[#26374A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1c2a38]"
            >
              Sign In / Create Account
            </button>
            <button
              type="button"
              onClick={onOpenGuide}
              className="rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Read EI Job Search Guide
            </button>
            <a
              href="https://github.com/adilkamalmir/loghunt"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-medium text-[#26374A] underline-offset-2 hover:bg-slate-100 hover:underline"
            >
              View Source Code (GitHub)
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
