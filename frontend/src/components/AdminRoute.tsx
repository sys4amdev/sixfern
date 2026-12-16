import AdminLayout from "@/admin/AdminLayout";
import { ClientOnly, Head } from "vite-react-ssg";

// Admin renders only in the browser. The prerendered HTML is an empty, noindex shell.
export function AdminRoute() {
  return (
    <>
      <Head>
        <title>Admin | sixfern</title>
        <meta name="robots" content="noindex" />
      </Head>
      <ClientOnly>{() => <AdminLayout />}</ClientOnly>
    </>
  );
}
