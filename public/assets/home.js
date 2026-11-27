// Highlights the sidebar link of the section currently in view.
const links = new Map(
  [...document.querySelectorAll('.toc a')].map((link) => [link.hash.slice(1), link]),
);

const observer = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    for (const link of links.values()) link.classList.remove('active');
    links.get(entry.target.id)?.classList.add('active');
  }
}, { rootMargin: '-30% 0px -60% 0px' });

for (const id of links.keys()) {
  const section = document.getElementById(id);
  if (section) observer.observe(section);
}
