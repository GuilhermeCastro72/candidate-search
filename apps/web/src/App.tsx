import { Navigate, Route, Routes } from "react-router";
import { Landing } from "./pages/Landing";
import { Login } from "./pages/Login";
import { Roles } from "./pages/Roles";
import { Signup } from "./pages/Signup";
import { AppShell } from "./shell/AppShell";
import { RequireUser } from "./shell/RequireUser";

export const App = () => (
  <Routes>
    <Route path="/" element={<Landing />} />
    <Route path="/login" element={<Login />} />
    <Route path="/signup" element={<Signup />} />
    <Route element={<RequireUser />}>
      <Route element={<AppShell />}>
        <Route path="/roles" element={<Roles />} />
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);
