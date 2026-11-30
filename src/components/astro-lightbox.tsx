'use client'

import '../styles/image-zoom.css';

import { Image, type ImageProps } from 'fumadocs-core/framework';

import {
  type ComponentProps,
  createContext,
  type CSSProperties,
  type ReactNode,
  use,
  useEffect,
  useRef,
  useState,
} from 'react';

import { createPortal, flushSync } from 'react-dom';
import Zoom, { type UncontrolledProps } from 'react-medium-image-zoom';

import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useTranslations } from '@fuma-translate/react';

import { buttonVariants } from './ui/button';
import { cn } from 'cn';

import '../styles/image-zoom.css';

export type ImageZoomProps = ImageProps & {
  zoomInProps?: ComponentProps<'img'>;
  rmiz?: UncontrolledProps;
  caption?: ReactNode;
};

interface Item {
  element: HTMLElement;
  image: ComponentProps<'img'>;
  caption?: ReactNode;
}

interface Slide extends Item {
  style?: CSSProperties;
}

type LightboxContextValue = {
  register: (item: Item) => () => void;
  open: (element: HTMLElement) => void;
  isRegistered: (image: HTMLImageElement) => boolean;
};

const LightboxContext = createContext<LightboxContextValue | null>(null);

function getImageSrc(src: ImageProps['src']): string {
  if (typeof src === 'string') return src;

  if (typeof src === 'object') {
    // Next.js
    if ('default' in src) {
      return (src as { default: { src: string } }).default.src;
    }

    return src.src;
  }

  return '';
}

/**
 * Original Fumadocs ImageZoom.
 *
 * Components inside the React Lightbox context register normally.
 * Astro-rendered images are handled by Lightbox's DOM discovery instead.
 */
export function ImageZoom({
  zoomInProps,
  children,
  rmiz,
  caption,
  ...props
}: ImageZoomProps) {
  const lightbox = use(LightboxContext);

  const zoomImg = {
    src: getImageSrc(props.src),
    sizes: undefined,
    ...zoomInProps,
  };

  const image = children ?? (
    <Image
      sizes="(max-width: 768px) 100vw, (max-width: 1200px) 70vw, 900px"
      {...props}
    />
  );

  if (lightbox) {
    return (
      <span
        role="button"
        tabIndex={0}
        aria-haspopup="dialog"
        ref={(element) => {
          if (!element) return;

          return lightbox.register({
            element,
            image: {
              alt: props.alt,
              ...zoomImg,
            },
            caption: caption ?? props.title,
          });
        }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) {
            lightbox.open(event.currentTarget);
          }
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;

          event.preventDefault();
          lightbox.open(event.currentTarget);
        }}
        className="block outline-hidden [&_img]:cursor-zoom-in [&:focus-visible_img]:ring-2 [&:focus-visible_img]:ring-fd-ring"
      >
        {image}
      </span>
    );
  }

  return (
    <Zoom zoomMargin={20} wrapElement="span" {...rmiz} zoomImg={zoomImg}>
      {image}
    </Zoom>
  );
}

/**
 * Browse zoomable images in one viewer.
 *
 * React images register through LightboxContext.
 * Astro images are discovered directly from the DOM.
 */
export function Lightbox({
  children,
  selector = 'main img',
}: {
  children: ReactNode;
  selector?: string;
}) {
  const t = useTranslations({ note: 'image zoom' });

  const [slides, setSlides] = useState<Slide[] | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const selectorRef = useRef(selector);
  selectorRef.current = selector;

  const [context] = useState<LightboxContextValue>(() => {
    const items = new Set<Item>();

    return {
      register(item) {
        items.add(item);
        return () => void items.delete(item);
      },

      isRegistered(image) {
        return Array.from(items).some(
          (item) =>
            item.element === image ||
            item.element.contains(image),
        );
      },

      open(element) {
        const list = collectSlides(items, selectorRef.current);

        const index = list.findIndex(
          (slide) => slide.element === element,
        );

        if (index < 0) return;

        const source = getImage(element);

        if (!source.isConnected) return;

        transition(source, () => {
          flushSync(() => setSlides(list));

          const scroller = scrollerRef.current;

          if (!scroller) return source;

          const slide = scroller.children[index] as HTMLElement;

          // Only scroll the modal carousel.
          // Never scroll the documentation page.
          alignSlide(scroller, slide);

          const target = slide.querySelector<HTMLImageElement>('img');

          if (!target) {
            throw new Error('Lightbox slide image was not rendered');
          }

          return target;
        });
      },
    };
  });

  // Astro images do not participate in the React context.
  // Handle their clicks directly and discover the gallery from the DOM.
  useEffect(() => {
    const containerAttributes = new Map<
      HTMLElement,
      string | null
    >();

    const triggerAttributes = new Map<
      HTMLElement,
      {
        tabIndex: string | null;
        role: string | null;
        ariaHaspopup: string | null;
      }
    >();

    function markAstroImages() {
      document.querySelectorAll<HTMLImageElement>(selector).forEach((image) => {
        if (image.closest('[data-no-lightbox]')) return;

        // React ImageZoom already has its own trigger and cursor.
        if (context.isRegistered(image)) return;

        const container = image.parentElement;

        if (container && !containerAttributes.has(container)) {
          containerAttributes.set(
            container,
            container.getAttribute('data-rmiz-content'),
          );

          container.setAttribute('data-rmiz-content', 'found');
        }

        // Links are already keyboard-focusable. Otherwise, make the
        // image itself an accessible lightbox trigger.
        const trigger = image.closest('a') ?? image;

        if (!triggerAttributes.has(trigger)) {
          triggerAttributes.set(trigger, {
            tabIndex: trigger.getAttribute('tabindex'),
            role: trigger.getAttribute('role'),
            ariaHaspopup: trigger.getAttribute('aria-haspopup'),
          });
        }

        if (trigger === image) {
          if (!image.hasAttribute('tabindex')) {
            image.setAttribute('tabindex', '0');
          }

          if (!image.hasAttribute('role')) {
            image.setAttribute('role', 'button');
          }
        }

        if (!trigger.hasAttribute('aria-haspopup')) {
          trigger.setAttribute('aria-haspopup', 'dialog');
        }
      });
    }

    function handleClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;

      if (!(target instanceof Element)) return;

      const image = target.closest('img');

      if (
        !(image instanceof HTMLImageElement) ||
        !image.matches(selector) ||
        image.closest('[data-no-lightbox]')
      ) {
        return;
      }

      // Let React ImageZoom use its context registration.
      if (context.isRegistered(image)) return;

      // A Markdown image may be wrapped in an anchor.
      if (image.closest('a')) {
        event.preventDefault();
      }

      context.open(image);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Enter' && event.key !== ' ') return;

      const target = event.target;

      if (!(target instanceof Element)) return;

      const image =
        target.closest('img') ??
        target.closest('a')?.querySelector('img');

      if (
        !(image instanceof HTMLImageElement) ||
        !image.matches(selector) ||
        context.isRegistered(image)
      ) {
        return;
      }

      event.preventDefault();
      context.open(image);
    }

    markAstroImages();

    // Astro page transitions and lazy content can add images later.
    const observer = new MutationObserver(markAstroImages);

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    document.addEventListener('click', handleClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      observer.disconnect();

      document.removeEventListener('click', handleClick);
      document.removeEventListener('keydown', handleKeyDown);

      for (const [element, previous] of containerAttributes) {
        restoreAttribute(element, 'data-rmiz-content', previous);
      }

      for (const [element, previous] of triggerAttributes) {
        restoreAttribute(element, 'tabindex', previous.tabIndex);
        restoreAttribute(element, 'role', previous.role);
        restoreAttribute(element, 'aria-haspopup', previous.ariaHaspopup);
      }
    };
  }, [context, selector]);

  function close() {
    const scroller = scrollerRef.current;

    if (!scroller || !slides) return;

    const index = getIndex(scroller);
    const slide = slides[index];

    if (!slide) return;

    const from = scroller.children[index]?.querySelector<HTMLImageElement>(
      'img',
    );

    const target = getImage(slide.element);

    if (!from || !target.isConnected) {
      setSlides(null);
      return;
    }

    transition(from, () => {
      flushSync(() => setSlides(null));

      const focusTarget =
        slide.element instanceof HTMLImageElement
          ? slide.element.closest('a') ?? slide.element
          : slide.element;

      focusTarget.focus({ preventScroll: true });

      return target;
    });
  }

  function navigate(step: number) {
    const scroller = scrollerRef.current;

    if (!scroller) return;

    const index = getIndex(scroller);
    const slide = scroller.children[index + step] as HTMLElement | undefined;

    if (!slide) return;

    alignSlide(scroller, slide, true);
  }

  return (
    <LightboxContext value={context}>
      {children}

      {slides &&
        createPortal(
          <dialog
            ref={initDialog}
            tabIndex={-1}
            aria-label={t('Image Viewer', { note: 'aria-label' })}
            onCancel={(event) => {
              event.preventDefault();
              close();
            }}
            onClose={() => setSlides(null)}
            onKeyDown={(event) => {
              if (
                event.key !== 'ArrowLeft' &&
                event.key !== 'ArrowRight'
              ) {
                return;
              }

              event.preventDefault();

              const rtl =
                getComputedStyle(event.currentTarget).direction === 'rtl';

              navigate(
                (event.key === 'ArrowRight') !== rtl ? 1 : -1,
              );
            }}
            className="m-0 size-full max-h-none max-w-none overflow-hidden border-none bg-fd-background p-0 text-fd-foreground outline-hidden"
          >
            <button
              type="button"
              aria-label={t('Close', { note: 'aria-label' })}
              onClick={close}
              className={cn(
                buttonVariants({
                  variant: 'ghost',
                  size: 'icon-sm',
                  className: 'absolute top-3.25 inset-e-2.5',
                }),
              )}
            >
              <X />
            </button>

            <div
              ref={scrollerRef}
              onClick={(event) => {
                if (!(event.target as Element).closest('figcaption')) {
                  close();
                }
              }}
              className="flex size-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
            >
              {slides.map((slide, index) => (
                <figure
                  key={index}
                  className="flex w-full shrink-0 snap-start snap-always flex-col items-center pb-6"
                >
                  <p className="flex h-14 w-full items-center px-4 text-sm text-fd-muted-foreground tabular-nums">
                    {slides.length > 1 && `${index + 1} / ${slides.length}`}
                  </p>

                  <div className="flex min-h-0 w-full flex-1 items-center justify-center px-4 [container-type:size] md:px-16">
                    <img
                      loading="lazy"
                      {...slide.image}
                      style={slide.style}
                      className={cn(
                        'max-h-full cursor-zoom-out bg-cover',
                        slide.image.className,
                      )}
                    />
                  </div>

                  {slide.caption && (
                    <figcaption className="prose prose-sm mt-4 px-4 text-center text-fd-muted-foreground md:px-16">
                      {slide.caption}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>

            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label={t('Previous Image', { note: 'aria-label' })}
                  onClick={() => navigate(-1)}
                  className={cn(
                    buttonVariants({
                      variant: 'ghost',
                      size: 'icon',
                      className:
                        'absolute top-1/2 inset-s-2.5 -translate-y-1/2 max-md:hidden',
                    }),
                  )}
                >
                  <ChevronLeft className="rtl:-scale-x-100" />
                </button>

                <button
                  type="button"
                  aria-label={t('Next Image', { note: 'aria-label' })}
                  onClick={() => navigate(1)}
                  className={cn(
                    buttonVariants({
                      variant: 'ghost',
                      size: 'icon',
                      className:
                        'absolute top-1/2 inset-e-2.5 -translate-y-1/2 max-md:hidden',
                    }),
                  )}
                >
                  <ChevronRight className="rtl:-scale-x-100" />
                </button>
              </>
            )}
          </dialog>,
          document.body,
        )}
    </LightboxContext>
  );
}

/**
 * Collect both kinds of images:
 * - React images registered through LightboxContext.
 * - Astro images discovered directly in the DOM.
 */
function collectSlides(
  registered: Set<Item>,
  selector: string,
): Slide[] {
  const slides: Slide[] = [];
  const registeredImages = new Set<HTMLImageElement>();

  for (const item of registered) {
    const image =
      item.element instanceof HTMLImageElement
        ? item.element
        : item.element.querySelector('img');

    if (image) registeredImages.add(image);

    if (!isVisible(item.element)) continue;

    slides.push({
      ...item,
      style: image ? getSlideStyle(image) : undefined,
    });
  }

  for (const image of document.querySelectorAll<HTMLImageElement>(selector)) {
    if (
      registeredImages.has(image) ||
      image.closest('[data-no-lightbox]') ||
      !isVisible(image)
    ) {
      continue;
    }

    slides.push({
      element: image,
      image: {
        src: image.dataset.lightboxSrc || image.currentSrc || image.src,
        alt: image.alt,
        width: image.naturalWidth || image.width || undefined,
        height: image.naturalHeight || image.height || undefined,
        className: image.className || undefined,
      },
      caption:
        image.closest('figure')?.querySelector('figcaption')?.textContent?.trim() ||
        image.title ||
        undefined,
      style: getSlideStyle(image),
    });
  }

  // Preserve document order, regardless of which rendering system
  // produced the image.
  slides.sort((a, b) => {
    if (a.element === b.element) return 0;

    return a.element.compareDocumentPosition(b.element) &
      Node.DOCUMENT_POSITION_FOLLOWING
      ? -1
      : 1;
  });

  return slides;
}

function initDialog(element: HTMLDialogElement) {
  // Strict Mode can run ref callbacks more than once.
  if (!element.open) element.showModal();

  element.focus();

  const { style } = document.documentElement;
  const previousOverflow = style.overflow;

  style.overflow = 'hidden';

  return () => {
    style.overflow = previousOverflow;
  };
}

function getIndex(scroller: HTMLElement) {
  return Math.round(Math.abs(scroller.scrollLeft) / scroller.clientWidth);
}

function getImage(element: HTMLElement): HTMLElement {
  return element.querySelector('img') ?? element;
}

/**
 * Align a slide by scrolling only the carousel.
 *
 * scrollIntoView() is deliberately avoided because it may also scroll
 * the document's ancestors, including the Astro documentation page.
 */
function alignSlide(
  scroller: HTMLElement,
  slide: HTMLElement,
  smooth = false,
) {
  const scrollerRect = scroller.getBoundingClientRect();
  const slideRect = slide.getBoundingClientRect();

  const rtl = getComputedStyle(scroller).direction === 'rtl';

  const delta = rtl
    ? slideRect.right - scrollerRect.right
    : slideRect.left - scrollerRect.left;

  if (smooth) {
    scroller.scrollBy({
      left: delta,
      behavior: 'smooth',
    });
  } else {
    scroller.scrollLeft += delta;
  }
}

function isVisible(element: HTMLElement) {
  if (!element.isConnected) return false;

  if (typeof element.checkVisibility === 'function') {
    return element.checkVisibility();
  }

  return (
    element.getClientRects().length > 0 &&
    getComputedStyle(element).visibility !== 'hidden'
  );
}

function restoreAttribute(
  element: HTMLElement,
  name: string,
  value: string | null,
) {
  if (value === null) {
    element.removeAttribute(name);
  } else {
    element.setAttribute(name, value);
  }
}

// Sized from the page image, so the slide has its final box before loading.
function getSlideStyle(img: HTMLImageElement): CSSProperties {
  const ratio =
    (img.naturalWidth || img.width) /
    (img.naturalHeight || img.height);

  return {
    width: ratio ? `min(100cqw, ${ratio} * 100cqh)` : undefined,
    aspectRatio: ratio ? `auto ${ratio}` : undefined,
    backgroundImage: img.currentSrc
      ? `url(${JSON.stringify(img.currentSrc)})`
      : undefined,
  };
}

/**
 * Morph `from` into the element returned by `update`.
 */
function transition(
  from: HTMLElement,
  update: () => HTMLElement,
) {
  if (
    !('startViewTransition' in document) ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    update();
    return;
  }

  let to: HTMLElement | undefined;

  from.style.viewTransitionName = 'fd-lightbox';

  document
    .startViewTransition(() => {
      from.style.viewTransitionName = '';

      to = update();

      to.style.viewTransitionName = 'fd-lightbox';
    })
    .finished.then(
      () => {
        if (to) to.style.viewTransitionName = '';
      },
      () => {
        if (to) to.style.viewTransitionName = '';
      },
    );
}
