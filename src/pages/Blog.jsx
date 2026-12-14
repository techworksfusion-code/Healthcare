import { Link } from "react-router-dom";
import articles from "../data/articles.js";

export default function Blog() {
  return (
    <section className="page-section blog-page">
      <div className="container">
        <span className="eyebrow">PATIENT EDUCATION</span>
        <h1>Notes on care, <em>in plain language.</em></h1>
        <p className="page-lead">
          General information to help you prepare for conversations with your care team.
          Use them to organize questions and topics for a visit; they do not
          replace personal medical advice or an assessment by a qualified clinician.
        </p>
        <div className="specialty-grid blog-grid">
          {articles.map((article, index) => (
            <article className="specialty-card blog-card" key={article.slug}>
              <span className="specialty-number">{String(index + 1).padStart(2, "0")}</span>
              <span className="blog-category">{article.category}</span>
              <h2>{article.title}</h2>
              <p>{article.summary}</p>
              <Link to={`/blog/${article.slug}`}>
                Read article <span aria-hidden="true">↗</span>
              </Link>
            </article>
          ))}
        </div>
        <p className="blog-review-note">
          Have a clinician review all health information before publishing.
        </p>
      </div>
    </section>
  );
}
