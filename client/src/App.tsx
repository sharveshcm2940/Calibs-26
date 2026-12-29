import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ApiError } from "./api/client";
import { useMe } from "./api/hooks";
import { Shell } from "./components/layout/Shell";
import { ButtonLink, Empty, ErrorState, SkeletonRows } from "./components/ui/core";
import { Login } from "./pages/Login";

const Overview = lazy(() => import("./pages/Overview"));
const Radar = lazy(() => import("./pages/Radar"));
const Competitors = lazy(() => import("./pages/Competitors"));
const Leakage = lazy(() => import("./pages/Leakage"));
const People = lazy(() => import("./pages/People"));
const Solutions = lazy(() => import("./pages/Solutions"));
const Opportunities = lazy(() => import("./pages/Opportunities"));
const History = lazy(() => import("./pages/History"));
const Settings = lazy(() => import("./pages/Settings"));
const Business = lazy(() => import("./pages/business/Business"));

function Protected({ children }: { children: ReactNode }) {
  const me = useMe();
  const loc = useLocation();
  if (me.isPending) return null;
  if (me.error instanceof ApiError && me.error.status === 401) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  if (!me.data) return <ErrorState error={me.error!} retry={() => void me.refetch()} />;
  return children;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="*" element={<Protected><Shell><Suspense fallback={<SkeletonRows />}><Routes>
        <Route index element={<Overview />} />
        <Route path="radar" element={<Radar />} />
        <Route path="competitors" element={<Competitors />} />
        <Route path="leakage" element={<Leakage />} />
        <Route path="decision-makers" element={<People />} />
        <Route path="solutions" element={<Solutions />} />
        <Route path="opportunities" element={<Opportunities />} />
        <Route path="opportunities/:id/:tab?" element={<Business />} />
        <Route path="history" element={<History />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Empty title="Page not found" action={<ButtonLink to="/">Go to overview</ButtonLink>}>The address may have changed.</Empty>} />
      </Routes></Suspense></Shell></Protected>} />
    </Routes>
  );
}
