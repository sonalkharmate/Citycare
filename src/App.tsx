import { Routes, Route, Navigate } from "react-router-dom";
import { DashboardLayout, PublicLayout, RequireAuth } from "./components/Layout";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import { About, Contact, HowItWorks, Privacy } from "./pages/Static";
import MapPage from "./pages/MapPage";
import Community from "./pages/Community";
import ReportDetail from "./pages/ReportDetail";
import Dashboard from "./pages/Dashboard";
import ReportIssue from "./pages/ReportIssue";
import MyReports from "./pages/MyReports";
import TrackIssues from "./pages/TrackIssues";
import Notifications from "./pages/Notifications";
import Profile from "./pages/Profile";
import AuthorityReports from "./pages/AuthorityReports";
import Departments from "./pages/Departments";
import Team from "./pages/Team";
import Cities from "./pages/Cities";
import Audit from "./pages/Audit";
import AiCapabilities from "./pages/AiCapabilities";

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="map" element={<MapPage publicView />} />
        <Route path="community" element={<Community publicView />} />
        <Route path="issues/:id" element={<ReportDetail publicView />} />
        <Route path="how-it-works" element={<HowItWorks />} />
        <Route path="about" element={<About />} />
        <Route path="contact" element={<Contact />} />
        <Route path="privacy" element={<Privacy />} />
      </Route>

      <Route
        element={
          <RequireAuth>
            <DashboardLayout />
          </RequireAuth>
        }
      >
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="dashboard/map" element={<Navigate to="/map" replace />} />
        <Route path="report" element={<ReportIssue />} />
        <Route path="my-reports" element={<MyReports />} />
        <Route path="track" element={<TrackIssues />} />
        <Route path="reports/:id" element={<ReportDetail />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<Profile />} />
        <Route
          path="authority/reports"
          element={
            <RequireAuth roles={["officer", "admin", "super_admin"]}>
              <AuthorityReports />
            </RequireAuth>
          }
        />
        <Route
          path="authority/departments"
          element={
            <RequireAuth roles={["admin", "super_admin"]}>
              <Departments />
            </RequireAuth>
          }
        />
        <Route
          path="authority/team"
          element={
            <RequireAuth roles={["admin", "super_admin"]}>
              <Team />
            </RequireAuth>
          }
        />
        <Route
          path="authority/cities"
          element={
            <RequireAuth roles={["super_admin"]}>
              <Cities />
            </RequireAuth>
          }
        />
        <Route
          path="authority/audit"
          element={
            <RequireAuth roles={["super_admin"]}>
              <Audit />
            </RequireAuth>
          }
        />
        <Route path="authority/ai" element={<AiCapabilities />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
