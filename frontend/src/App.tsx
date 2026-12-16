import { type RouteRecord } from "vite-react-ssg";
import SiteLayout from "./components/SiteLayout";
import Home from "./pages/home";
import About from "./pages/about";
import Contact from "./pages/contact";
import Images from "./pages/images";

import Dashboard from "./admin/Dashboard";
import { Root } from "./components/Root";
import { AdminRoute } from "./components/AdminRoute";
import Projects from "./admin/Projects";
import Settings from "./admin/Settings";
import AdminImages from "./admin/Images";

// All routes live here. Everything is prerendered at build time.
export const routes: RouteRecord[] = [
  {
    path: "/",
    element: <Root />,
    children: [
      {
        element: <SiteLayout />,
        children: [
          { index: true, element: <Home /> },
          { path: "about", element: <About /> },
          { path: "contact", element: <Contact /> },
          { path: "images", element: <Images /> },
        ],
      },
      {
        path: "admin",
        element: <AdminRoute />,
        children: [
          { index: true, element: <Dashboard /> },
          { path: "projects", element: <Projects /> },
          { path: "settings", element: <Settings /> },
          { path: "images", element: <AdminImages /> },
        ],
      },
    ],
  },
];
