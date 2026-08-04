import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { ControllerPage } from './pages/ControllerPage.jsx';
import { DisplayPage } from './pages/DisplayPage.jsx';
import { HomePage } from './pages/HomePage.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/controller" element={<ControllerPage />} />
        {/* Both forms work: /display gets a generated id, /display/:id is named. */}
        <Route path="/display" element={<DisplayPage />} />
        <Route path="/display/:id" element={<DisplayPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
