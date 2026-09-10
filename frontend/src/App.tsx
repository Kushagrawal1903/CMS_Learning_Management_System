import React from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';

// Pages
import { Home } from './pages/Home';
import { CourseDetails } from './pages/CourseDetails';
import { Checkout } from './pages/Checkout';
import { LearnPlayer } from './pages/LearnPlayer';
import { MyCourses } from './pages/MyCourses';
import { Certificates } from './pages/Certificates';
import { VerifyCertificate } from './pages/VerifyCertificate';
import { SSORedirect } from './pages/SSORedirect';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { InstructorStudio } from './pages/InstructorStudio';
import { CourseEditor } from './pages/CourseEditor';

const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const isPlayerView = location.pathname.startsWith('/learn/');
  const isVerifyView = location.pathname.startsWith('/verify/');
  const isAuthView = location.pathname === '/login' || location.pathname === '/register' || location.pathname === '/sso-redirect';

  const hideNavAndFooter = isPlayerView || isVerifyView || isAuthView;

  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      {!hideNavAndFooter && <Navbar />}
      <main className="flex-1">{children}</main>
      {!hideNavAndFooter && <Footer />}
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <AppLayout>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/course/:slug" element={<CourseDetails />} />
            <Route path="/checkout/:courseId" element={<Checkout />} />
            <Route path="/learn/:slug" element={<LearnPlayer />} />
            <Route path="/my-courses" element={<MyCourses />} />
            <Route path="/certificates" element={<Certificates />} />
            <Route path="/verify/:hash" element={<VerifyCertificate />} />
            <Route path="/sso-redirect" element={<SSORedirect />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/instructor" element={<InstructorStudio />} />
            <Route path="/instructor/courses/:courseId/edit" element={<CourseEditor />} />
          </Routes>
        </AppLayout>
      </Router>
    </AuthProvider>
  );
}
