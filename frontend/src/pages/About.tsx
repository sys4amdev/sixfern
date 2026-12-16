import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Seo } from "@/components/SiteLayout";

// PLACEHOLDER COPY: replace each section with your real story.
const sections = [
  {
    title: "Background",
    text: "Sixfern Software is an independent software studio that builds web applications and backend systems for businesses and organisations.",
  },
  {
    title: "Philosophy",
    text: "Keep it simple. Software that a small team can understand and maintain beats software that is clever. We choose proven tools and write code that explains itself.",
  },
  {
    title: "Expertise",
    text: "Web applications, APIs, databases, authentication, cloud deployment and long-term maintenance.",
  },
  {
    title: "Tools",
    text: "TypeScript, React, Node-based and edge runtimes, PostgreSQL, and managed cloud services chosen to fit each project.",
  },
  {
    title: "Working approach",
    text: "We work in short, approved phases. You see real progress at each step and decide what happens next.",
  },
];

export default function About() {
  return (
    <>
      <Seo
        title="About | Sixfern Software"
        description="Learn about Sixfern Software: our background, philosophy, expertise, tools and the way we work."
        path="/about"
      />
      <div className="mx-auto max-w-5xl px-6 py-20">
        <h1 className="text-5xl font-semibold tracking-tight">About</h1>
        <div className="mt-12">
          {sections.map((s) => (
            <section
              key={s.title}
              className="grid gap-4 border-t border-slate-950/10 py-10 md:grid-cols-3"
            >
              <h2 className="text-xl font-semibold">{s.title}</h2>
              <p className="leading-relaxed text-slate-950/70 md:col-span-2">
                {s.text}
              </p>
            </section>
          ))}
        </div>
        <Button
          nativeButton={false}
          render={<Link to="/contact">Talk to us</Link>}
        />
      </div>
    </>
  );
}
