/** Routes of design 5.1. Screens not built yet render ScreenStub so every link works. */
import { createBrowserRouter } from "react-router-dom";
import { AppShell } from "./AppShell";
import { EventSheet } from "./EventSheet";
import { Dashboard } from "@/screens/Dashboard";
import { WeddingLayout } from "@/screens/WeddingLayout";
import { WeddingHome } from "@/screens/WeddingHome";
import { Guests } from "@/screens/Guests";
import { GuestImport } from "@/screens/GuestImport";
import { Families } from "@/screens/Families";
import { Gossip } from "@/screens/Gossip";
import { Rules } from "@/screens/Rules";
import { Hall } from "@/screens/Hall";
import { Seating } from "@/screens/Seating";
import { Clashes } from "@/screens/Clashes";
import { ClashResolver } from "@/screens/ClashResolver";
import { PlansHistory } from "@/screens/PlansHistory";
import { Export } from "@/screens/Export";
import { Settings } from "@/screens/Settings";
import { ScreenStub } from "@/screens/ScreenStub";
import { NotFound } from "@/screens/NotFound";
import { StepOnePreview } from "@/screens/StepOnePreview";
import { Landing } from "@/screens/Landing";
import "./screenAppliers";

export const router = createBrowserRouter([
  { path: "/", element: <Landing /> },
  {
    element: <AppShell />,
    children: [
      { path: "shaadiyan", element: <Dashboard /> },
      { path: "new", element: <Dashboard newOpen /> },
      { path: "login", element: <ScreenStub id="S1" title="Swagat hai" titleHi="स्वागत है" step="Cognito sign-in, after mocks" /> },
      { path: "settings", element: <Settings /> },
      {
        path: "shaadi/:wid",
        element: <WeddingLayout />,
        children: [
          { index: true, element: <WeddingHome /> },
          { path: "guests", element: <Guests /> },
          { path: "guests/import", element: <GuestImport /> },
          { path: "families", element: <Families /> },
          { path: "gossip", element: <Gossip /> },
          { path: "rules", element: <Rules /> },
          { path: "clashes", element: <Clashes /> },
          { path: "clashes/:clid", element: <ClashResolver /> },
          { path: ":event/hall", element: <Hall /> },
          { path: ":event/seating", element: <Seating /> },
          { path: ":event/seating/diff/:pid", element: <Seating /> },
          { path: ":event/late", element: <Seating /> },
          { path: ":event/diff/:pid", element: <Seating /> },
          { path: ":event/plans", element: <PlansHistory /> },
          { path: ":event/export", element: <Export /> },
        ],
      },
      { path: "dev/theme", element: <StepOnePreview /> },
      { path: "*", element: <NotFound /> },
    ],
  },
], {
  future: { v7_relativeSplatPath: true, v7_fetcherPersist: true, v7_normalizeFormMethod: true, v7_partialHydration: true, v7_skipActionErrorRevalidation: true },
});
