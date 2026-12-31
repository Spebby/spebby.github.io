let viewer: HTMLDialogElement | null = null;
let gallery: HTMLImageElement[] = [];
let galleryIndex = 0;
let activeTrigger: HTMLElement | null = null;
let viewerResizeObserver: ResizeObserver | null = null;
let listenersInstalled = false;

function decorateCodeBlocks(root: ParentNode): void {
  for (const pre of root.querySelectorAll<HTMLPreElement>("pre")) {
    if (pre.parentElement?.classList.contains("content-code-block")) continue;

    const code = pre.querySelector("code");
    if (!code) continue;

    const wrapper = document.createElement("div");
    wrapper.className = "content-code-block";

    const toolbar = document.createElement("div");
    toolbar.className = "content-code-toolbar";

    const label = document.createElement("span");
    label.className = "content-code-language";
    label.textContent = code.dataset.lang || pre.dataset.lang || "text";

    const button = document.createElement("button");
    button.className = "content-code-copy";
    button.type = "button";
    button.textContent = "Copy";
    button.setAttribute("aria-label", "Copy code");

    toolbar.append(label, button);
    pre.before(wrapper);
    wrapper.append(toolbar, pre);
  }
}

function prepareContentImages(root: ParentNode): void {
  for (const image of root.querySelectorAll<HTMLImageElement>("img")) {
    const link = image.closest<HTMLAnchorElement>("a");
    if (link) {
      link.setAttribute("aria-haspopup", "dialog");
      continue;
    }

    image.tabIndex = 0;
    image.setAttribute("role", "button");
    image.setAttribute("aria-haspopup", "dialog");
    image.setAttribute("aria-label", `Enlarge image: ${image.alt || "image"}`);
  }
}

function decorateGalleryImages(root: ParentNode): void {
  for (const gallery of root.querySelectorAll<HTMLElement>(".content-gallery")) {
    for (const paragraph of gallery.querySelectorAll<HTMLParagraphElement>(":scope > p")) {
      const images = Array.from(paragraph.querySelectorAll<HTMLImageElement>("img"));
      if (images.length === 0 || paragraph.textContent?.trim()) continue;

      const figures: HTMLElement[] = [];
      for (const image of images) {
        const link = image.closest<HTMLAnchorElement>("a");
        const media = link?.parentElement === paragraph ? link : image;
        const figure = document.createElement("figure");
        figure.className = "content-gallery__item";
        figure.append(media);

        const captionText = image.getAttribute("title")?.trim();
        if (captionText) {
          const caption = document.createElement("figcaption");
          caption.textContent = captionText;
          figure.append(caption);
          image.removeAttribute("title");
        }

        figures.push(figure);
      }

      paragraph.replaceWith(...figures);
    }
  }
}

function groupSideMedia(root: ParentNode): void {
  for (const media of root.querySelectorAll<HTMLElement>(
    ".content-figure--side, .content-gallery--side",
  )) {
    if (media.parentElement?.classList.contains("content-figure-group")) continue;

    const paragraph = media.previousElementSibling;
    if (!(paragraph instanceof HTMLParagraphElement)) continue;

    const group = document.createElement("div");
    group.className = "content-figure-group";

    paragraph.before(group);
    group.append(media, paragraph);
  }
}

const VIEWER_MIN_IMAGE_SIDE = 160;
const VIEWER_MAX_UPSCALE = 1.5;

function fitViewerImage(): void {
  if (!viewer) return;

  const stage = viewer.querySelector<HTMLElement>(".content-image-viewer__stage");
  const image = viewer.querySelector<HTMLImageElement>(".content-image-viewer__image");
  if (!stage || !image || image.naturalWidth === 0 || image.naturalHeight === 0) return;

  const maxWidth = stage.clientWidth;
  const maxHeight = stage.clientHeight;
  if (maxWidth <= 0 || maxHeight <= 0) return;

  const naturalWidth = image.naturalWidth;
  const naturalHeight = image.naturalHeight;
  const fitScale = Math.min(maxWidth / naturalWidth, maxHeight / naturalHeight);
  const naturalScale = Math.max(
    1,
    Math.min(VIEWER_MAX_UPSCALE, VIEWER_MIN_IMAGE_SIDE / Math.max(naturalWidth, naturalHeight)),
  );
  const scale = Math.min(fitScale, naturalScale);

  image.style.width = `${naturalWidth * scale}px`;
  image.style.height = `${naturalHeight * scale}px`;
}

function renderViewer(): void {
  if (!viewer) return;

  const source = gallery[galleryIndex];
  if (!source) return;

  const image = viewer.querySelector<HTMLImageElement>(".content-image-viewer__image");
  const caption = viewer.querySelector<HTMLElement>(".content-image-viewer__caption-text");
  const count = viewer.querySelector<HTMLElement>(".content-image-viewer__count");
  const previous = viewer.querySelector<HTMLButtonElement>(".content-image-viewer__previous");
  const next = viewer.querySelector<HTMLButtonElement>(".content-image-viewer__next");
  if (!image || !caption || !count || !previous || !next) return;

  const text = source.closest("figure")?.querySelector("figcaption")?.textContent?.trim() ?? "";
  image.style.removeProperty("width");
  image.style.removeProperty("height");
  image.src = source.currentSrc || source.src;
  image.alt = source.alt;
  caption.textContent = text;
  caption.hidden = !text;
  count.textContent = `${galleryIndex + 1} / ${gallery.length}`;
  previous.hidden = gallery.length < 2;
  next.hidden = gallery.length < 2;

  if (image.complete) requestAnimationFrame(fitViewerImage);
}

function navigateViewer(offset: number): void {
  if (gallery.length < 2) return;
  galleryIndex = (galleryIndex + offset + gallery.length) % gallery.length;
  renderViewer();
}

function createViewer(): HTMLDialogElement {
  const dialog = document.createElement("dialog");
  dialog.className = "content-image-viewer";
  dialog.setAttribute("aria-label", "Image viewer");
  dialog.innerHTML = `
    <button class="content-image-viewer__button content-image-viewer__close" data-action="close" type="button" aria-label="Close image viewer" autofocus>×</button>
    <button class="content-image-viewer__button content-image-viewer__previous" data-action="previous" type="button" aria-label="Previous image">‹</button>
    <figure class="content-image-viewer__figure">
      <div class="content-image-viewer__stage"><img class="content-image-viewer__image" alt=""></div>
      <figcaption class="content-image-viewer__caption">
        <span class="content-image-viewer__caption-text"></span>
        <span class="content-image-viewer__count" aria-live="polite"></span>
      </figcaption>
    </figure>
    <button class="content-image-viewer__button content-image-viewer__next" data-action="next" type="button" aria-label="Next image">›</button>
  `;

  const stage = dialog.querySelector<HTMLElement>(".content-image-viewer__stage");
  const image = dialog.querySelector<HTMLImageElement>(".content-image-viewer__image");
  if (stage) {
    viewerResizeObserver = new ResizeObserver(fitViewerImage);
    viewerResizeObserver.observe(stage);
  }
  image?.addEventListener("load", fitViewerImage);

  dialog.addEventListener("click", (event: MouseEvent) => {
    const target = event.target;
    const action =
      target instanceof Element
        ? target.closest<HTMLButtonElement>("[data-action]")?.dataset.action
        : undefined;

    if (action === "close") dialog.close();
    else if (action === "previous") navigateViewer(-1);
    else if (action === "next") navigateViewer(1);
    else if (target === dialog) dialog.close();
  });

  dialog.addEventListener("keydown", (event: KeyboardEvent) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      navigateViewer(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      navigateViewer(1);
    }
  });

  dialog.addEventListener("close", () => {
    const trigger = activeTrigger;
    activeTrigger = null;
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  });

  document.body.append(dialog);
  return dialog;
}

function openViewer(image: HTMLImageElement): void {
  const body = image.closest<HTMLElement>(".content-body, .project-feature");
  if (!body) return;

  gallery = Array.from(body.querySelectorAll<HTMLImageElement>("img"));
  galleryIndex = gallery.indexOf(image);
  if (galleryIndex < 0) return;

  activeTrigger = image.closest<HTMLElement>("a") ?? image;
  viewer ??= createViewer();
  renderViewer();
  if (!viewer.open) viewer.showModal();
  requestAnimationFrame(fitViewerImage);
}

function closeViewer(): void {
  activeTrigger = null;
  viewerResizeObserver?.disconnect();
  viewerResizeObserver = null;
  if (viewer?.open) viewer.close();
  viewer?.remove();
  viewer = null;
  gallery = [];
  galleryIndex = 0;
}

function onDocumentClick(event: MouseEvent): void {
  const target = event.target;
  if (!(target instanceof Element)) return;

  const image =
    target.closest<HTMLImageElement>(".content-body img, .project-feature img") ??
    target
      .closest<HTMLAnchorElement>(".content-body a, .project-feature a")
      ?.querySelector<HTMLImageElement>("img");
  if (!image) return;

  event.preventDefault();
  openViewer(image);
}

function onDocumentKeydown(event: KeyboardEvent): void {
  const target = event.target;
  if (
    !(target instanceof HTMLImageElement) ||
    !target.matches(".content-body img[role='button'], .project-feature img[role='button']")
  )
    return;
  if (event.key !== "Enter" && event.key !== " ") return;

  event.preventDefault();
  openViewer(target);
}

function onCodeCopy(event: MouseEvent): void {
  const target = event.target;
  if (!(target instanceof Element)) return;

  const button = target.closest<HTMLButtonElement>(".content-code-copy");
  if (!button) return;

  const code = button.closest(".content-code-block")?.querySelector("pre code");
  if (!code) return;

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code.textContent ?? "");
      button.textContent = "Copied";
    } catch {
      button.textContent = "Copy failed";
    }
    window.setTimeout(() => {
      if (button.isConnected) button.textContent = "Copy";
    }, 1600);
  };

  void copy();
}

function installListeners(): void {
  if (listenersInstalled) return;
  listenersInstalled = true;

  document.addEventListener("click", onDocumentClick);
  document.addEventListener("click", onCodeCopy);
  document.addEventListener("keydown", onDocumentKeydown);
  document.addEventListener("turbo:before-render", closeViewer);
  document.addEventListener("turbo:before-cache", closeViewer);
}

export function initContentMedia(): void {
  const bodies = document.querySelectorAll<HTMLElement>(".content-body");
  const feature = document.querySelector<HTMLElement>(".project-feature");
  if (bodies.length === 0 && !feature) return;

  installListeners();
  for (const body of bodies) {
    decorateGalleryImages(body);
    groupSideMedia(body);
    decorateCodeBlocks(body);
    prepareContentImages(body);
  }
  if (feature) prepareContentImages(feature);
}
