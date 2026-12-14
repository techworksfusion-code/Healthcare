import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const revealSelector = [
  "[data-reveal]",
  ".doctor-intro",
  ".doctor-portrait-wrap",
  ".service-hero-inner",
  ".service-overview-copy",
  ".service-image-frame",
  ".service-section-heading",
  ".service-content-card",
  ".symptom-card",
  ".service-cta-inline",
  ".service-faq-layout > *",
  ".practice-detail",
  ".practice-action",
  ".specialty-card",
  ".approach-art",
  ".approach-copy",
  ".consultation-cta-inner > *",
  ".service-card",
  ".service-detail-copy",
  ".service-detail-aside",
  ".about-portrait",
  ".about-intro",
  ".qualification-card",
  ".faq-item",
  ".info-panel",
  ".form-card",
  ".contact-grid > *",
  ".site-footer",
].join(", ");

const staggeredCards = [
  "specialty-card",
  "service-card",
  "qualification-card",
  "faq-item",
  "info-panel",
  "service-content-card",
  "symptom-card",
];

export default function ScrollReveal() {
  const location = useLocation();

  useEffect(() => {
    const elements = Array.from(document.querySelectorAll(revealSelector));
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    elements.forEach((element) => element.classList.add("reveal-ready"));

    if (reducedMotion || !("IntersectionObserver" in window)) {
      elements.forEach((element) => element.classList.add("is-visible"));
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries, currentObserver) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          currentObserver.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
    );

    elements.forEach((element) => {
      const staggerClass = staggeredCards.find((className) =>
        element.classList.contains(className),
      );
      if (staggerClass && element.parentElement) {
        const siblings = Array.from(element.parentElement.children).filter((sibling) =>
          sibling.classList.contains(staggerClass),
        );
        const position = siblings.indexOf(element);
        element.style.setProperty("--reveal-delay", `${Math.min(position, 4) * 75}ms`);
      }
      observer.observe(element);
    });

    return () => observer.disconnect();
  }, [location]);

  return null;
}
