import React, { useEffect } from 'react';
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
import { FacultyInteractiveStudio } from './pages/FacultyInteractiveStudio';
import { LectureAnalytics } from './pages/LectureAnalytics';

const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();

  useEffect(() => {
    if (location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      if (target) {
        target.scrollIntoView();
        return;
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [location.pathname, location.hash]);

  const isPlayerView = location.pathname.startsWith('/learn/');
  const isVerifyView = location.pathname.startsWith('/verify/');
  const isSsoView = location.pathname === '/sso-redirect';
  const isAuthView = location.pathname === '/login' || location.pathname === '/register';

  // Only hide navbar on the immersive full-screen student learn player and SSO redirect
  const hideNavbar = isPlayerView || isSsoView;
  // Hide footer on full-screen player, verification, SSO, and auth screens
  const hideFooter = isPlayerView || isVerifyView || isSsoView || isAuthView;

  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      {!hideNavbar && <Navbar />}
      <main className="flex-1">{children}</main>
      {!hideFooter && <Footer />}
    </div>
  );
};

export default function App() {
  const basename = (import.meta.env.BASE_URL || '/lms').replace(/\/$/, '');

  return (
    <AuthProvider>
      <Router basename={basename}>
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
            <Route path="/instructor/courses/:courseId/lectures/:lectureId/studio" element={<FacultyInteractiveStudio />} />
            <Route path="/instructor/courses/:courseId/lectures/:lectureId/analytics" element={<LectureAnalytics />} />
          </Routes>
        </AppLayout>
      </Router>
    </AuthProvider>
  );
}
