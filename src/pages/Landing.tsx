import { Link } from 'react-router-dom'

export default function Landing(){
  return (
    <section className="grid md:grid-cols-2 gap-8 items-center reveal-y">
      <div className="space-y-5">
        <div className="inline-flex items-center gap-2 rounded-full bg-black/[0.04] px-3 py-1 text-xs text-ink/70">
          <span className="inline-block h-2 w-2 rounded-full bg-teal" />
          Built for clarity & trust
        </div>

        <h1 className="text-3xl md:text-5xl font-semibold leading-tight text-ink">
          Hire. Work. <span className="text-ember">Done.</span>
        </h1>

        <p className="text-ink/70">
          FixMate connects employers and skilled workers with a clean, modern interface.
          Post jobs, accept gigs, and track progress with confidence.
        </p>

        <div className="flex flex-wrap gap-3">
          <Link to="/register" className="btn btn-primary btn-lg">Get started</Link>
          <Link to="/login" className="btn btn-sm hover:bg-black/[0.04]">I already have an account</Link>
        </div>

        <div className="flex items-center gap-6 text-xs text-muted pt-2">
          <div>Minimal UI</div><div>Reliable flows</div><div>Role-aware routing</div>
        </div>
      </div>

      <div className="card p-6 reveal-y">
        <h3 className="font-semibold text-ink mb-3">What you can do</h3>
        <ul className="space-y-2 text-ink/80">
          <li>• Employers: post jobs, set fares, manage lifecycle</li>
          <li>• Workers: browse jobs nearby, accept, complete</li>
          <li>• Admins: manage users &amp; privileges</li>
        </ul>
        <div className="mt-4 rounded-xl bg-cloud p-4 text-xs text-ink/70">
          Pro tip: You choose Employer/Employee during sign-up. Admin is granted later.
        </div>
      </div>
    </section>
  )
}