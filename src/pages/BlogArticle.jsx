import { Link, Navigate, useParams } from "react-router-dom";
import articles from "../data/articles.js";

export default function BlogArticle() {
  const { slug } = useParams();
  const article = articles.find((item) => item.slug === slug);

  if (!article) return <Navigate to="/blog" replace />;

  return (
    <article className="page-section blog-article">
      <div className="container narrow">
        <Link className="text-link blog-back-link" to="/blog">
          <span aria-hidden="true">←</span> All articles
        </Link>
        <span className="eyebrow">{article.category}</span>
        <h1>{article.title}</h1>
        <p className="page-lead">{article.summary}</p>
        <div className="blog-article-body">
          {article.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        </div>
        <p className="medical-note">
          This article is general information, not a diagnosis or treatment recommendation.
          Discuss your individual concerns with a qualified clinician.
        </p>
        <Link className="button" to="/appointment">
          Request a consultation <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}
