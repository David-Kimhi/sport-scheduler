import { Routes, Route, Navigate } from 'react-router-dom';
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
      <Route path="/search" element={<FollowSearchPage />} />
      <Route path="/following" element={<FollowingPage />} />
      <Route path="/calendar" element={<CalendarPage />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Navigate to="/login" replace />} />
      {/* Old addresses (/classic, /dashboard, /entity/…) and typos go home. */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </div>
  );
}

export default App;
