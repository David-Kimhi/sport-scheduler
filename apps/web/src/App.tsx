import { Routes, Route, Navigate } from 'react-router-dom';
import Home from './pages/Home.tsx';
import Dashboard from './pages/Dashboard.tsx';
import EntityPage from './pages/EntityPage.tsx';
import Privacy from './pages/Privacy.tsx';
import Login from './features/auth/Login.tsx';
import AccountButton from './features/auth/AccountButton.tsx';
import FollowSearchPage from './features/follows/FollowSearchPage.tsx';
import FollowingPage from './features/follows/FollowingPage.tsx';
import CalendarPage from './features/follows/CalendarPage.tsx';
import HomePage from './features/follows/HomePage.tsx';
import { useEffect } from "react";
import { setThemeVariablesFromArray } from "./shared/utils/shadeGenerator.utils.ts";

function App() {
  useEffect(() => {
    setThemeVariablesFromArray(["#F2F4CB", "#B7990D", "#110B11", "#8CADA7", "#A5D0A8"]);
  }, []);

  return (
    <div className='bg-primary'>
    <AccountButton />
    <Routes>
      <Route path="/" element={<HomePage />} />
      {/* The old search-and-pick-games page, until the new pages are live */}
      <Route path="/classic" element={<Home />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/entity/:type/:id" element={<EntityPage />} />
      <Route path="/search" element={<FollowSearchPage />} />
      <Route path="/following" element={<FollowingPage />} />
      <Route path="/calendar" element={<CalendarPage />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Navigate to="/login" replace />} />
    </Routes>
    </div>
  );
}

export default App;
