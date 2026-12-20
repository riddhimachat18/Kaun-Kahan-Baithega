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
import { ScreenStub } from "@/screens/ScreenStub";
import { NotFound } from "@/screens/NotFound";
import { StepOnePreview } from "@/screens/StepOnePreview";
import "./screenAppliers";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppShell />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: "new", element: <Dashboard newOpen /> },
      { path: "login", element: <ScreenStub id="S1" title="Swagat hai" titleHi="स्वागत है" step="Cognito sign-in, after mocks" /> },
      { path: "settings", element: <ScreenStub id="S20" title="Settings" titleHi="सेटिंग्स" step="step 9" /> },
      {
        path: "shaadi/:wid",
        element: <WeddingLayout />,
        children: [
          { index: true, element: <WeddingHome /> },
          { path: "guests", element: <Guests /> },
          { path: "guests/import", element: <GuestImport /> },
          { path: "families", element: <Families /> },
          { path: "gossip", element: <ScreenStub id="S10" title="Gup-Shup" titleHi="गपशप" step="step 5" /> },
          { path: "rules", element: <ScreenStub id="S11" title="Niyam" titleHi="नियम" step="step 5" /> },
          { path: "clashes", element: <ScreenStub id="S16" title="Pange" titleHi="पंगे" step="step 8" /> },
          { path: "clashes/:clid", element: <ScreenStub id="S17" title="Panga Suljhao" titleHi="पंगा सुलझाओ" step="step 8" /> },
          { path: ":event/hall", element: <ScreenStub id="S12" title="Mandap" titleHi="मंडप" step="step 6" eventScoped /> },
          { path: ":event/seating", element: <ScreenStub id="S13" title="Kaun Kahan Baithega?" titleHi="कौन कहाँ बैठेगा?" step="step 7" eventScoped /> },
          { path: ":event/late", element: <ScreenStub id="S14" title="Der se aaye mehmaan" titleHi="देर से आए मेहमान" step="step 7" eventScoped /> },
          { path: ":event/diff/:pid", element: <ScreenStub id="S15" title="Kya badla" titleHi="क्या बदला" step="step 7" eventScoped /> },
          { path: ":event/plans", element: <ScreenStub id="S18" title="Purane plan" titleHi="पुराने प्लान" step="step 9" eventScoped /> },
          { path: ":event/export", element: <ScreenStub id="S19" title="Bhejo" titleHi="भेजो" step="step 9" eventScoped /> },
        ],
      },
      { path: "dev/theme", element: <StepOnePreview /> },
      { path: "*", element: <NotFound /> },
    ],
  },
], {
  future: { v7_relativeSplatPath: true, v7_fetcherPersist: true, v7_normalizeFormMethod: true, v7_partialHydration: true, v7_skipActionErrorRevalidation: true },
});
