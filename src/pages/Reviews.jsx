import { Link } from "react-router-dom";

export default function Reviews() {
  return (
    <section className="page-section">
      <div className="container narrow">
        <span className="eyebrow">PATIENT FEEDBACK</span>
        <h1>Your experience <em>matters.</em></h1>
        <p className="page-lead">
          Patient feedback can help a practice improve how it communicates and supports people.
          Only publish reviews with permission and in line with applicable privacy requirements.
        </p>
        <div className="info-panel feedback-panel">
          <h2>Share feedback with the clinic</h2>
          <p>
            Contact the practice directly if you would like to share feedback about your visit.
            This website does not display patient stories or collect review submissions.
          </p>
          <p>
            Please avoid including private health details in public reviews.
            The clinic can explain how to share feedback through an appropriate
            channel.
          </p>
          <Link className="button" to="/contact">Contact the clinic <span aria-hidden="true">→</span></Link>
        </div>
      </div>
    </section>
  );
}
