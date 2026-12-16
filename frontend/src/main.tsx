import { ViteReactSSG } from "vite-react-ssg";
import { routes } from "./App";
import "./global.css";

// vite-react-ssg renders the routes to static HTML at build time and hydrates them in the browser.
export const createRoot = ViteReactSSG({ routes });
