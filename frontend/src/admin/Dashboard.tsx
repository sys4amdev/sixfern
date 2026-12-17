import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@clerk/clerk-react";
import { getAdminActivity, getAdminDashboard } from "@/api";
import { CButton } from "@/components/Button";

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-sm text-slate-950/70">{label}</dt>
      <dd className="text-3xl font-semibold">{value}</dd>
    </div>
  );
}

const when = (iso: string) => new Date(iso).toLocaleString();

export default function Dashboard() {
  const { getToken } = useAuth();
  const dash = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: () => getAdminDashboard(getToken),
  });
  const activity = useQuery({
    queryKey: ["admin-activity"],
    queryFn: () => getAdminActivity(getToken),
  });

  return (
    <div className="space-y-10">
      <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>

      <section aria-label="Quick actions" className="flex flex-wrap gap-3">
        <CButton render={<Link to="/admin/images">Upload image</Link>} />
        <CButton
          render={<Link to="/admin/images?generate=1">Generate image</Link>}
        />
        <CButton render={<Link to="/admin/projects">Add project</Link>} />
        <CButton
          variant="outline"
          render={<Link to="/admin/settings">Update settings</Link>}
        />
      </section>

      {dash.isPending && <p>Loading statistics…</p>}
      {dash.isError && <p role="alert">Error: {dash.error.message}</p>}
      {dash.isSuccess && (
        <>
          <section className="grid gap-8 sm:grid-cols-2">
            <div>
              <h2 className="mb-4 font-semibold">Images</h2>
              <dl className="grid grid-cols-3 gap-4">
                <Stat label="Total" value={dash.data.images.total} />
                <Stat label="Published" value={dash.data.images.published} />
                <Stat label="Draft" value={dash.data.images.draft} />
              </dl>
            </div>
            <div>
              <h2 className="mb-4 font-semibold">Projects</h2>
              <dl className="grid grid-cols-3 gap-4">
                <Stat label="Total" value={dash.data.projects.total} />
                <Stat label="Completed" value={dash.data.projects.completed} />
                <Stat
                  label="In progress"
                  value={dash.data.projects.inProgress}
                />
              </dl>
            </div>
          </section>

          <section className="grid gap-8 sm:grid-cols-2">
            <div>
              <h2 className="mb-3 font-semibold">Recent images</h2>
              {dash.data.recentImages.length === 0 ? (
                <p className="text-slate-950/70">No images yet.</p>
              ) : (
                <ul className="divide-y divide-slate-950/10">
                  {dash.data.recentImages.map((i) => (
                    <li key={i.id} className="py-2 text-sm">
                      {i.title}{" "}
                      <span className="text-slate-950/70">
                        · {i.status} · {when(i.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h2 className="mb-3 font-semibold">Recent projects</h2>
              {dash.data.recentProjects.length === 0 ? (
                <p className="text-slate-950/70">No projects yet.</p>
              ) : (
                <ul className="divide-y divide-slate-950/10">
                  {dash.data.recentProjects.map((p) => (
                    <li key={p.id} className="py-2 text-sm">
                      {p.title}{" "}
                      <span className="text-slate-950/70">
                        · {p.status} · {p.completionPercentage}%
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </>
      )}

      <section>
        <h2 className="mb-3 font-semibold">Recent activity</h2>
        {activity.isPending && <p>Loading activity…</p>}
        {activity.isError && (
          <p role="alert">Error: {activity.error.message}</p>
        )}
        {activity.isSuccess && activity.data.items.length === 0 && (
          <p className="text-slate-950/70">No activity yet.</p>
        )}
        {activity.isSuccess && activity.data.items.length > 0 && (
          <ul className="divide-y divide-slate-950/10">
            {activity.data.items.map((a) => (
              <li key={a.id} className="py-2 text-sm">
                <code>{a.action}</code>
                {typeof a.metadata?.title === "string" &&
                  ` · ${a.metadata.title}`}
                <span className="text-slate-950/70">
                  {" "}
                  · {when(a.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
