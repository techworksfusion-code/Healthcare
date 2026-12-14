import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <section className="page-section">
      <div className="container narrow">
        <span className="eyebrow">PAGE NOT FOUND</span>
        <h1>This page isn’t <em>available.</em></h1>
        <p className="page-lead">The page may have moved. Use the link below to return to the homepage.</p>
        <Link className="button" to="/">Back to home <span aria-hidden="true">→</span></Link>
      </div>
    </section>
  );
}
