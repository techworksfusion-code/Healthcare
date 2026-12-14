import { Link } from "react-router-dom";
import { clinicLogo } from "../../data/clinicImages.js";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-main">
        <div className="footer-brand-column">
          <Link className="footer-brand" to="/" aria-label="Dr. Gaurav Goyal home">
            <img className="brand-icon" src={clinicLogo} alt="" />
            <span className="brand-copy">
              <strong>Dr. Gaurav Goyal</strong>
              <small>Head &amp; Neck Oncosurgery</small>
            </span>
          </Link>
          <p>
            Specialist consultations with clear explanations and thoughtful
            support for your care journey.
          </p>
          <span className="footer-specialty">HEAD &amp; NECK SURGICAL CARE</span>
        </div>

        <nav className="footer-column" aria-label="Footer navigation">
          <h2>Explore</h2>
          <Link to="/about">About the doctor</Link>
          <Link to="/services">Specialist services</Link>
          <Link to="/blog">Blog</Link>
          <Link to="/patient-resources">Patient information</Link>
          <Link to="/reviews">Patient feedback</Link>
          <Link to="/faq">Frequently asked questions</Link>
        </nav>

        <div className="footer-column footer-contact">
          <h2>Contact the clinic</h2>
          <a href="tel:+918968507514">+91 89685 07514</a>
          <a href="mailto:mevimmi.gautam299@gmail.com">mevimmi.gautam299@gmail.com</a>
          <p>Medanta Hospital, F Block, Sector 50, Noida</p>
          <Link className="footer-appointment" to="/appointment">
            Request a consultation <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
      <div className="footer-bottom">
        <div className="container footer-bottom-inner">
          <span>© {new Date().getFullYear()} Dr. Gaurav Goyal</span>
          <Link to="/contact">Contact &amp; directions</Link>
          <span className="footer-emergency">For emergencies, contact local emergency services.</span>
        </div>
      </div>
    </footer>
  );
}
