import { useEffect, useState } from "react";
import { Route, Routes } from "react-router-dom";
import ScrollReveal from "./components/ScrollReveal.jsx";
import Footer from "./components/layout/Footer.jsx";
import Header from "./components/layout/Header.jsx";
import About from "./pages/About.jsx";
import Appointment from "./pages/Appointment.jsx";
import Blog from "./pages/Blog.jsx";
import BlogArticle from "./pages/BlogArticle.jsx";
import Contact from "./pages/Contact.jsx";
import FAQ from "./pages/FAQ.jsx";
import Home from "./pages/Home.jsx";
import NotFound from "./pages/NotFound.jsx";
import PatientResources from "./pages/PatientResources.jsx";
import Reviews from "./pages/Reviews.jsx";
import Services from "./pages/Services.jsx";
import ServiceDetail from "./pages/ServiceDetail.jsx";

export default function App() {
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsLoading(false), 500);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <>
      {isLoading && (
        <div className="loading-screen" role="status" aria-label="Loading website">
          <span className="loading-indicator" aria-hidden="true" />
          <strong>Dr. Gaurav Goyal</strong>
          <span>Head &amp; Neck Surgical Care</span>
        </div>
      )}
      <div className="app-content" aria-hidden={isLoading}>
        <ScrollReveal />
        <Header />
        <main>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<About />} />
            <Route path="/services" element={<Services />} />
            <Route path="/services/:slug" element={<ServiceDetail />} />
            <Route
              path="/sinonasal-cancer-surgery-endoscopic-open"
              element={<ServiceDetail aliasSlug="sinonasal-cancer-surgery-endoscopic-open" />}
            />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<BlogArticle />} />
            <Route path="/appointment" element={<Appointment />} />
            <Route path="/patient-resources" element={<PatientResources />} />
            <Route path="/reviews" element={<Reviews />} />
            <Route path="/faq" element={<FAQ />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </>
  );
}
