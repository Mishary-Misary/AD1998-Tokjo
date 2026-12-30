(() => {
  const root = document.querySelector(".t-story");
  const button = document.getElementById("motion");
  const name = document.getElementById("chapter-name");
  const toc = document.getElementById("toc");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const low = matchMedia("(max-height: 29.99rem)");
  let stored = null;
  try { stored = localStorage.getItem("t-motion"); } catch {}

  // 端末の設定を初期値にする。ボタンで選んだ値があれば、それを使う
  const still = () => (stored ? stored === "off" : reduce.matches);
  const apply = () => {
    root.classList.toggle("is-static", still() || low.matches || !("IntersectionObserver" in window));
    button.setAttribute("aria-pressed", String(still()));
  };
  button.addEventListener("click", () => {
    stored = still() ? "on" : "off";
    try { localStorage.setItem("t-motion", stored); } catch {}
    apply();
  });
  reduce.addEventListener("change", apply);
  low.addEventListener("change", apply);
  apply();

  document.getElementById("toc-open").addEventListener("click", () => toc.showModal());
  toc.addEventListener("click", (e) => { if (e.target.closest("a")) toc.close(); });

  if (!("IntersectionObserver" in window)) return;
  // 画面の中央を通る段落を、いまの段落にする
  const chapters = [...root.querySelectorAll(".t-chapter")];
  const middle = { rootMargin: "-50% 0px -50% 0px" };
  const steps = new IntersectionObserver((list) => {
    for (const { target, isIntersecting } of list) {
      if (!isIntersecting) continue;
      const chapter = target.closest(".t-chapter");
      chapter.dataset.step = [...chapter.querySelectorAll(".t-step")].indexOf(target);
    }
  }, middle);
  root.querySelectorAll(".t-step").forEach((s) => steps.observe(s));

  const titles = new IntersectionObserver((list) => {
    for (const { target, isIntersecting } of list) {
      if (!isIntersecting) continue;
      const id = target.matches(".t-chapter") ? "ch" + (chapters.indexOf(target) + 1) : target.matches(".t-cover") ? "top" : "end";
      const link = toc.querySelector(`a[href="#${id}"]`);
      const text = id.startsWith("ch") ? link.textContent : "東京事変";
      if (name.textContent !== text) name.textContent = text;
      toc.querySelectorAll("a").forEach((a) => a.setAttribute("aria-current", String(a === link)));
    }
  }, middle);
  root.querySelectorAll(".t-cover, .t-chapter, .t-end").forEach((s) => titles.observe(s));
})();
