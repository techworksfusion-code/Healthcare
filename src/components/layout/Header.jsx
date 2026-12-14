import { NavLink } from "react-router-dom";
import { clinicLogo } from "../../data/clinicImages.js";

const links = [
  { to: "/about", label: "About the doctor" },
  { to: "/services", label: "Services" },
  { to: "/blog", label: "Blog" },
  { to: "/patient-resources", label: "Patient information" },
  { to: "/faq", label: "FAQs" },
  { to: "/contact", label: "Contact" },
];

export default function Header() {
  return (
    <header className="site-header">
      <div className="header-inner container">
        <NavLink className="brand" to="/" aria-label="Dr. Gaurav Goyal home">
          <img className="brand-icon" src={clinicLogo} alt="" />
          <span className="brand-copy">
            <strong>Dr. Gaurav Goyal</strong>
            <small>Head &amp; Neck Oncosurgery</small>
          </span>
        </NavLink>
        <nav className="main-nav" aria-label="Main navigation">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
            >
              {link.label}
            </NavLink>
          ))}
          <NavLink className="button button-small" to="/appointment">
            Book a consultation <span aria-hidden="true">→</span>
          </NavLink>
        </nav>
      </div>
    </header>
  );
}
