import { Navigate, Route, Routes } from "react-router";
import { Roles } from "./pages/Roles";
import { AppShell } from "./shell/AppShell";
import { RequireUser } from "./shell/RequireUser";

export const App = () => (
  <Routes>
    <Route path="/" element={<h1>Candidate Search</h1>} />
    <Route element={<RequireUser />}>
      <Route element={<AppShell />}>
        <Route path="/roles" element={<Roles />} />
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);
