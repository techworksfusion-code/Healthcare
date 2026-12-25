import { useEffect, useState } from "react";
import { Route, Routes } from "react-router-dom";
import ScrollReveal from "./components/ScrollReveal.jsx";
import Footer from "./components/layout/Footer.jsx";
import Header from "./components/layout/Header.jsx";
import { clinicWhatsAppUrl } from "./data/clinicContact.js";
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
          <a
            className="whatsapp-float"
            href={`${clinicWhatsAppUrl}?text=${encodeURIComponent("Hello, I would like to contact the clinic.")}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Chat with us on WhatsApp"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20.5 11.5a8.5 8.5 0 0 1-12.4 7.6L4 20l.9-4A8.5 8.5 0 1 1 20.5 11.5Z" />
              <path d="M8.5 8.2c.2-.5.5-.6.8-.6h.5c.2 0 .4.1.5.4l.7 1.7c.1.2.1.4 0 .5l-.5.7c-.2.2-.2.4 0 .6.4.7 1 1.3 1.7 1.7.2.1.4.1.6-.1l.7-.8c.2-.2.4-.2.6-.1l1.6.8c.3.1.4.3.4.5 0 .4-.2 1.1-.6 1.4-.4.4-1 .6-1.6.5-1-.1-2.2-.7-3.5-1.9-1.2-1.1-2-2.4-2.2-3.3-.2-.8.1-1.6.4-2Z" />
            </svg>
            <span>Chat with us</span>
          </a>
      </div>
    </>
  );
}
