// Render shared pages in a build-only process with no operator credentials.
import { page } from "../pages.mjs";
const routes = [
  "/live",
  "/studio",
  "/pilot",
  "/privacy",
  "/terms",
  "/contact",
  "/organizer",
  "/checker",
  "/about",
  "/",
];
process.stdout.write(
  JSON.stringify(
    Object.fromEntries(routes.map((route) => [route, page(route)])),
  ),
);
