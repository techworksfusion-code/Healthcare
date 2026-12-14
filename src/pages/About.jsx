import { Link } from "react-router-dom";
import { doctorPortrait } from "../data/clinicImages.js";

const qualifications = [
  { title: "MBBS", detail: "Medical degree" },
  { title: "MS", detail: "ENT & Head and Neck Surgery" },
  { title: "M.Ch", detail: "Head and Neck Oncology" },
];

export default function About() {
  return (
    <>
      <section className="page-section about-page">
        <div className="container about-layout">
          <div className="about-portrait">
            <img
              src={doctorPortrait}
              alt="Portrait of Dr. Gaurav Goyal"
            />
            <span>Dr. Gaurav Goyal</span>
          </div>
          <div className="about-intro">
            <span className="eyebrow">ABOUT THE DOCTOR</span>
            <h1>Meet Dr. Gaurav <em>Goyal.</em></h1>
            <p className="page-lead">
              Dr. Gaurav Goyal is a consultant in head and neck oncosurgery at
              Medanta Hospital, Noida. His practice focuses on helping patients
              understand their condition and discuss suitable next steps.
            </p>
            <p>
              He completed specialist training in ENT and Head and Neck Surgery,
              followed by super-specialty training in Head and Neck Oncology.
              Appointments are a space to review concerns, discuss questions,
              and understand available care options.
            </p>
            <p>
              If you already have investigation results or a proposed care plan,
              bringing copies can help guide the discussion. You are welcome to
              prepare questions in advance or bring someone you trust for support.
            </p>
            <Link className="button" to="/appointment">
              Request a consultation <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>
      <section className="qualification-section section">
        <div className="container">
          <span className="eyebrow">TRAINING &amp; QUALIFICATIONS</span>
          <h2 className="subsection-title">Specialist education.</h2>
          <div className="qualification-grid">
            {qualifications.map((item) => (
              <article className="qualification-card" key={item.title}>
                <span aria-hidden="true">✦</span>
                <h3>{item.title}</h3>
                <p>{item.detail}</p>
              </article>
            ))}
          </div>
          <p className="training-note">
            For current appointment availability or questions about professional
            details, contact the clinic directly.
          </p>
        </div>
      </section>
      <section className="section">
        <div className="container approach-grid about-approach">
          <div>
            <span className="eyebrow">WHAT TO EXPECT</span>
            <h2 className="subsection-title">A clear, considered conversation.</h2>
          </div>
          <div className="about-expect">
            <p>
              Every person's circumstances are different. The goal of a visit is
              to review the available information, answer questions, and make
              decisions in conversation with your care team.
            </p>
            <Link className="text-link" to="/patient-resources">
              Prepare for a visit <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
