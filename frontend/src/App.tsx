import type { RouteObject } from "react-router-dom";
import Home from "@/pages/Home";
import AdminLayout from "./admin/AdminLayout";
import Dashboard from "./admin/Dashboard";

export const routes: RouteObject[] = [
  { path: "/", element: <Home /> },
  {
    path: "/admin",
    element: <AdminLayout />,
    children: [{ index: true, element: <Dashboard /> }],
  },
];
