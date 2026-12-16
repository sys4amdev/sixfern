import { type RouteRecord } from "vite-react-ssg";
import SiteLayout from "./components/SiteLayout";
import Home from "./pages/Home";
import About from "./pages/About";
import Contact from "./pages/Contact";
import Images from "./pages/Images";

import Dashboard from "./admin/Dashboard";
import { Root } from "./components/Root";
import { AdminRoute } from "./components/AdminRoute";
import Projects from "./admin/Projects";
import Settings from "./admin/Settings";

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
        ],
      },
    ],
  },
];
