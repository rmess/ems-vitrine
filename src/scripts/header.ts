/** L'en-tête devient sombre quand une section sombre passe dessous. */
const header = document.querySelector<HTMLElement>("body > header");
const sections = document.querySelectorAll("main > .sombre");

if (header && sections.length > 0) {
  let observer: IntersectionObserver | undefined;
  const watch = () => {
    observer?.disconnect();
    // Une ligne au milieu de l'en-tête : seule la section qui la croise compte.
    const line = Math.round(header.offsetHeight / 2);
    const under = new Set<Element>();
    observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting) under.add(target);
          else under.delete(target);
        }
        header.classList.toggle("dark", under.size > 0);
      },
      { rootMargin: `-${line}px 0px -${Math.max(0, innerHeight - line - 1)}px 0px` },
    );
    for (const section of sections) observer.observe(section);
  };
  addEventListener("resize", watch);
  watch();
}
