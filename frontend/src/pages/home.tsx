import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ContactDetails, Seo } from "@/components/SiteLayout";
import { getProjects } from "@/api";

// PLACEHOLDER COPY: replace with your real wording.
const capabilities = [
  {
    title: "Web applications",
    text: "Fast, accessible websites and dashboards built with modern tools.",
  },
  {
    title: "APIs and backends",
    text: "Clear, validated services that your team can read and maintain.",
  },
  {
    title: "Cloud deployment",
    text: "Reliable hosting, delivery pipelines and monitoring, set up once and documented.",
  },
  {
    title: "Support and maintenance",
    text: "Updates, fixes and improvements after launch.",
  },
];

export default function Home() {
  const projects = useQuery({ queryKey: ["projects"], queryFn: getProjects });

  return (
    <>
      <Seo
        title="Sixfern Software | Web applications and software engineering"
        description="Sixfern Software designs and builds reliable web applications, APIs and cloud systems."
        path="/"
      />

      <section className="mx-auto max-w-5xl px-6 py-24 sm:py-32">
        <h1 className="max-w-3xl text-5xl font-semibold tracking-tight sm:text-7xl">
          Software built simply, built to last.
        </h1>
        <p className="mt-8 max-w-xl text-lg text-slate-950/70">
          Sixfern Software designs and builds web applications and the systems
          behind them, with clear code and honest communication.
        </p>
        <div className="mt-10 flex flex-wrap gap-4">
          <Button
            nativeButton={false}
            render={<Link to="/contact">Start a project</Link>}
          />
          <Button
            nativeButton={false}
            variant="outline"
            render={<Link to="/about">About us</Link>}
          />
        </div>
      </section>

      <section
        className="mx-auto max-w-5xl px-6 py-16"
        aria-labelledby="capabilities"
      >
        <h2 id="capabilities" className="text-3xl font-semibold tracking-tight">
          What we do
        </h2>
        <dl className="mt-10 grid gap-x-12 gap-y-8 sm:grid-cols-2">
          {capabilities.map((c) => (
            <div key={c.title} className="border-t border-slate-950/10 pt-4">
              <dt className="font-semibold">{c.title}</dt>
              <dd className="mt-2 text-slate-950/70">{c.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        className="mx-auto max-w-5xl px-6 py-16"
        aria-labelledby="projects"
      >
        <h2 id="projects" className="text-3xl font-semibold tracking-tight">
          Selected projects
        </h2>
        {projects.isPending && (
          <p className="mt-8 text-slate-950/70">Loading projects…</p>
        )}
        {projects.isError && (
          <p role="alert" className="mt-8">
            Projects are unavailable right now.
          </p>
        )}
        {projects.isSuccess && projects.data.items.length === 0 && (
          <p className="mt-8 text-slate-950/70">
            Projects will appear here soon.
          </p>
        )}
        {projects.isSuccess && projects.data.items.length > 0 && (
          <ul className="mt-8">
            {projects.data.items.map((p) => (
              <li key={p.id} className="border-t border-slate-950/10 py-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-xl font-semibold">{p.title}</h3>
                  <span className="text-sm text-slate-950/70">
                    {p.status} · {p.completionPercentage}%
                  </span>
                </div>
                <p className="mt-2 max-w-2xl text-slate-950/70">
                  {p.shortDescription}
                </p>
                <div
                  role="progressbar"
                  aria-label={`${p.title} completion`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={p.completionPercentage}
                  className="mt-4 h-1 w-full bg-slate-950/10"
                >
                  <div
                    className="h-full bg-slate-950"
                    style={{ width: `${p.completionPercentage}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="bg-slate-950 text-slate-50">
        <div className="mx-auto max-w-5xl px-6 py-20">
          <h2 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
            Have a project in mind?
          </h2>
          <p className="mt-4 max-w-xl text-slate-50/70">
            Tell us what you need and we will reply with a plan.
          </p>
          <Button
            nativeButton={false}
            render={<Link to="/contact">Get in touch</Link>}
          />
        </div>
      </section>

      <section
        className="mx-auto max-w-5xl px-6 py-16"
        aria-labelledby="contact-info"
      >
        <h2 id="contact-info" className="text-3xl font-semibold tracking-tight">
          Contact
        </h2>
        <div className="mt-8">
          <ContactDetails />
        </div>
      </section>
    </>
  );
}
