import { Head } from "vite-react-ssg";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { getPublicSettings } from "@/api";

export const SITE_URL = "http://localhost:5173";

// Per-page title, description, canonical URL and Open Graph tags.
export function Seo({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}) {
  const url = `${SITE_URL}${path}`;
  return (
    <Head>
      <title>{title}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={url} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="Sixfern Software" />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta name="twitter:card" content="summary" />
    </Head>
  );
}

// Contact details from the database, used on Home and Contact. Empty fields are hidden.
export function ContactDetails() {
  const { data, isPending, isError } = useQuery({
    queryKey: ["settings"],
    queryFn: getPublicSettings,
  });

  if (isPending)
    return <p className="text-slate-950/70">Loading contact details…</p>;
  if (isError)
    return <p role="alert">Contact details are unavailable right now.</p>;

  const rows: [string, string | null][] = [
    ["Email", data.email],
    ["Phone", data.phone],
    ["Location", data.location],
    ["Address", data.address],
  ];
  return (
    <dl className="space-y-4">
      {rows
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-slate-950/70">{label}</dt>
            <dd>
              {label === "Email" ? (
                <a
                  href={`mailto:${value}`}
                  className="underline underline-offset-4"
                >
                  {value}
                </a>
              ) : (
                value
              )}
            </dd>
          </div>
        ))}
      {Object.entries(data.socialLinks)
        .filter(([, url]) => url.startsWith("https://")) // never render javascript: links
        .map(([name, url]) => (
          <div key={name}>
            <dt className="text-sm capitalize text-slate-950/70">{name}</dt>
            <dd>
              <a
                href={url}
                rel="noopener noreferrer"
                className="underline underline-offset-4"
              >
                {url}
              </a>
            </dd>
          </div>
        ))}
    </dl>
  );
}

const navItems = [
  { to: "/", label: "Home" },
  { to: "/about", label: "About" },
  { to: "/images", label: "Images" },
  { to: "/contact", label: "Contact" },
];

export default function SiteLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-950">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:bg-slate-950 focus:px-3 focus:py-2 focus:text-slate-50"
      >
        Skip to content
      </a>
      <header className="border-b border-slate-950/10">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <Link to="/" className="text-xl font-semibold tracking-tight">
            sixfern
          </Link>
          <nav aria-label="Main">
            <ul className="flex gap-6 text-sm">
              {navItems.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end
                    className={({ isActive }) =>
                      isActive
                        ? "underline underline-offset-8"
                        : "text-slate-950/70 hover:text-slate-950"
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-slate-950/10">
        <div className="mx-auto max-w-5xl px-6 py-8 text-sm text-slate-950/70">
          © Sixfern Software
        </div>
      </footer>
    </div>
  );
}
