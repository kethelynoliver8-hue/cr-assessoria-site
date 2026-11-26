(() => {
  "use strict";

  const CONFIG = { ativo: true };
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const compact = matchMedia("(max-width:1023px), (pointer:coarse)");
  const ease = "cubic-bezier(.2,.7,.2,1)";
  const cleanup = [];
  const running = new Set();
  let observer;

  function stop(error) {
    root.classList.remove("anim");
    observer?.disconnect();
    running.forEach(animation => animation.cancel());
    cleanup.reverse().forEach(undo => undo());
    if (error) console.warn("Animações desativadas.", error);
  }

  function safe(callback) {
    return (...args) => {
      if (!root.classList.contains("anim")) return;
      try { callback(...args); } catch (error) { stop(error); }
    };
  }

  function listen(target, event, action, options) {
    const callback = safe(action);
    target.addEventListener(event, callback, options);
    cleanup.push(() => target.removeEventListener(event, callback, options));
  }

  function animate(element, frames, options, done = () => {}) {
    const animation = element.animate(frames, { duration:600, easing:ease, ...options });
    running.add(animation);
    animation.finished.then(safe(() => {
      running.delete(animation);
      done();
    })).catch(() => running.delete(animation));
    return animation;
  }

  const select = (selector, scope = document) => [...scope.querySelectorAll(selector)];

  /* EFEITO 1: Carimbo. A confirmação de entrega pertence ao formulário original. */
  function stamp(parent) {
    const mark = document.createElement("span");
    mark.className = "anim-carimbo";
    mark.setAttribute("aria-hidden", "true");
    mark.innerHTML = '<svg viewBox="0 0 220 92" fill="none" stroke="currentColor"><rect x="4" y="4" width="212" height="84" rx="14" stroke-width="5"/><rect x="11" y="11" width="198" height="70" rx="9" stroke-width="2"/><circle cx="43" cy="46" r="17" stroke-width="3"/><path d="m34 46 6 6 12-13" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><text x="70" y="54" fill="currentColor" stroke="none" font-weight="800" letter-spacing=".14em" font-size="22">RECEBIDO</text></svg>';
    parent.prepend(mark);
    cleanup.push(() => mark.remove());
    mark.style.transform = "rotate(-6deg)";
    mark.style.opacity = ".94";
    animate(mark, [{ opacity:0, transform:"scale(1.8) rotate(-14deg)" }, { opacity:.94, transform:"rotate(-6deg)" }],
      { duration:260, easing:"cubic-bezier(.5,0,.9,.4)" }, () => animate(mark,
        ["translate(-3px,2px)", "translate(3px,-2px)", "translate(-2px,1px)", ""].map(value => ({ transform:`${value} rotate(-6deg)` })),
        { duration:220 }));
    const check = mark.querySelector("path");
    check.setAttribute("pathLength", "1");
    check.style.strokeDasharray = "1";
    animate(check, [{ strokeDashoffset:1 }, { strokeDashoffset:0 }], { delay:260, duration:450, fill:"backwards" });
    return mark;
  }

  /* EFEITO 9: Responde aos estados produzidos pelo formulário, sem interceptar o envio. */
  function watchForm(form) {
    const card = form.closest(".card");
    const confirmation = card.querySelector(".form-sucesso");
    let height;
    let marked;
    let shaken = false;
    let measure;
    listen(form, "submit", () => { height = card.offsetHeight; }, true);
    const state = new MutationObserver(safe(() => {
      if (!confirmation.hidden && !marked && confirmation.querySelector("p").textContent.startsWith("Pedido enviado.")) {
        measure = card.style.minHeight;
        card.style.minHeight = `${height}px`;
        confirmation.classList.add("anim-sucesso");
        marked = stamp(confirmation);
        animate(confirmation.querySelector("p"), [{ opacity:0 }, { opacity:1 }], { delay:760, duration:300, fill:"backwards" });
      } else if (confirmation.hidden && marked) {
        marked.remove();
        marked = null;
        card.style.minHeight = measure;
        confirmation.classList.remove("anim-sucesso");
      }
      const invalid = select('[aria-invalid="true"]', form);
      if (!shaken && height && invalid.length) {
        shaken = true;
        invalid.forEach(field => animate(field, [0,-4,4,-3,3,0].map(x => ({ transform:`translateX(${x}px)` })), { duration:300 }));
      }
    }));
    state.observe(card, { subtree:true, attributes:true, attributeFilter:["hidden","aria-invalid"] });
    cleanup.push(() => {
      state.disconnect();
      if (marked) card.style.minHeight = measure;
      confirmation.classList.remove("anim-sucesso");
    });

  }

  /* EFEITO 7: fallback de altura para navegadores sem ::details-content. */
  function faqFallback() {
    if (CSS.supports("interpolate-size", "allow-keywords") && CSS.supports("selector(::details-content)")) return;
    const items = select(".faq__item");
    let busy = false;
    items.forEach(item => listen(item.querySelector("summary"), "click", event => {
      event.preventDefault();
      if (busy) return;
      busy = true;
      const close = items.find(candidate => candidate.open);
      const open = item !== close;
      const slide = (details, entering, done) => {
        const answer = details.querySelector(".faq__resposta");
        const height = answer.offsetHeight;
        animate(answer, [
          { height:entering ? "0px" : `${height}px`, opacity:entering ? 0 : 1, overflow:"hidden" },
          { height:entering ? `${height}px` : "0px", opacity:entering ? 1 : 0, overflow:"hidden" }
        ], { duration:280 }, done);
      };
      const next = () => {
        if (!open) { busy = false; return; }
        item.open = true;
        slide(item, true, () => { busy = false; });
      };
      if (close) slide(close, false, () => { close.open = false; next(); });
      else next();
    }));
  }

  try {
    if (!CONFIG.ativo || root.dataset.animacoes === "off" || new URLSearchParams(location.search).get("anim") === "off") {
      root.classList.add("anim-inativa");
      return;
    }
    // Toque e telas compactas usam a página estática, sem efeitos de rolagem.
    if (compact.matches || reduced.matches || !("IntersectionObserver" in window) || !Element.prototype.animate) return;
    root.classList.add("anim");
    // Apenas os detalhes decorativos da linha do tempo animam ao entrar na tela.
    const timeline = document.querySelector("#como-funciona .processo-lista");
    if (timeline) {
      observer = new IntersectionObserver(safe(([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        timeline.classList.add("processo-preenchendo");
      }), { threshold:0.15 });
      observer.observe(timeline);
    }
    listen(reduced, "change", event => { if (event.matches) stop(); });
    listen(compact, "change", event => { if (event.matches) stop(); });
    select(".form-orcamento").forEach(watchForm);
    faqFallback();
  } catch (error) {
    stop(error);
  }
})();
